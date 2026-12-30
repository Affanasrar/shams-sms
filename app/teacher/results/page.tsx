import Link from 'next/link'
import { ArrowLeft, GraduationCap } from 'lucide-react'
import prisma from '@/lib/prisma'
import { requireTeacherRole } from '@/lib/auth-utils'

export const dynamic = 'force-dynamic'

export default async function ResultsPage() {
  const teacher = await requireTeacherRole()

  const myClasses = await prisma.courseOnSlot.findMany({
    where: { teacherId: teacher.id },
    select: { courseId: true },
  })
  const courseIds = Array.from(new Set(myClasses.map((c) => c.courseId)))

  const recentResults = courseIds.length > 0
    ? await prisma.result.findMany({
        where: { courseId: { in: courseIds } },
        include: {
          student: { select: { name: true, studentId: true } },
          course: { select: { name: true } },
        },
        orderBy: { date: 'desc' },
        take: 50,
      })
    : []

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/teacher" className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
          <ArrowLeft size={20} />
          Back to Dashboard
        </Link>
      </div>

      <div className="flex items-center gap-3">
        <div className="p-3 bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 rounded-xl">
          <GraduationCap size={24} />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Exam Results</h1>
          <p className="text-sm text-muted-foreground">Recent exam results for students in your assigned courses</p>
        </div>
      </div>

      {recentResults.length === 0 ? (
        <div className="p-10 text-center bg-card border border-dashed border-border rounded-2xl text-muted-foreground">
          No exam results recorded for your courses yet.
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted text-xs uppercase text-muted-foreground border-b border-border">
                <tr>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-5 py-3">Course</th>
                  <th className="px-5 py-3">Marks</th>
                  <th className="px-5 py-3">Grade</th>
                  <th className="px-5 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recentResults.map((res) => {
                  const pct = Number(res.total) > 0 ? ((Number(res.marks) / Number(res.total)) * 100).toFixed(1) : '0.0'
                  return (
                    <tr key={res.id} className="hover:bg-muted/60">
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-foreground">{res.student.name}</div>
                        <div className="text-xs text-muted-foreground">{res.student.studentId}</div>
                      </td>
                      <td className="px-5 py-3.5 text-foreground">{res.course.name}</td>
                      <td className="px-5 py-3.5 font-mono text-foreground">
                        {Number(res.marks)} / {Number(res.total)} ({pct}%)
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                          {res.grade || '—'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-muted-foreground">
                        {res.date.toLocaleDateString('en-PK', { timeZone: 'Asia/Karachi' })}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
