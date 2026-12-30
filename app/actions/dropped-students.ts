// app/actions/dropped-students.ts
'use server'

import prisma from '@/lib/prisma'
import { revalidatePath } from 'next/cache'
import { getFeeForStudent } from '@/lib/course-fees'
import { requireRole } from '@/lib/auth-guard'

/**
 * Re-enroll a dropped student
 * Changes status from DROPPED back to ACTIVE
 * Optionally creates new fees if they want to continue
 */
export async function reEnrollStudent(
 enrollmentId: string,
 options?: {
 extendDays?: number
 }
) {
 await requireRole(['ADMIN'])
 console.log(`⚡ Re-enrolling student in enrollment ${enrollmentId}`)

 const updatedEnrollment = await prisma.$transaction(async (tx) => {
 // Get the enrollment details
 const enrollment = await tx.enrollment.findUnique({
 where: { id: enrollmentId },
 include: {
 student: true,
 courseOnSlot: {
 include: {
 course: true,
 slot: { include: { room: true } }
 }
 }
 }
 })

 if (!enrollment) {
 throw new Error('Enrollment not found')
 }

 if (enrollment.status !== 'DROPPED') {
 throw new Error('Only dropped enrollments can be re-enrolled')
 }

 // Check room capacity before re-enrolling
 const currentOccupancy = await tx.enrollment.count({
 where: {
 courseOnSlot: { slotId: enrollment.courseOnSlot.slotId },
 status: { in: ['ACTIVE', 'PENDING_COMPLETION'] }
 }
 })
 if (currentOccupancy >= enrollment.courseOnSlot.slot.room.capacity) {
 throw new Error(
 `Cannot re-enroll: ${enrollment.courseOnSlot.slot.room.name} is full (${currentOccupancy}/${enrollment.courseOnSlot.slot.room.capacity} seats occupied).`
 )
 }

 // Calculate new end date
 const today = new Date()
 const newEndDate = new Date(today)
 
 if (options?.extendDays) {
 newEndDate.setDate(newEndDate.getDate() + options.extendDays)
 } else {
 // Default: extend by course duration
 newEndDate.setMonth(newEndDate.getMonth() + enrollment.courseOnSlot.course.durationMonths)
 }

 // Update enrollment status and dates
 const updatedEnrollment = await tx.enrollment.update({
 where: { id: enrollmentId },
 data: {
 status: 'ACTIVE',
 endDate: newEndDate,
 extendedDays: (enrollment.extendedDays || 0) + (options?.extendDays || 0)
 }
 })

 // Create a new fee for the current month only if MONTHLY and none exists for this cycle
 if (enrollment.courseOnSlot.course.feeType === 'MONTHLY') {
 const cycleDate = new Date(Date.UTC(today.getFullYear(), today.getMonth(), 1))
 const existingFee = await tx.fee.findFirst({
 where: {
 enrollmentId,
 cycleDate: {
 gte: cycleDate,
 lt: new Date(Date.UTC(today.getFullYear(), today.getMonth() + 1, 1))
 }
 }
 })

 if (!existingFee) {
 const studentFee = await getFeeForStudent(enrollmentId)
 await tx.fee.create({
 data: {
 studentId: enrollment.studentId,
 enrollmentId: enrollmentId,
 amount: studentFee,
 discountAmount: 0,
 finalAmount: studentFee,
 rolloverAmount: 0,
 dueDate: today,
 cycleDate: cycleDate,
 status: 'UNPAID'
 }
 })
 }
 }

 console.log(`✅ Student re-enrolled successfully`)
 return updatedEnrollment
 })

 revalidatePath('/admin/dropped-students')
 return updatedEnrollment
}

/**
 * Extend a dropped student's enrollment period without changing status
 * This allows extending the endDate for consideration
 */
export async function extendDroppedStudent(
 enrollmentId: string,
 extendDays: number
) {
 await requireRole(['ADMIN'])
 console.log(`⚡ Extending dropped student enrollment ${enrollmentId} by ${extendDays} days`)

 const updatedEnrollment = await prisma.$transaction(async (tx) => {
 const enrollment = await tx.enrollment.findUnique({
 where: { id: enrollmentId }
 })

 if (!enrollment) {
 throw new Error('Enrollment not found')
 }

 // Update endDate and extendedDays
 const newEndDate = new Date(enrollment.endDate || new Date())
 newEndDate.setDate(newEndDate.getDate() + extendDays)

 const updatedEnrollment = await tx.enrollment.update({
 where: { id: enrollmentId },
 data: {
 endDate: newEndDate,
 extendedDays: (enrollment.extendedDays || 0) + extendDays
 }
 })

 console.log(`✅ Dropped student extension recorded`)
 return updatedEnrollment
 })

 revalidatePath('/admin/dropped-students')
 return updatedEnrollment
}

/**
 * Get summary stats for dropped students
 */
export async function getDroppedStudentsStats() {
 await requireRole(['ADMIN'])
 const dropped = await prisma.enrollment.findMany({
 where: { status: 'DROPPED' },
 select: { endDate: true }
 })

 const monthCounts = new Map<string, number>()
 for (const row of dropped) {
 const key = row.endDate
 ? `${row.endDate.getUTCFullYear()}-${String(row.endDate.getUTCMonth() + 1).padStart(2, '0')}`
 : 'unknown'
 monthCounts.set(key, (monthCounts.get(key) || 0) + 1)
 }

 return {
 totalDropped: dropped.length,
 byMonth: Array.from(monthCounts.entries())
 .sort((a, b) => b[0].localeCompare(a[0]))
 .map(([month, count]) => ({
 date: month,
 count
 }))
 }
}
