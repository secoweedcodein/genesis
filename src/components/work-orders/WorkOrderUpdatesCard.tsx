import { useState } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import { Activity, Send } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toast'
import {
  useWorkOrderProgressQuery,
  useAddWorkOrderProgressMutation,
} from '@/features/work-orders/hooks/useWorkOrders'
import { isWorkingStatus, nextProgressSuggestion } from '@/lib/work-orders'
import type { WorkOrder } from '@/types'

interface Props {
  order: WorkOrder
  canExecute: boolean
}

export function WorkOrderUpdatesCard({ order, canExecute }: Props) {
  const [description, setDescription] = useState('')
  const [observation, setObservation] = useState('')
  const [progress, setProgress] = useState(String(nextProgressSuggestion(order.status, order.progress)))

  const updates = useWorkOrderProgressQuery(order.id)
  const mutation = useAddWorkOrderProgressMutation(order.id)

  function registerProgress() {
    mutation.mutate(
      { description: description.trim(), observation: observation.trim(), progress: Number(progress) },
      {
        onSuccess: () => {
          toast({ title: 'Avance registrado', variant: 'success' })
          setDescription('')
          setObservation('')
          setProgress(String(nextProgressSuggestion(order.status, Number(progress))))
        },
        onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
      },
    )
  }

  const canAdd = canExecute && isWorkingStatus(order.status)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="h-4 w-4" /> Avances
          {order.progress > 0 && (
            <span className="ml-auto text-sm font-normal text-muted-foreground">{order.progress}%</span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {canAdd && (
          <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
            <div className="space-y-1.5">
              <Label>Descripción del avance *</Label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="¿Qué se avanzó?"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Observación</Label>
              <Textarea
                value={observation}
                onChange={(e) => setObservation(e.target.value)}
                placeholder="Opcional"
                className="min-h-[60px]"
              />
            </div>
            <div className="flex items-end gap-3">
              <div className="w-32 space-y-1.5">
                <Label>Progreso (%)</Label>
                <Input
                  type="number"
                  min={1}
                  max={99}
                  value={progress}
                  onChange={(e) => setProgress(e.target.value)}
                />
              </div>
              <Button
                onClick={registerProgress}
                loading={mutation.isPending}
                disabled={!description.trim()}
              >
                <Send /> Registrar
              </Button>
            </div>
          </div>
        )}

        {updates.isLoading ? (
          <Skeleton className="h-16" />
        ) : (updates.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Aún no hay avances registrados.</p>
        ) : (
          <div className="space-y-3">
            {(updates.data ?? []).map((u) => (
              <div key={u.id} className="rounded-lg border p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium">{u.description}</p>
                  <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                    {u.progress}%
                  </span>
                </div>
                {u.observation && <p className="mt-1 text-sm text-muted-foreground">{u.observation}</p>}
                <p className="mt-1 text-xs text-muted-foreground">
                  {u.user_name} · {formatDistanceToNow(new Date(u.created_at), { addSuffix: true, locale: es })}
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
