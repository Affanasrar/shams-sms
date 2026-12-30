"use client"

import { useEffect, useState } from "react"
import {
 CommandDialog,
 CommandEmpty,
 CommandGroup,
 CommandInput,
 CommandItem,
 CommandList,
 CommandSeparator,
} from "@/components/ui/command"
import { useRouter } from "next/navigation"
import { Users, DollarSign, Calendar, Settings, BookOpen, Loader2 } from "lucide-react"

interface Student {
 id: string
 studentId: string
 name: string
 phone?: string
}

interface Course {
 id: string
 name: string
}

interface Fee {
 id: string
 studentId: string
 amount: string
 status: string
 student?: { name: string; studentId: string }
}

export function CommandPaletteProvider({ children }: { children: React.ReactNode }) {
 const [open, setOpen] = useState(false)
 const [searchQuery, setSearchQuery] = useState("")
 const [students, setStudents] = useState<Student[]>([])
 const [courses, setCourses] = useState<Course[]>([])
 const [fees, setFees] = useState<Fee[]>([])
 const [isLoading, setIsLoading] = useState(false)
 const router = useRouter()

 useEffect(() => {
 const down = (e: KeyboardEvent) => {
 if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
 e.preventDefault()
 setOpen((open) => !open)
 // Clear search when dialog opens
 if (!open) {
 setSearchQuery("")
 }
 }
 }

 document.addEventListener("keydown", down)
 return () => document.removeEventListener("keydown", down)
 }, [open])

 // Debounced search with AbortController (avoids stale races & sync setState in effect)
 useEffect(() => {
 const trimmed = searchQuery.trim()
 if (trimmed.length === 0) {
 return
 }

 const controller = new AbortController()
 const timer = setTimeout(async () => {
 setIsLoading(true)
 try {
 const [studentsRes, coursesRes, feesRes] = await Promise.all([
 fetch(`/api/admin/search-students?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal }),
 fetch(`/api/admin/search-courses?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal }),
 fetch(`/api/admin/search-fees?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal }),
 ])

 const [studentsData, coursesData, feesData] = await Promise.all([
 studentsRes.ok ? studentsRes.json() : [],
 coursesRes.ok ? coursesRes.json() : [],
 feesRes.ok ? feesRes.json() : [],
 ])

 setStudents(Array.isArray(studentsData) ? studentsData : [])
 setCourses(Array.isArray(coursesData) ? coursesData : [])
 setFees(Array.isArray(feesData) ? feesData : [])
 } catch (error) {
 if ((error as Error)?.name !== "AbortError") {
 console.error("Search error:", error)
 }
 } finally {
 if (!controller.signal.aborted) {
 setIsLoading(false)
 }
 }
 }, 300) // 300ms debounce

 return () => {
 clearTimeout(timer)
 controller.abort()
 }
 }, [searchQuery])

 const navigationCommands = [
 {
 icon: <Users className="w-4 h-4" />,
 label: "All Students",
 value: "students",
 onSelect: () => {
 router.push("/admin/students")
 setOpen(false)
 },
 },
 {
 icon: <DollarSign className="w-4 h-4" />,
 label: "Fees Dashboard",
 value: "fees",
 onSelect: () => {
 router.push("/admin/fees/dashboard")
 setOpen(false)
 },
 },
 {
 icon: <Calendar className="w-4 h-4" />,
 label: "Schedule",
 value: "schedule",
 onSelect: () => {
 router.push("/admin/schedule")
 setOpen(false)
 },
 },
 {
 icon: <BookOpen className="w-4 h-4" />,
 label: "Enrollment",
 value: "enrollment",
 onSelect: () => {
 router.push("/admin/enrollment")
 setOpen(false)
 },
 },
 {
 icon: <Settings className="w-4 h-4" />,
 label: "Settings",
 value: "settings",
 onSelect: () => {
 router.push("/admin/settings")
 setOpen(false)
 },
 },
 ]

 const hasSearchResults = students.length > 0 || courses.length > 0 || fees.length > 0

 return (
 <>
 {children}
 <CommandDialog open={open} onOpenChange={setOpen}>
 <CommandInput
 placeholder="Search students, courses, fees... (⌘K)"
 onValueChange={(value) => {
 setSearchQuery(value)
 if (value.trim().length === 0) {
 setStudents([])
 setCourses([])
 setFees([])
 setIsLoading(false)
 }
 }}
 />
 <CommandList>
 {isLoading && searchQuery.trim().length > 0 && (
 <div className="flex items-center justify-center py-6">
 <Loader2 className="w-4 h-4 animate-spin mr-2" />
 <span className="text-sm text-muted-foreground">Searching...</span>
 </div>
 )}

 {!isLoading && !hasSearchResults && searchQuery.trim().length === 0 && (
 <>
 <CommandGroup heading="Navigation">
 {navigationCommands.map((item) => (
 <CommandItem
 key={item.value}
 value={item.value}
 onSelect={item.onSelect}
 className="cursor-pointer"
 >
 {item.icon}
 <span>{item.label}</span>
 </CommandItem>
 ))}
 </CommandGroup>
 </>
 )}

 {!isLoading && hasSearchResults && searchQuery.trim().length > 0 && (
 <>
 {students.length > 0 && (
 <>
 <CommandGroup heading="Students">
 {students.map((student) => (
 <CommandItem
 key={student.id}
 value={`${student.name} ${student.studentId} ${student.phone || ''}`}
 onSelect={() => {
 router.push(`/admin/students/${student.studentId}`)
 setOpen(false)
 }}
 className="cursor-pointer"
 >
 <Users className="w-4 h-4 mr-2" />
 <div className="flex flex-col">
 <span>{student.name}</span>
 <span className="text-xs text-muted-foreground">
 {student.studentId}{student.phone ? ` • ${student.phone}` : ''}
 </span>
 </div>
 </CommandItem>
 ))}
 </CommandGroup>
 <CommandSeparator />
 </>
 )}

 {courses.length > 0 && (
 <>
 <CommandGroup heading="Courses">
 {courses.map((course) => (
 <CommandItem
 key={course.id}
 value={course.name}
 onSelect={() => {
 router.push(`/admin/schedule?course=${course.id}`)
 setOpen(false)
 }}
 className="cursor-pointer"
 >
 <BookOpen className="w-4 h-4 mr-2" />
 <span>{course.name}</span>
 </CommandItem>
 ))}
 </CommandGroup>
 <CommandSeparator />
 </>
 )}

 {fees.length > 0 && (
 <>
 <CommandGroup heading="Fees">
 {fees.map((fee) => (
 <CommandItem
 key={fee.id}
 value={`${fee.student?.name || "Unknown"} ${fee.student?.studentId || ""}`}
 onSelect={() => {
 router.push(`/admin/fees?studentId=${fee.studentId}`)
 setOpen(false)
 }}
 className="cursor-pointer"
 >
 <DollarSign className="w-4 h-4 mr-2" />
 <div className="flex flex-col">
 <span>{fee.student?.name || "Unknown"}</span>
 <span className="text-xs text-muted-foreground">
 PKR {fee.amount} - {fee.status}
 </span>
 </div>
 </CommandItem>
 ))}
 </CommandGroup>
 </>
 )}
 </>
 )}

 {!isLoading && !hasSearchResults && searchQuery.trim().length > 0 && (
 <CommandEmpty>No results found for &ldquo;{searchQuery}&rdquo;</CommandEmpty>
 )}
 </CommandList>
 </CommandDialog>
 </>
 )
}
