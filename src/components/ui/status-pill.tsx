import { cn } from '@/lib/utils';

type Tone = 'neutral' | 'info' | 'warning' | 'success' | 'danger' | 'gold';

const TONE_CLASS: Record<Tone, string> = {
  neutral: 'pill-neutral',
  info: 'pill-info',
  warning: 'pill-warning',
  success: 'pill-success',
  danger: 'pill-danger',
  gold: 'pill-gold',
};

export function StatusPill({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
}) {
  return <span className={cn('pill', TONE_CLASS[tone], className)}>{children}</span>;
}
