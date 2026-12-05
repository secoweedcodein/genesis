import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { History } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/StatusBadge'
import {
  useWorkOrderStatusHistoryQuery,
  useWorkOrderActivityQuery,
} from '@/features/work-orders/hooks/useWorkOrders'
import { WORK_ORDER_STATUS } from '@/lib/constants'
import type { WorkOrder } from '@/types'

export function WorkOrderHistoryCard({ order }: { order: WorkOrder }) {
  const history = useWorkOrderStatusHistoryQuery(order.id)
  const activity = useWorkOrderActivityQuery(order.id, 50)

  const dateLabel = (value: string) => format(new Date(value), "dd MMM yyyy '·' HH:mm", { locale: es })

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="h-4 w-4" /> Historial
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Cambios de estado
          </p>
          {history.isLoading ? (
            <Skeleton className="h-16" />
          ) : (history.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin cambios de estado registrados.</p>
          ) : (
            <div className="space-y-3">
              {(history.data ?? []).map((h) => (
                <div key={h.id} className="flex gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {h.from_status && <StatusBadge value={h.from_status} map={WORK_ORDER_STATUS} />}
                      <span className="text-xs text-muted-foreground">→</span>
                      <StatusBadge value={h.to_status} map={WORK_ORDER_STATUS} />
                    </div>
                    {h.observation && <p className="mt-1 text-sm">{h.observation}</p>}
                    <p className="text-xs text-muted-foreground">
                      {h.changed_by_name} · {dateLabel(h.created_at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t pt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Actividad
          </p>
          {activity.isLoading ? (
            <Skeleton className="h-16" />
          ) : (activity.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin actividad registrada.</p>
          ) : (
            <div className="space-y-2">
              {(activity.data ?? []).map((a) => (
                <div key={a.id} className="flex items-start gap-2 text-sm">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground/50" />
                  <div>
                    <p>{a.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.user_name} · {dateLabel(a.created_at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
