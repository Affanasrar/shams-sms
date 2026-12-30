// app/teacher/layout.tsx
import { requireTeacherRole } from "@/lib/auth-utils"
import TeacherLayoutClient from "./layout-client"

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  await requireTeacherRole()
  return <TeacherLayoutClient>{children}</TeacherLayoutClient>
}
