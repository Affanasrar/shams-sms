// lib/auth-guard.ts
import { auth } from '@clerk/nextjs/server'
import prisma from '@/lib/prisma'
import { Role, User } from '@prisma/client'

export type AuthGuardResult =
  | { authorized: true; user: User }
  | { authorized: false; error: string; status: 401 | 403 }

/**
 * Non-throwing role verification helper for Server Actions and API Routes.
 * Resolves the authenticated Prisma User via Clerk auth() and checks allowed roles.
 */
export async function verifyRoles(allowedRoles: Role[]): Promise<AuthGuardResult> {
  const { userId } = await auth()

  if (!userId) {
    return {
      authorized: false,
      error: 'Unauthorized: Please sign in.',
      status: 401,
    }
  }

  const user = await prisma.user.findUnique({
    where: { clerkId: userId },
  })

  if (!user) {
    return {
      authorized: false,
      error: 'Unauthorized: User account not found.',
      status: 401,
    }
  }

  if (!allowedRoles.includes(user.role)) {
    return {
      authorized: false,
      error: `Forbidden: Requires ${allowedRoles.join(' or ')} access.`,
      status: 403,
    }
  }

  return { authorized: true, user }
}

/**
 * Throwing role verification helper for Server Actions that propagate errors.
 */
export async function requireRole(allowedRoles: Role[]): Promise<User> {
  const result = await verifyRoles(allowedRoles)
  if (!result.authorized) {
    throw new Error(result.error)
  }
  return result.user
}
