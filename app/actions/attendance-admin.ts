// app/actions/attendance-admin.ts
'use server'

import prisma from '@/lib/prisma'
import { revalidatePath } from 'next/cache'
import { verifyRoles } from '@/lib/auth-guard'

export async function updateAttendance(
 classId: string,
 studentId: string,
 dateStr: string,
 status: string,
 _adminId?: string
) {
 const authCheck = await verifyRoles(['ADMIN'])
 if (!authCheck.authorized) {
 return { success: false, error: authCheck.error }
 }

 // Never trust client-supplied adminId — always use authenticated admin's Prisma User.id
 const authenticatedAdminId = authCheck.user.id

 try {
 const date = new Date(dateStr)

 // Check if attendance record already exists
 const existingAttendance = await prisma.attendance.findUnique({
 where: {
 studentId_courseOnSlotId_date: {
 studentId,
 courseOnSlotId: classId,
 date
 }
 }
 })

 if (existingAttendance) {
 // Update existing record
 await prisma.attendance.update({
 where: { id: existingAttendance.id },
 data: {
 status: status as 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE',
 markedById: authenticatedAdminId // Update who marked it (admin override)
 }
 })
 } else {
 // Create new record
 await prisma.attendance.create({
 data: {
 studentId,
 courseOnSlotId: classId,
 date,
 status: status as 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE',
 markedById: authenticatedAdminId
 }
 })
 }

 revalidatePath(`/admin/attendance/${classId}`)
 return { success: true }
 } catch (error) {
 console.error('Error updating attendance:', error)
 return { success: false, error: 'Failed to update attendance' }
 }
}