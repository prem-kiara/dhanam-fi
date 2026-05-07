import { cn } from '@/lib/utils';

export function Empty({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('text-center py-10 text-slate-500', className)}>
      <div className="font-medium text-slate-700">{title}</div>
      {description && <div className="text-sm mt-1">{description}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
