import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { verifyAdminApiRole } from '@/lib/auth-utils'

export async function PUT(
 request: NextRequest,
 { params }: { params: Promise<{ id: string }> }
) {
 const { isAdmin } = await verifyAdminApiRole()
 if (!isAdmin) {
 return NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 })
 }

 try {
 const { id } = await params
 const body = await request.json()
 const { smsReminderEnabled } = body

 if (typeof smsReminderEnabled !== 'boolean') {
 return NextResponse.json({ error: 'Invalid smsReminderEnabled value' }, { status: 400 })
 }

 const updatedStudent = await prisma.student.update({
 where: { id },
 data: { smsReminderEnabled }
 })

 return NextResponse.json(updatedStudent)
 } catch (error) {
 console.error('Error updating student:', error)
 return NextResponse.json({ error: 'Failed to update student' }, { status: 500 })
 }
}