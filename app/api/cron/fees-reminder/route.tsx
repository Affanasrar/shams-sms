// app/api/cron/fees-reminder/route.tsx
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { sendSmartMessage } from '@/lib/messaging'

function getWeekString(date: Date): string {
 const year = date.getFullYear()
 const startOfYear = new Date(year, 0, 1)
 const days = Math.floor((date.getTime() - startOfYear.getTime()) / (24 * 60 * 60 * 1000))
 const week = Math.ceil((days + startOfYear.getDay() + 1) / 7)
 return `${year}-W${week.toString().padStart(2, '0')}`
}

export async function GET(request: NextRequest) {
 // 🔒 Fail-closed: Verify cron secret is configured and matches
 const cronSecret = process.env.CRON_SECRET
 const authHeader = request.headers.get('authorization')
 if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
 console.warn('⚠️ Unauthorized cron job access attempt on /api/cron/fees-reminder')
 return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
 }

 try {
 console.log('⏳ Daily Fee Reminder Cron Started: checking unpaid fees and sending smart vouchers/reminders...')

 const now = new Date()
 const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
 const todayString = today.toISOString().split('T')[0]
 const currentWeek = getWeekString(today)

 const overdueFees = await prisma.fee.findMany({
 where: {
 status: { in: ['UNPAID', 'PARTIAL'] },
 dueDate: { lte: today },
 // ✅ Only send reminders for fees tied to ACTIVE enrollments.
 // Dropped/completed students retain unpaid fee records in the DB,
 // so we must explicitly exclude them here.
 enrollment: {
 status: 'ACTIVE'
 },
 student: {
 smsReminderEnabled: true
 }
 },
 include: {
 student: true,
 enrollment: {
 include: {
 courseOnSlot: {
 include: {
 course: true,
 slot: { include: { room: true } }
 }
 }
 }
 }
 },
 orderBy: {
 dueDate: 'asc'
 }
 })

 console.log(`📊 Found ${overdueFees.length} unpaid/overdue fee records as of ${todayString}`)

 const feesByStudent = new Map<string, { student: { id: string; name: string; fatherName: string; studentId: string; phone: string }; fees: Array<typeof overdueFees[number]> }>()

 for (const fee of overdueFees) {
 const studentId = fee.student.id
 const existing = feesByStudent.get(studentId)

 if (existing) {
 existing.fees.push(fee)
 } else {
 feesByStudent.set(studentId, {
 student: {
 id: fee.student.id,
 name: fee.student.name,
 fatherName: fee.student.fatherName,
 studentId: fee.student.studentId,
 phone: fee.student.phone
 },
 fees: [fee]
 })
 }
 }

 const reminderResults: Array<{ studentId: string; studentName: string; success: boolean; skipped: boolean; feeIds: string[]; outstandingAmount: number; weeklyReminderCount: number; error?: string }> = []
 let remindersSent = 0
 let remindersFailed = 0
 let remindersSkipped = 0

 // Deduplication: fetch students who already received a SENT reminder in the current week
 const alreadySentThisWeek = await prisma.feeReminderLog.findMany({
 where: {
 studentId: { in: Array.from(feesByStudent.keys()) },
 week: currentWeek,
 status: 'SENT'
 },
 select: { studentId: true }
 })
 const alreadyRemindedSet = new Set(alreadySentThisWeek.map(r => r.studentId))

 for (const entry of feesByStudent.values()) {
 const { student, fees } = entry
 const feeIds = fees.map(f => f.id)
 const totalOutstanding = fees.reduce((sum, fee) => {
 return sum + Math.max(0, Number(fee.finalAmount) - Number(fee.paidAmount))
 }, 0)

 if (alreadyRemindedSet.has(student.id)) {
 remindersSkipped++
 console.log(`⏭️ Skipping fee reminder for ${student.name} (${student.studentId}): already reminded in ${currentWeek}.`)
 reminderResults.push({
 studentId: student.id,
 studentName: student.name,
 success: false,
 skipped: true,
 feeIds,
 outstandingAmount: totalOutstanding,
 weeklyReminderCount: 1,
 error: `Already reminded in ${currentWeek}`
 })
 continue
 }

 const earliestDueDate = fees.reduce((earliest, fee) => {
 return fee.dueDate < earliest ? fee.dueDate : earliest
 }, fees[0].dueDate)

 const dueDateString = earliestDueDate.toISOString().split('T')[0]

 const message = `*SHAMS COMMERCIAL INSTITUTE — FEE REMINDER*

Dear *${student.name}* (${student.studentId}),

This is a reminder regarding your outstanding course fees:

• *Amount Payable:* PKR ${totalOutstanding.toLocaleString()}
• *Due Date:* ${dueDateString}

Kindly ensure payment is settled at the accounts office.

Accounts Department
Shams Commercial Institute`

    let status = 'SKIPPED'
    let errorMessage: string | null = null
    let success = false
    let skipped = false

    if (!student.phone) {
      skipped = true
      status = 'SKIPPED'
      errorMessage = 'No phone number available'
      console.log(`⚠️ Skipping fee reminder for ${student.name} (${student.studentId}): no phone number.`)

      await prisma.smsMessage.create({
        data: {
          studentId: student.id,
          phoneNumber: student.phone || '',
          message,
          direction: 'OUTBOUND',
          status: 'FAILED',
          textbeeId: null,
          errorMsg: errorMessage,
          sentAt: null
        }
      })
    } else {
      const msgResponse = await sendSmartMessage(student.phone, message, 'SMART')

      const finalStatus = msgResponse.success ? 'SENT' : 'FAILED'
      status = finalStatus
      success = msgResponse.success

      if (msgResponse.success) {
        remindersSent++
        console.log(`✅ Fee reminder sent via ${msgResponse.channelUsed} to ${student.name} (${student.phone})`)
      } else {
        remindersFailed++
        errorMessage = msgResponse.error || 'Smart message dispatch failed'
        console.error(`❌ Failed to send fee reminder to ${student.name} (${student.phone}): ${errorMessage}`)
      }

      await prisma.smsMessage.create({
        data: {
          studentId: student.id,
          phoneNumber: student.phone,
          message,
          direction: 'OUTBOUND',
          status: finalStatus,
          textbeeId: msgResponse.channelUsed === 'WHATSAPP' ? null : (msgResponse.id || null),
          errorMsg: errorMessage,
          sentAt: msgResponse.success ? new Date() : null
        }
      })
    }

 if (skipped) {
 remindersSkipped++
 }

 await prisma.feeReminderLog.create({
 data: {
 studentId: student.id,
 feeIds,
 status,
 details: message,
 error: errorMessage ?? undefined,
 week: currentWeek
 }
 })

 const weeklyReminderCount = await prisma.feeReminderLog.count({
 where: {
 studentId: student.id,
 status: 'SENT',
 week: currentWeek
 }
 })

 reminderResults.push({
 studentId: student.id,
 studentName: student.name,
 success,
 skipped,
 feeIds,
 outstandingAmount: totalOutstanding,
 weeklyReminderCount,
 error: errorMessage ?? undefined
 })
 }

 console.log(`🎉 Fee Reminder Cron Completed: ${remindersSent} reminders sent, ${remindersFailed} failed, ${remindersSkipped} skipped`) 

 return NextResponse.json({
 success: true,
 date: todayString,
 remindersSent,
 remindersFailed,
 remindersSkipped,
 totalStudentsProcessed: feesByStudent.size,
 results: reminderResults
 })
 } catch (error) {
 console.error('❌ Fee Reminder Cron failed:', error)
 return NextResponse.json({
 success: false,
 error: 'Fee reminder cron failed',
 details: error instanceof Error ? error.message : 'Unknown error'
 }, { status: 500 })
 }
}
