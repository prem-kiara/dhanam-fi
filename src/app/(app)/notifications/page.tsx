import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/server';
import { PageHeader } from '@/components/page-header';
import Link from 'next/link';
import { formatDateTime } from '@/lib/utils';
import { redirect } from 'next/navigation';

async function markAllRead() {
  'use server';
  const s = await requireSession();
  await prisma.notification.updateMany({ where: { userId: s.user.id, readAt: null }, data: { readAt: new Date() } });
  redirect('/notifications');
}

export default async function NotificationsPage() {
  const session = await requireSession();
  const items = await prisma.notification.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  return (
    <>
      <PageHeader title="Notifications" actions={
        <form action={markAllRead}><button className="btn btn-secondary">Mark all read</button></form>
      } />
      <div className="card divide-y divide-border">
        {items.length === 0 && <div className="card-pad text-slate-500">No notifications.</div>}
        {items.map(n => (
          <Link key={n.id} href={n.link ?? '#'} className={`block card-pad hover:bg-slate-50 ${n.readAt ? 'text-slate-500' : ''}`}>
            <div className="text-sm font-medium">{n.title}</div>
            <div className="text-xs text-slate-600">{n.body}</div>
            <div className="text-xs text-slate-400 mt-1">{formatDateTime(n.createdAt)} · {n.type}</div>
          </Link>
        ))}
      </div>
    </>
  );
}
