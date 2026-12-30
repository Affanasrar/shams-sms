'use server'

import prisma from '@/lib/prisma'
import { z } from 'zod'
import { generateStudentId } from '@/lib/utils'
import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { OnboardingSchema } from '@/app/admin/students/new/schema'
import { logAudit } from '@/lib/audit'
import { sendSmartMessage } from '@/lib/messaging'

export async function onboardStudentAction(rawData: z.infer<typeof OnboardingSchema>) {
  // Validate data
  const validated = OnboardingSchema.safeParse(rawData)
  if (!validated.success) {
    return { success: false, error: validated.error.issues[0].message }
  }
  
  const data = validated.data

  // Verify staff role (ADMIN or RECEPTIONIST)
  const { userId } = await auth()
  if (!userId) {
    return { success: false, error: 'Unauthorized access. Please log in.' }
  }

  const currentUser = await prisma.user.findUnique({
    where: { clerkId: userId }
  })

  if (!currentUser || (currentUser.role !== 'ADMIN' && currentUser.role !== 'RECEPTIONIST')) {
    return { success: false, error: 'Unauthorized. Staff or Admin privileges required.' }
  }

  try {
    // Retry up to 3 times on rare concurrent studentId (P2002) collision
    let result: {
      student: { id: string; studentId: string; name: string; phone: string }
      enrollmentId: string | null
      courseName: string | null
      slotInfo: { days: string; startTime: Date; endTime: Date; roomName: string } | null
      joiningDate: Date | null
      feeId: string | null
      amountPaid: number
      newStatus: string | null
    } | null = null

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const studentIdStr = await generateStudentId(prisma)

        // Execute a Prisma interactive transaction
        result = await prisma.$transaction(async (tx) => {
          // 1. ALWAYS Create Student
          const student = await tx.student.create({
            data: {
              studentId: studentIdStr,
              name: data.name.trim(),
              fatherName: data.fatherName.trim(),
              phone: data.phone.trim(),
              address: data.address?.trim() || '',
            }
          })

          // 2. Conditionally Create Enrollment (if toggled on)
          if (data.isEnrolling && data.courseOnSlotId) {
            // Ensure the slot exists and has capacity
            const targetAssignment = await tx.courseOnSlot.findUnique({
              where: { id: data.courseOnSlotId },
              include: {
                course: true,
                slot: { include: { room: true } }
              }
            })

            if (!targetAssignment) {
              throw new Error('Selected course slot not found.')
            }

            // Count Total Occupancy in this physical slot across all shared courses
            const currentOccupancy = await tx.enrollment.count({
              where: {
                courseOnSlot: { slotId: targetAssignment.slotId },
                status: { in: ['ACTIVE', 'PENDING_COMPLETION'] }
              }
            })

            if (currentOccupancy >= targetAssignment.slot.room.capacity) {
              throw new Error(
                `Selected course slot is full. ${targetAssignment.slot.room.name} has reached its capacity of ${targetAssignment.slot.room.capacity} students.`
              )
            }

            // Calculate course end date
            const today = new Date()
            const courseDuration = targetAssignment.course.durationMonths || 1
            const endDate = new Date(today)
            endDate.setMonth(endDate.getMonth() + courseDuration)

            const enrollment = await tx.enrollment.create({
              data: {
                studentId: student.id,
                courseOnSlotId: data.courseOnSlotId,
                joiningDate: today,
                endDate: endDate,
                status: 'ACTIVE',
              }
            })

            const slotInfo = {
              days: targetAssignment.slot.days,
              startTime: targetAssignment.slot.startTime,
              endTime: targetAssignment.slot.endTime,
              roomName: targetAssignment.slot.room.name,
            }

            // 3. Fee Handling
            const baseFee = Number(targetAssignment.course.baseFee)
            const cycleDate = new Date(Date.UTC(today.getFullYear(), today.getMonth(), 1))

            if (data.isPaying) {
              let finalAmount = baseFee
              let discountId: string | null = null
              let discountAmountValue = 0

              // Handle Discount
              if (data.applyDiscount && data.discountAmount && data.discountAmount > 0) {
                if (data.discountType === 'PERCENTAGE') {
                  if (data.discountAmount > 100) {
                    throw new Error('Percentage discount cannot exceed 100%.')
                  }
                  discountAmountValue = baseFee * (data.discountAmount / 100)
                } else {
                  discountAmountValue = data.discountAmount
                }
                finalAmount = Math.max(0, baseFee - discountAmountValue)

                const duration = data.discountDuration || 'ENTIRE_COURSE'
                const discount = await tx.studentDiscount.create({
                  data: {
                    studentId: student.id,
                    enrollmentId: enrollment.id,
                    discountType: data.discountType || 'FIXED',
                    discountAmount: data.discountAmount,
                    discountDuration: duration,
                    applicableFromMonth: 1,
                    applicableToMonth: duration === 'SINGLE_MONTH' ? 1 : null,
                  }
                })
                discountId = discount.id
              }

              const paidAmount = Math.max(0, Number(data.paymentAmount || 0))
              if (paidAmount > finalAmount) {
                throw new Error(`Payment amount (PKR ${paidAmount}) cannot exceed the final payable fee (PKR ${finalAmount}).`)
              }
              const feeStatus = paidAmount >= finalAmount ? 'PAID' : paidAmount > 0 ? 'PARTIAL' : 'UNPAID'

              const fee = await tx.fee.create({
                data: {
                  studentId: student.id,
                  enrollmentId: enrollment.id,
                  amount: baseFee,
                  discountAmount: discountAmountValue,
                  finalAmount: finalAmount,
                  paidAmount: paidAmount,
                  dueDate: today,
                  cycleDate: cycleDate,
                  status: feeStatus,
                  discountId: discountId
                }
              })

              // Create Transaction Record (if cash collected)
              if (paidAmount > 0) {
                await tx.transaction.create({
                  data: {
                    feeId: fee.id,
                    amount: paidAmount,
                    collectedById: currentUser.id
                  }
                })
              }

              return { student, enrollmentId: enrollment.id, courseName: targetAssignment.course.name, slotInfo, joiningDate: today, feeId: fee.id, amountPaid: paidAmount, newStatus: feeStatus }
            } else {
              // If enrolling without paying now, automatically generate UNPAID initial voucher
              const fee = await tx.fee.create({
                data: {
                  studentId: student.id,
                  enrollmentId: enrollment.id,
                  amount: baseFee,
                  discountAmount: 0,
                  finalAmount: baseFee,
                  paidAmount: 0,
                  dueDate: today,
                  cycleDate: cycleDate,
                  status: 'UNPAID'
                }
              })

              return { student, enrollmentId: enrollment.id, courseName: targetAssignment.course.name, slotInfo, joiningDate: today, feeId: fee.id, amountPaid: 0, newStatus: 'UNPAID' }
            }
          }

          return { student, enrollmentId: null, courseName: null, slotInfo: null, joiningDate: null, feeId: null, amountPaid: 0, newStatus: null }
        })
        break
      } catch (err: unknown) {
        const prismaErr = err as { code?: string; meta?: { target?: string[] } }
        if (prismaErr?.code === 'P2002' && prismaErr?.meta?.target?.includes('studentId') && attempt < 2) {
          continue
        }
        throw err
      }
    }

    if (!result) {
      return { success: false, error: 'Failed to generate unique student ID. Please try again.' }
    }

    // Send welcome WhatsApp/SMS confirmation when enrolled
    if (result.enrollmentId && result.courseName && result.slotInfo && result.student.phone) {
      try {
        const startTime = new Date(result.slotInfo.startTime).toLocaleTimeString('en-PK', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Karachi'
        })
        const endTime = new Date(result.slotInfo.endTime).toLocaleTimeString('en-PK', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Karachi'
        })
        const joiningDateStr = (result.joiningDate ?? new Date()).toLocaleDateString('en-PK', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          timeZone: 'Asia/Karachi'
        })

        const admissionMessage = `*SHAMS COMMERCIAL INSTITUTE — ADMISSION CONFIRMATION*

Dear *${result.student.name}* (${result.student.studentId}),

Welcome to Shams Commercial Institute. Your admission has been successfully confirmed.

• *Course:* ${result.courseName}
• *Class Schedule:* ${result.slotInfo.days} (${startTime} – ${endTime})
• *Classroom:* ${result.slotInfo.roomName}
• *Commencement Date:* ${joiningDateStr}

Please ensure regular attendance and punctuality for your scheduled sessions.

Academic Administration
Shams Commercial Institute`

        const msgResponse = await sendSmartMessage(result.student.phone, admissionMessage, 'SMART')
        await prisma.smsMessage.create({
          data: {
            studentId: result.student.id,
            phoneNumber: result.student.phone,
            message: admissionMessage,
            direction: 'OUTBOUND',
            status: msgResponse.success ? 'SENT' : 'FAILED',
            textbeeId: msgResponse.channelUsed === 'WHATSAPP' ? null : (msgResponse.id || null),
            errorMsg: msgResponse.error || null,
            sentAt: msgResponse.success ? new Date() : null
          }
        })
      } catch (msgErr) {
        console.error('Welcome notification failed (non-fatal):', msgErr)
      }
    }
    
    // 4. Audit Logging (outside the transaction)
    const userName = currentUser.firstName ? `${currentUser.firstName} ${currentUser.lastName || ''}`.trim() : currentUser.email

    await logAudit({
      action: 'STUDENT_CREATED',
      entity: 'Student',
      entityId: result.student.id,
      userId: currentUser.id,
      userName: userName,
      details: {
        studentName: result.student.name,
      }
    })

    if (result.enrollmentId && result.courseName) {
      await logAudit({
        action: 'ENROLLMENT_CREATED',
        entity: 'Enrollment',
        entityId: result.enrollmentId,
        userId: currentUser.id,
        userName: userName,
        details: {
          studentName: result.student.name,
          courseName: result.courseName,
        }
      })
    }

    if (result.feeId && result.amountPaid > 0) {
      await logAudit({
        action: 'FEE_COLLECTED',
        entity: 'Fee',
        entityId: result.feeId,
        userId: currentUser.id,
        userName: userName,
        details: {
          studentName: result.student.name,
          amountPaid: result.amountPaid,
          newStatus: result.newStatus,
        }
      })
    }
    
    revalidatePath('/admin/students')
    revalidatePath('/admin/enrollment')
    revalidatePath('/admin/fees')
    revalidatePath('/admin/schedule')
    revalidatePath('/receptionist/students')
    revalidatePath('/receptionist/enrollment')
    revalidatePath('/receptionist/schedule')
    revalidatePath('/receptionist')
    
    return { success: true, studentId: result.student.studentId, studentDbId: result.student.id }
    
  } catch (error: unknown) {
    console.error('Onboarding transaction failed:', error)
    
    const err = error as { code?: string; meta?: { target?: string[] }; message?: string }
    if (err.code === 'P2002' && err.meta?.target?.includes('studentId')) {
      return { success: false, error: 'Could not generate a unique student ID. Please try again.' }
    }
    
    return { success: false, error: err.message || 'Transaction failed. No records were created.' }
  }
}
