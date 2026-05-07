'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';
import { useState } from 'react';
import {
  LayoutDashboard, Users, Building2, Layers, FileQuestion, Briefcase, MapPinned,
  Calculator, FileText, ShieldCheck, History, Bell, Settings, LogOut, Menu, X,
  ClipboardList,
} from 'lucide-react';
import { cn, ROLE_LABELS } from '@/lib/utils';
import { can, type Capability } from '@/lib/rbac';

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<any>;
  cap?: Capability;
};

const NAV: NavItem[] = [
  { href: '/dashboard',       label: 'Dashboard',       icon: LayoutDashboard, cap: 'VIEW_DASHBOARD' },
  { href: '/cases',           label: 'Cases',           icon: Briefcase,       cap: 'VIEW_BRANCH_CASES' },
  { href: '/fi',              label: 'Field Inspection',icon: MapPinned,       cap: 'VIEW_FI' },
  { href: '/credit',          label: 'Credit Analysis', icon: Calculator,      cap: 'PERFORM_CREDIT_ANALYSIS' },
  { href: '/credit/reports',  label: 'Credit Reports',  icon: FileText,        cap: 'GENERATE_CREDIT_REPORT' },
  { href: '/approvals',       label: 'Approvals',       icon: ShieldCheck },
  { href: '/admin/users',     label: 'Users',           icon: Users,           cap: 'MANAGE_USERS' },
  { href: '/admin/branches',  label: 'Branches',        icon: Building2,       cap: 'MANAGE_BRANCHES' },
  { href: '/admin/customer-types', label: 'Customer Types', icon: Layers,    cap: 'MANAGE_CUSTOMERS' },
  { href: '/admin/loan-products',  label: 'Loan Products',  icon: ClipboardList, cap: 'MANAGE_PRODUCTS' },
  { href: '/admin/questionnaires', label: 'Questionnaires', icon: FileQuestion, cap: 'MANAGE_QUESTIONNAIRES' },
  { href: '/audit-logs',      label: 'Audit Logs',      icon: History,         cap: 'VIEW_AUDIT_LOGS' },
  { href: '/notifications',   label: 'Notifications',   icon: Bell },
  { href: '/settings',        label: 'Settings',        icon: Settings,        cap: 'MANAGE_SETTINGS' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { data } = useSession();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const role = data?.user?.role;

  const visible = NAV.filter((n) => !n.cap || can(role, n.cap));

  return (
    <div className="min-h-screen flex bg-muted">
      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-60 bg-brand text-brand-fg transform transition-transform lg:translate-x-0 lg:static lg:flex',
          open ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex flex-col w-full">
          <div className="h-14 px-4 flex items-center justify-between border-b border-white/10">
            <Link href="/dashboard" className="flex items-center gap-2 font-semibold">
              <span className="inline-block h-7 w-7 rounded bg-gold text-brand text-xs font-black grid place-items-center">D</span>
              <span>Dhanam FI</span>
            </Link>
            <button className="lg:hidden text-white/80" onClick={() => setOpen(false)} aria-label="Close menu">
              <X size={18} />
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
            {visible.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(href + '/');
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2 rounded-md text-sm',
                    active
                      ? 'bg-white/10 text-white font-medium'
                      : 'text-white/70 hover:text-white hover:bg-white/5'
                  )}
                  onClick={() => setOpen(false)}
                >
                  <Icon size={16} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="p-3 border-t border-white/10 text-xs text-white/70">
            <div className="font-medium text-white truncate">{data?.user?.name}</div>
            <div className="truncate">{ROLE_LABELS[role ?? ''] ?? role ?? ''}</div>
            <button
              onClick={() => signOut({ callbackUrl: '/login' })}
              className="mt-2 inline-flex items-center gap-2 text-white/80 hover:text-white"
            >
              <LogOut size={14} /> Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile overlay */}
      {open && <div className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-border px-4 flex items-center justify-between sticky top-0 z-20">
          <button
            className="lg:hidden text-slate-700"
            onClick={() => setOpen((v) => !v)}
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>
          <div className="text-sm text-slate-500">
            <span className="font-medium text-slate-700">Dhanam Investment and Finance Private Limited</span>
          </div>
          <div className="text-xs text-slate-500">v0.1</div>
        </header>
        <main className="flex-1 p-4 sm:p-6 max-w-screen-2xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
