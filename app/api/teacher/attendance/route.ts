import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { verifyRoles } from '@/lib/auth-guard'

export async function POST(req: Request) {
 const authCheck = await verifyRoles(['TEACHER', 'ADMIN'])
 if (!authCheck.authorized) {
 return NextResponse.json({ success: false, error: authCheck.error }, { status: authCheck.status })
 }

 try {
 const body = await req.json()
 // Expecting { classId, date, entries: [{ studentId, status }] }
 // Never trust client-supplied teacherId — derive from authenticated user
 const { classId, date, entries } = body
 if (!classId || !date || !entries || !Array.isArray(entries) || entries.length === 0) {
 return NextResponse.json({ success: false, error: 'Missing required attendance fields' }, { status: 400 })
 }

 const parsedDate = new Date(date)
 if (isNaN(parsedDate.getTime())) {
 return NextResponse.json({ success: false, error: 'Invalid date format' }, { status: 400 })
 }

 // Verify class exists and teacher owns it (admins allowed to override)
 const courseOnSlot = await prisma.courseOnSlot.findUnique({
 where: { id: classId },
 select: { teacherId: true },
 })

 if (!courseOnSlot) {
 return NextResponse.json({ success: false, error: 'Class not found' }, { status: 404 })
 }

 if (authCheck.user.role === 'TEACHER' && courseOnSlot.teacherId !== authCheck.user.id) {
 return NextResponse.json({ success: false, error: 'Forbidden: Not assigned to this class' }, { status: 403 })
 }

 // Verify students belong to this class
 const validEnrollments = await prisma.enrollment.findMany({
 where: {
 courseOnSlotId: classId,
 status: { in: ['ACTIVE', 'PENDING_COMPLETION'] },
 },
 select: { studentId: true },
 })
 const validStudentIds = new Set(validEnrollments.map((e) => e.studentId))
 const validEntries = entries.filter(
 (entry: { studentId?: string; status?: string }) =>
 entry.studentId && validStudentIds.has(entry.studentId)
 )

 if (validEntries.length === 0) {
 return NextResponse.json({ success: false, error: 'No valid enrolled students provided' }, { status: 400 })
 }

 const actorId = authCheck.user.id

 await prisma.$transaction(
 validEntries.map((entry: { studentId: string; status: 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE' }) =>
 prisma.attendance.upsert({
 where: {
 studentId_courseOnSlotId_date: {
 studentId: entry.studentId,
 courseOnSlotId: classId,
 date: parsedDate,
 },
 },
 update: {
 status: entry.status,
 markedById: actorId,
 },
 create: {
 date: parsedDate,
 status: entry.status,
 studentId: entry.studentId,
 courseOnSlotId: classId,
 markedById: actorId,
 },
 }),
 ),
 )

 return NextResponse.json({ success: true })
 } catch (error) {
 console.error('API teacher attendance error', error)
 return NextResponse.json({ success: false, error: 'Failed to save attendance' }, { status: 500 })
 }
}
