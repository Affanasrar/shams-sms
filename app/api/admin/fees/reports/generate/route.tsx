// app/api/admin/fees/reports/generate/route.ts
import React from 'react'
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { renderToBuffer } from '@react-pdf/renderer'
import { MonthlyReport, StudentReport, CourseReport, OverallReport } from '@/components/pdf'
import { ReportType } from '@prisma/client'
import { verifyAdminApiRole } from '@/lib/auth-utils'

function getCollectedAmount(fee: { status: string; paidAmount: unknown; finalAmount: unknown }): number {
 if (fee.status === 'PAID') {
 return Math.max(Number(fee.paidAmount), Number(fee.finalAmount))
 }
 if (fee.status === 'PARTIAL') {
 return Number(fee.paidAmount)
 }
 return 0
}

export async function GET(request: NextRequest) {
 // ✅ ROLE VERIFICATION: Verify admin access
 const { isAdmin } = await verifyAdminApiRole()
 if (!isAdmin) {
 return NextResponse.json(
 { error: 'Forbidden: Admin access required' },
 { status: 403 }
 )
 }
 try {
 const { searchParams } = new URL(request.url)
 const type = searchParams.get('type') as 'monthly' | 'student' | 'course' | 'overall'
 const month = parseInt(searchParams.get('month') || '0')
 const year = parseInt(searchParams.get('year') || '0')
 const studentId = searchParams.get('studentId')
 const courseId = searchParams.get('courseId')

 const generatedAt = new Date()

 // Map report type to ReportType enum
 const reportTypeMap = {
 monthly: ReportType.MONTHLY,
 student: ReportType.STUDENT,
 course: ReportType.COURSE,
 overall: ReportType.OVERALL
 }

 // Fetch the report format configuration (with safe fallback if not seeded yet)
 const existingFormat = await prisma.reportFormat.findUnique({
 where: { reportType: reportTypeMap[type] }
 })

 const reportFormat = existingFormat ?? {
 id: 'default',
 reportType: reportTypeMap[type],
 name: `Default ${type} Report`,
 showLogo: true,
 logoPosition: 'top-left',
 logoUrl: '/assets/images/logo.png',
 headerText: null,
 footerText: null,
 titleFontSize: 22,
 titleFontFamily: 'Helvetica-Bold',
 subtitleFontSize: 14,
 subtitleFontFamily: 'Helvetica-Bold',
 bodyFontSize: 10,
 bodyFontFamily: 'Helvetica',
 primaryColor: '#1f2937',
 secondaryColor: '#6b7280',
 accentColor: '#3b82f6',
 backgroundColor: '#ffffff',
 pageOrientation: 'portrait',
 pageSize: 'A4',
 marginTop: 40,
 marginBottom: 40,
 marginLeft: 40,
 marginRight: 40,
 showGeneratedDate: true,
 showPageNumbers: true,
 showInstitutionInfo: true,
 institutionName: 'Shams Commercial Institute',
 institutionAddress: null,
 institutionPhone: null,
 institutionEmail: null,
 monthlyShowStudentDetails: true,
 monthlyShowPaymentHistory: true,
 studentShowFeeBreakdown: true,
 studentShowPaymentTimeline: true,
 courseShowStudentList: true,
 overallShowCharts: false,
 overallShowMonthlyTrends: true,
 }

 let pdfComponent: React.ReactElement

 switch (type) {
 case 'monthly': {
 if (!month || month < 1 || month > 12 || !year || year < 2000) {
 return NextResponse.json({ error: 'Valid month (1-12) and year are required' }, { status: 400 })
 }
 const monthlyData = await generateMonthlyReport(month, year)
 pdfComponent = React.createElement(MonthlyReport, { data: monthlyData, generatedAt, format: reportFormat })
 break
 }

 case 'student': {
 if (!studentId) {
 return NextResponse.json({ error: 'Student ID required' }, { status: 400 })
 }
 const studentData = await generateStudentReport(studentId)
 pdfComponent = React.createElement(StudentReport, { data: studentData, generatedAt, format: reportFormat })
 break
 }

 case 'course': {
 if (!courseId) {
 return NextResponse.json({ error: 'Course ID required' }, { status: 400 })
 }
 const courseData = await generateCourseReport(courseId)
 pdfComponent = React.createElement(CourseReport, { data: courseData, generatedAt, format: reportFormat })
 break
 }

 case 'overall': {
 const overallData = await generateOverallReport()
 pdfComponent = React.createElement(OverallReport, { data: overallData, generatedAt, format: reportFormat })
 break
 }

 default:
 return NextResponse.json({ error: 'Invalid report type' }, { status: 400 })
 }

 const pdfBuffer = await renderToBuffer(pdfComponent as any)

 // Return PDF as response
 return new NextResponse(new Uint8Array(pdfBuffer), {
 headers: {
 'Content-Type': 'application/pdf',
 'Content-Disposition': `attachment; filename="${type}-report-${generatedAt.toISOString().split('T')[0]}.pdf"`,
 },
 })

 } catch (error) {
 console.error('Error generating report:', error)
 return NextResponse.json({ error: 'Failed to generate report' }, { status: 500 })
 }
}

