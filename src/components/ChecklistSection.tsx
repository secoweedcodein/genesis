import type { ChecklistTemplateSection, ChecklistOption } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { getAnswer, setAnswer, type AnswersState } from '@/lib/checklist-utils'

const toneStyles: Record<string, string> = {
  ok: 'data-[selected=true]:bg-emerald-500 data-[selected=true]:text-white data-[selected=true]:border-emerald-500',
  bad: 'data-[selected=true]:bg-red-500 data-[selected=true]:text-white data-[selected=true]:border-red-500',
  neutral: 'data-[selected=true]:bg-slate-500 data-[selected=true]:text-white data-[selected=true]:border-slate-500',
}

interface ChecklistSectionProps {
  section: ChecklistTemplateSection
  options: ChecklistOption[]
  state: AnswersState
  onChange: (state: AnswersState) => void
  index?: number
}

export function ChecklistSection({ section, options, state, onChange, index }: ChecklistSectionProps) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-soft">
      <header className="flex items-center gap-3 border-b bg-muted/40 px-5 py-3.5">
        {index !== undefined && (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
            {index + 1}
          </span>
        )}
        <h3 className="text-sm font-semibold">{section.title}</h3>
      </header>
      <div className="divide-y">
        {section.items.map((item) => {
          const answer = getAnswer(state, section.id, item.id)
          return (
            <div
              key={item.id}
              className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="text-sm text-foreground/90">{item.label}</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {options.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    data-selected={answer?.value === opt.value}
                    onClick={() =>
                      onChange(
                        setAnswer(state, section.id, item.id, {
                          value: answer?.value === opt.value ? null : opt.value,
                        }),
                      )
                    }
                    className={cn(
                      'min-w-[44px] rounded-md border px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent',
                      toneStyles[opt.tone],
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
                {section.withDate && (
                  <input
                    type="date"
                    value={(answer?.note as string) || ''}
                    onChange={(e) => onChange(setAnswer(state, section.id, item.id, { note: e.target.value }))}
                    className="h-7 rounded-md border border-input bg-background px-2 text-xs"
                    title="Fecha"
                  />
                )}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
