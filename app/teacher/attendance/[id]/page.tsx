// app/teacher/attendance/[id]/page.tsx
import { auth } from "@clerk/nextjs/server"
import prisma from "@/lib/prisma"
import { redirect } from "next/navigation"
import { AttendanceForm } from "./attendance-form" // 👈 Import the new component
import Link from "next/link"
import { ArrowLeft } from "lucide-react"

export default async function MarkClassAttendance({ params }: { params: Promise<{ id: string }> }) {
 const { id } = await params
 const { userId } = await auth()
 
 if (!userId) redirect("/sign-in")

 // 1. Get Teacher Info and verify TEACHER role
 const teacher = await prisma.user.findUnique({ where: { clerkId: userId } })
 if (!teacher || teacher.role !== 'TEACHER') redirect("/")

 // 2. Get Class & Students
 const classData = await prisma.courseOnSlot.findUnique({
 where: { id },
 include: {
 course: true,
 slot: { include: { room: true } },
 enrollments: {
 where: { status: 'ACTIVE' },
 include: { student: true },
 orderBy: { student: { name: 'asc' } }
 }
 }
 })

 if (!classData) return <div>Class not found</div>

 // 3. Verify class ownership (prevent Cross-Teacher IDOR)
 if (classData.teacherId !== teacher.id) {
 redirect("/teacher/attendance")
 }

 return (
 <div className="max-w-3xl mx-auto space-y-6">
 <div className="flex items-center gap-4 mb-6">
 <Link href="/teacher/attendance" className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
 <ArrowLeft size={20} />
 Back to Attendance
 </Link>
 </div>
 
 <div className="mb-8">
 <h1 className="text-2xl font-bold">{classData.course.name}</h1>
 <p className="text-muted-foreground">Marking attendance for {new Date().toLocaleDateString('en-US', { timeZone: 'Asia/Karachi' })}</p>
 <div className="flex flex-wrap items-center gap-4 mt-2 text-sm text-muted-foreground">
 <span>🕐 {new Date(classData.slot.startTime).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Karachi' })} - {new Date(classData.slot.endTime).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Karachi' })}</span>
 <span>📅 {classData.slot.days}</span>
 <span>🏫 {classData.slot.room.name}</span>
 </div>
 </div>

 {/* 👇 Render the Client Component with the data */}
 <AttendanceForm 
 classId={id} 
 teacherId={teacher.id} 
 enrollments={classData.enrollments} 
 />
 </div>
 )
}