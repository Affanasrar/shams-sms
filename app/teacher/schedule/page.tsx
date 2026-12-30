import Link from 'next/link'
import { ArrowLeft, Calendar, Clock, MapPin, Users } from 'lucide-react'
import prisma from '@/lib/prisma'
import { requireTeacherRole } from '@/lib/auth-utils'
import { formatSlotTimeRange } from '@/lib/seat-engine'

export const dynamic = 'force-dynamic'

export default async function MySchedulePage() {
  const teacher = await requireTeacherRole()

  const myClasses = await prisma.courseOnSlot.findMany({
    where: { teacherId: teacher.id },
    include: {
      course: true,
      slot: { include: { room: true } },
      _count: {
        select: {
          enrollments: {
            where: { status: { in: ['ACTIVE', 'PENDING_COMPLETION'] } },
          },
        },
      },
    },
    orderBy: { slot: { startTime: 'asc' } },
  })

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/teacher" className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
          <ArrowLeft size={20} />
          Back to Dashboard
        </Link>
      </div>

      <div className="flex items-center gap-3">
        <div className="p-3 bg-indigo-100 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 rounded-xl">
          <Calendar size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-foreground">My Teaching Schedule</h1>
          <p className="text-sm text-muted-foreground">All assigned time slots and classrooms ({myClasses.length} active classes)</p>
        </div>
      </div>

      {myClasses.length === 0 ? (
        <div className="p-10 text-center bg-card border border-dashed border-border rounded-2xl text-muted-foreground">
          No classes are currently assigned to your schedule.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {myClasses.map((cls) => (
            <div key={cls.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-lg font-semibold text-foreground">{cls.course.name}</h2>
                <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                  {cls.slot.days}
                </span>
              </div>
              <div className="space-y-1.5 text-sm text-muted-foreground">
                <p className="flex items-center gap-2">
                  <Clock size={14} />
                  {formatSlotTimeRange(cls.slot.startTime, cls.slot.endTime)}
                </p>
                <p className="flex items-center gap-2">
                  <MapPin size={14} />
                  {cls.slot.room.name} (Capacity: {cls.slot.room.capacity})
                </p>
                <p className="flex items-center gap-2">
                  <Users size={14} />
                  {cls._count.enrollments} enrolled students
                </p>
              </div>
              <Link
                href={`/teacher/attendance/${cls.id}`}
                className="inline-flex w-full items-center justify-center rounded-xl bg-slate-900 dark:bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:opacity-90 transition"
              >
                Open Class Attendance
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
