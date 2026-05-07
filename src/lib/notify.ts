// Single entry point for notifications.
// Creates in-app row(s) and (best-effort) sends emails too.
import { prisma } from '@/lib/db';
import { sendEmail, brandHtml } from '@/lib/email';

export type Notify = {
  userId: string;
  type: string;        // CASE_ASSIGNED | FI_SUBMITTED | APPROVAL_REQUIRED | DECISION
  title: string;
  body: string;
  link?: string | null;
  email?: boolean;     // default true
};

export async function notify(n: Notify) {
  await prisma.notification.create({
    data: { userId: n.userId, type: n.type, title: n.title, body: n.body, link: n.link ?? null },
  });

  if (n.email === false) return;

  const u = await prisma.user.findUnique({ where: { id: n.userId } });
  if (!u || !u.email) return;
  const baseUrl = process.env.NEXTAUTH_URL || 'http://localhost:3010';
  const fullLink = n.link ? `${baseUrl}${n.link.startsWith('/') ? n.link : '/' + n.link}` : baseUrl;
  const html = brandHtml(n.title, escapeHtml(n.body).replace(/\n/g, '<br/>'), 'Open in Dhanam FI', fullLink);
  await sendEmail({ to: u.email, subject: n.title, text: `${n.body}\n\n${fullLink}`, html });
}

export async function notifyMany(userIds: string[], rest: Omit<Notify, 'userId'>) {
  for (const userId of userIds) await notify({ userId, ...rest });
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
