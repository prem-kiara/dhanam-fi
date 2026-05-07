import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number | null | undefined): string {
  if (amount == null || isNaN(amount)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatNumber(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return '—';
  return new Intl.NumberFormat('en-IN').format(n);
}

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return '—';
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export function generateCaseNumber(): string {
  // DH-YYMM-XXXXXX
  const now = new Date();
  const yymm = `${now.getFullYear().toString().slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rnd = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `DH-${yymm}-${rnd}`;
}

export function generateTempPassword(length = 10): string {
  // Avoid ambiguous chars (0/O, 1/l/I)
  const charset = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#$';
  let pwd = '';
  for (let i = 0; i < length; i++) {
    pwd += charset[Math.floor(Math.random() * charset.length)];
  }
  return pwd;
}

export const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  BRANCH_MANAGER: 'Branch Manager',
  CREDIT_MANAGER: 'Credit Manager',
  FIELD_OFFICER: 'Field Officer',
  OPERATIONS: 'Operations',
  MANAGEMENT: 'Management',
};

export const CASE_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  ASSIGNED: 'Assigned',
  FI_IN_PROGRESS: 'FI In Progress',
  FI_SUBMITTED: 'FI Submitted',
  UNDER_CREDIT_REVIEW: 'Under Credit Review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CONDITIONAL_APPROVAL: 'Conditional Approval',
  DISBURSED: 'Disbursed',
  CLOSED: 'Closed',
};

export const STATUS_TONE: Record<string, 'neutral' | 'info' | 'warning' | 'success' | 'danger' | 'gold'> = {
  DRAFT: 'neutral',
  ASSIGNED: 'info',
  FI_IN_PROGRESS: 'warning',
  FI_SUBMITTED: 'info',
  UNDER_CREDIT_REVIEW: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  CONDITIONAL_APPROVAL: 'gold',
  DISBURSED: 'success',
  CLOSED: 'neutral',
};
