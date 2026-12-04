import { cn } from '@/lib/utils'

interface Meta {
  label: string
  className: string
  dot?: string
}

export function StatusBadge({
  value,
  map,
  className,
}: {
  value: string
  map: Record<string, Meta>
  className?: string
}) {
  const meta = map[value] ?? { label: value, className: 'bg-muted text-muted-foreground' }
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
        meta.className,
        className,
      )}
    >
      {meta.dot && <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} />}
      {meta.label}
    </span>
  )
}
