import { cn } from '@/lib/utils'

export function Logo({ className, showText = true, light = false }: { className?: string; showText?: boolean; light?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand text-white shadow-sm">
        <svg viewBox="0 0 64 64" className="h-6 w-6" aria-hidden>
          <path d="M18 46V18h28v6H25v16h13v-6h-6v-6h12v12c0 3.3-2.7 6-6 6H18z" fill="currentColor" />
          <circle cx="46" cy="20" r="4" className="fill-amber-400" />
        </svg>
      </div>
      {showText && (
        <div className="leading-tight">
          <p className={cn('text-sm font-bold tracking-tight', light ? 'text-white' : 'text-foreground')}>
            Genesis
          </p>
          <p className={cn('text-[10px] uppercase tracking-widest', light ? 'text-white/70' : 'text-muted-foreground')}>
            Montaje Industrial
          </p>
        </div>
      )}
    </div>
  )
}
