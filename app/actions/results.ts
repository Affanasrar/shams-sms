// app/actions/results.ts
'use server'

import prisma from '@/lib/prisma'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireRole, verifyRoles } from '@/lib/auth-guard'

// 1. Helper: Find what courses a student has taken
export async function getStudentCourses(studentId: string) {
 await requireRole(['ADMIN', 'TEACHER'])
 const enrollments = await prisma.enrollment.findMany({
 where: { studentId: studentId },
 include: {
 courseOnSlot: {
 include: { course: true }
 }
 }
 })

 // Simplify the data for the frontend
 return enrollments.map(e => ({
 courseId: e.courseOnSlot.courseId,
 courseName: e.courseOnSlot.course.name,
 status: e.status
 }))
}

// 2. Action: Save the Result
export async function saveResult(prevState: any, formData: FormData) {
 const authCheck = await verifyRoles(['ADMIN', 'TEACHER'])
 if (!authCheck.authorized) {
 return { success: false, error: authCheck.error }
 }
 const studentId = formData.get('studentId') as string
 const courseId = formData.get('courseId') as string
 const marks = parseFloat(formData.get('marks') as string)
 const total = parseFloat(formData.get('total') as string)
 const grade = formData.get('grade') as string
 const attempt = parseInt(formData.get('attempt') as string) || 1

 if (!studentId || !courseId) return { success: false, error: "Invalid Selection" }

 if (isNaN(marks) || isNaN(total) || total <= 0 || marks < 0 || marks > total) {
 return { success: false, error: "Invalid marks: total must be > 0 and marks must be between 0 and total." }
 }

 let studentRouteId: string
 try {
 const student = await prisma.student.findUnique({
 where: { id: studentId },
 select: { studentId: true }
 })

 if (!student) {
 return { success: false, error: "Student not found" }
 }

 studentRouteId = student.studentId

 await prisma.result.create({
 data: {
 studentId,
 courseId,
 marks,
 total,
 grade,
 attempt
 }
 })
 } catch (error) {
 return { success: false, error: "Database Error" }
 }

 revalidatePath(`/admin/students/${studentRouteId}`)
 redirect(`/admin/students/${studentRouteId}`)
}