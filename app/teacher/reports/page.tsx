// app/teacher/reports/page.tsx
import prisma from '@/lib/prisma'
import { ReportGenerator } from './report-generator'
import { PageLayout } from '@/components/ui'
import { requireTeacherRole } from '@/lib/auth-utils'

export default async function TeacherReportsPage() {
 const dbUser = await requireTeacherRole()

 const myClasses = await prisma.courseOnSlot.findMany({
 where: { teacherId: dbUser.id },
 include: { course: true, slot: { include: { room: true } }, _count: { select: { enrollments: { where: { status: { in: ['ACTIVE', 'PENDING_COMPLETION'] } } } } } },
 orderBy: { slot: { startTime: 'asc' } }
 })

 return (
 <PageLayout>
 <div className="max-w-4xl mx-auto space-y-6">
 <div>
 <h1 className="text-2xl font-bold">Reports</h1>
 <p className="text-muted-foreground">Generate attendance and student list reports for your classes.</p>
 </div>

 <ReportGenerator classes={myClasses} teacherId={dbUser.id} />
 </div>
 </PageLayout>
 )
}