async function generateMonthlyReport(month: number, year: number) {
 // Get all fees for the specified month using cycleDate
 const startDate = new Date(year, month - 1, 1)
 const endDate = new Date(year, month, 1)

 const fees = await prisma.fee.findMany({
 where: {
 cycleDate: {
 gte: startDate,
 lt: endDate
 }
 },
 include: {
 student: true,
 enrollment: {
 include: {
 courseOnSlot: {
 include: {
 course: true
 }
 }
 }
 },
 transactions: {
 orderBy: {
 date: 'desc'
 },
 take: 1
 }
 },
 orderBy: [
 { student: { studentId: 'asc' } }
 ]
 })

 // Calculate totals
 const totalCollected = fees.reduce((sum, f) => sum + getCollectedAmount(f), 0)

 const totalPending = fees
 .filter(f => f.status === 'UNPAID' || f.status === 'PARTIAL')
 .reduce((sum, f) => sum + Math.max(0, Number(f.finalAmount) - Number(f.paidAmount)), 0)

 const totalStudents = new Set(fees.map(f => f.studentId)).size

 return {
 month,
 year,
 totalCollected,
 totalPending,
 totalStudents,
 fees: fees.map(fee => ({
 id: fee.id,
 enrollmentId: fee.enrollment?.id,
 studentId: fee.student.studentId,
 studentName: fee.student.name,
 fatherName: fee.student.fatherName,
 courseName: fee.enrollment?.courseOnSlot?.course?.name || 'Unknown Course',
 amount: Number(fee.finalAmount),
 status: fee.status,
 dueDate: fee.dueDate,
 paidDate: fee.transactions[0]?.date
 }))
 }
}

async function generateStudentReport(studentId: string) {
 // Get student details
 const student = await prisma.student.findUnique({
 where: { studentId }
 })

 if (!student) {
 throw new Error('Student not found')
 }

 // Get all fees for this student
 const fees = await prisma.fee.findMany({
 where: { studentId: student.id },
 include: {
 enrollment: {
 include: {
 courseOnSlot: {
 include: {
 course: true
 }
 }
 }
 },
 transactions: {
 orderBy: {
 date: 'desc'
 },
 take: 1
 }
 },
 orderBy: [
 { cycleDate: 'desc' }
 ]
 })

 // Calculate totals
 const totalPaid = fees.reduce((sum, f) => sum + getCollectedAmount(f), 0)

 const totalPending = fees
 .filter(f => f.status === 'UNPAID' || f.status === 'PARTIAL')
 .reduce((sum, f) => sum + Math.max(0, Number(f.finalAmount) - Number(f.paidAmount)), 0)

 const totalFees = totalPaid + totalPending

 return {
 student: {
 id: student.id,
 studentId: student.studentId,
 name: student.name,
 fatherName: student.fatherName,
 phone: student.phone,
 admission: student.admission
 },
 totalPaid,
 totalPending,
 totalFees,
 fees: fees.map(fee => ({
 id: fee.id,
 enrollmentId: fee.enrollment?.id,
 courseName: fee.enrollment?.courseOnSlot?.course?.name || 'Unknown Course',
 amount: Number(fee.finalAmount),
 status: fee.status,
 dueDate: fee.dueDate,
 paidDate: fee.transactions[0]?.date,
 month: fee.cycleDate.getMonth() + 1,
 year: fee.cycleDate.getFullYear()
 }))
 }
}

