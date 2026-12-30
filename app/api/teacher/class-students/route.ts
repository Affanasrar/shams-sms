// app/api/teacher/class-students/route.ts
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { verifyRoles } from '@/lib/auth-guard'

export async function GET(request: NextRequest) {
 try {
 const { searchParams } = new URL(request.url)
 const classId = searchParams.get('classId')

 if (!classId) {
 return NextResponse.json({ error: 'Missing classId' }, { status: 400 })
 }

 // Enforce TEACHER or ADMIN role
 const authCheck = await verifyRoles(['TEACHER', 'ADMIN'])
 if (!authCheck.authorized) {
 return NextResponse.json({ error: authCheck.error }, { status: authCheck.status })
 }

 // Ensure the class exists and (for teachers) belongs strictly to this teacher
 const classData = await prisma.courseOnSlot.findUnique({
 where: { id: classId },
 include: {
 course: true,
 slot: { include: { room: true } },
 enrollments: {
 where: { status: { in: ['ACTIVE', 'PENDING_COMPLETION'] } },
 include: { student: true },
 orderBy: { student: { name: 'asc' } }
 },
 teacher: true
 }
 })

 if (!classData) return NextResponse.json({ error: 'Class not found' }, { status: 404 })
 if (authCheck.user.role === 'TEACHER' && classData.teacherId !== authCheck.user.id) {
 return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
 }

 const students = classData.enrollments.map(e => ({
 id: e.student.id,
 studentId: e.student.studentId,
 name: e.student.name,
 fatherName: e.student.fatherName
 }))

 return NextResponse.json({
 course: { id: classData.course.id, name: classData.course.name },
 slot: classData.slot,
 students,
 totalStudents: students.length
 })
 } catch (error) {
 console.error('Error fetching class students:', error)
 return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
 }
}
