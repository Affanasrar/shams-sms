import { redirect } from 'next/navigation'

export default async function EnrollmentRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  redirect(`/admin/enrollment/${id}/edit`)
}