async function generateCourseReport(courseId: string) {
 // Get course details
 const course = await prisma.course.findUnique({
 where: { id: courseId }
 })

 if (!course) {
 throw new Error('Course not found')
 }

 // Get all enrollments for this course (include fees + latest transaction in one query — eliminates N+1!)
 const enrollments = await prisma.enrollment.findMany({
 where: {
 courseOnSlot: {
 courseId: courseId
 },
 status: { in: ['ACTIVE', 'PENDING_COMPLETION'] }
 },
 include: {
 student: true,
 fees: {
 include: {
 transactions: {
 orderBy: { date: 'desc' },
 take: 1
 }
 }
 }
 }
 })

 // Calculate data for each student without N+1 queries
 const students = enrollments.map((enrollment) => {
 const fees = enrollment.fees

 const totalPaid = fees.reduce((sum, f) => sum + getCollectedAmount(f), 0)

 const totalPending = fees
 .filter(f => f.status === 'UNPAID' || f.status === 'PARTIAL')
 .reduce((sum, f) => sum + Math.max(0, Number(f.finalAmount) - Number(f.paidAmount)), 0)

 const lastPayment = fees
 .filter(f => f.transactions.length > 0)
 .sort((a, b) => new Date(b.transactions[0].date).getTime() - new Date(a.transactions[0].date).getTime())[0]?.transactions[0].date

 return {
 enrollmentId: enrollment.id,
 id: enrollment.student.id,
 studentId: enrollment.student.studentId,
 name: enrollment.student.name,
 fatherName: enrollment.student.fatherName,
 totalPaid,
 totalPending,
 lastPayment
 }
 })

 // Calculate totals
 const totalCollected = students.reduce((sum, s) => sum + s.totalPaid, 0)
 const totalPending = students.reduce((sum, s) => sum + s.totalPending, 0)
 const totalStudents = students.length

 return {
 course: {
 id: course.id,
 name: course.name,
 durationMonths: course.durationMonths,
 baseFee: Number(course.baseFee),
 feeType: course.feeType
 },
 totalStudents,
 totalCollected,
 totalPending,
 students
 }
}

async function generateOverallReport() {
 // Get all courses with enrollment counts
 const courses = await prisma.course.findMany({
 include: {
 _count: {
 select: {
 slotAssignments: {
 where: {
 enrollments: {
 some: {
 status: 'ACTIVE'
 }
 }
 }
 }
 }
 }
 }
 })

 // Get course-wise collection data (include ALL enrollments for historical collected revenue, count active/pending students)
 const courseData = await Promise.all(
 courses.map(async (course) => {
 const enrollments = await prisma.enrollment.findMany({
 where: {
 courseOnSlot: {
 courseId: course.id
 }
 },
 include: {
 fees: true
 }
 })

 const activeStudentCount = enrollments.filter(
 e => e.status === 'ACTIVE' || e.status === 'PENDING_COMPLETION'
 ).length

 const collected = enrollments.flatMap(e => e.fees)
 .reduce((sum, f) => sum + getCollectedAmount(f), 0)

 const pending = enrollments
 .filter(e => e.status === 'ACTIVE' || e.status === 'PENDING_COMPLETION')
 .flatMap(e => e.fees)
 .filter(f => f.status === 'UNPAID' || f.status === 'PARTIAL')
 .reduce((sum, f) => sum + Math.max(0, Number(f.finalAmount) - Number(f.paidAmount)), 0)

 return {
 id: course.id,
 name: course.name,
 studentCount: activeStudentCount,
 collected,
 pending
 }
 })
 )

 // Get monthly data for the last 12 months
 const monthlyData = []
 const now = new Date()

 for (let i = 11; i >= 0; i--) {
 const date = new Date(now.getFullYear(), now.getMonth() - i, 1)
 const month = date.getMonth() + 1
 const year = date.getFullYear()
 const startDate = new Date(year, month - 1, 1)
 const endDate = new Date(year, month, 1)

 const fees = await prisma.fee.findMany({
 where: {
 cycleDate: {
 gte: startDate,
 lt: endDate
 }
 }
 })

 const collected = fees.reduce((sum, f) => sum + getCollectedAmount(f), 0)

 const pending = fees
 .filter(f => f.status === 'UNPAID' || f.status === 'PARTIAL')
 .reduce((sum, f) => sum + Math.max(0, Number(f.finalAmount) - Number(f.paidAmount)), 0)

 monthlyData.push({ month, year, collected, pending })
 }

 // Calculate totals
 const totalStudents = await prisma.student.count()
 const totalCourses = courses.length
 const totalCollected = courseData.reduce((sum, c) => sum + c.collected, 0)
 const totalPending = courseData.reduce((sum, c) => sum + c.pending, 0)

 return {
 totalStudents,
 totalCourses,
 totalCollected,
 totalPending,
 courses: courseData,
 monthlyData
 }
}
