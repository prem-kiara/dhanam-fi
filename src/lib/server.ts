// Server-side helpers for use in server components / API routes.
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { can, type Capability } from '@/lib/rbac';

export async function getSession() {
  return getServerSession(authOptions);
}

export async function requireSession() {
  const session = await getSession();
  if (!session) redirect('/login');
  if (session.user.mustChangePassword) {
    redirect('/change-password');
  }
  return session;
}

export async function requireCapability(cap: Capability) {
  const session = await requireSession();
  if (!can(session.user.role, cap)) {
    redirect('/dashboard?error=forbidden');
  }
  return session;
}
