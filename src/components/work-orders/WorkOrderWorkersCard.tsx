import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Pencil, UserPlus, Users } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { listProfiles } from '@/lib/db'
import {
  useWorkOrderWorkersQuery,
  useSetWorkOrderAssignmentsMutation,
} from '@/features/work-orders/hooks/useWorkOrders'
import type { WorkOrder } from '@/types'

interface Props {
  order: WorkOrder
  canAssign: boolean
}

export function WorkOrderWorkersCard({ order, canAssign }: Props) {
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [lead, setLead] = useState<string>('')

  const profiles = useQuery({ queryKey: ['profiles'], queryFn: listProfiles })
  const workers = useWorkOrderWorkersQuery(order.id)

  useEffect(() => {
    if (!editing) {
      const ids = (workers.data ?? []).map((w) => w.user_id).filter(Boolean) as string[]
      setSelected(ids)
      setLead((workers.data ?? []).find((w) => w.is_lead)?.user_id ?? ids[0] ?? '')
    }
  }, [workers.data, editing])

  const candidates = (profiles.data ?? []).filter((p) => p.active && p.role !== 'bodega')

  const syncMutation = useSetWorkOrderAssignmentsMutation(order.id)

  function saveAssignments() {
    const ids = selected
    const leadId = lead && ids.includes(lead) ? lead : ids[0]
    syncMutation.mutate(
      ids.map((id) => {
        const profile = candidates.find((p) => p.id === id)
        return { user_id: id, user_name: profile?.full_name ?? '', is_lead: id === leadId }
      }),
      {
        onSuccess: () => {
          toast({ title: 'Asignación actualizada', variant: 'success' })
          setEditing(false)
        },
        onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
      },
    )
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      if (!next.includes(lead)) setLead(next[0] ?? '')
      return next
    })
  }

  const active = (workers.data ?? []).filter((w) => w.user_id)

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Users className="h-4 w-4" /> Personal asignado
        </CardTitle>
        {canAssign && !editing && (
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
            <Pencil /> Editar
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {workers.isLoading ? (
          <Skeleton className="h-16" />
        ) : !editing ? (
          active.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin personal asignado.</p>
          ) : (
            <div className="space-y-2">
              {active.map((w) => (
                <div key={w.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                  <span className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                      {w.user_name.slice(0, 1).toUpperCase()}
                    </span>
                    {w.user_name}
                  </span>
                  {w.is_lead && (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                      Responsable
                    </span>
                  )}
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-3">
            <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border p-2">
              {candidates.length === 0 && (
                <p className="p-2 text-sm text-muted-foreground">No hay usuarios activos disponibles.</p>
              )}
              {candidates.map((p) => {
                const checked = selected.includes(p.id)
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggle(p.id)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent',
                      checked && 'bg-accent',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-4 w-4 items-center justify-center rounded border',
                        checked ? 'border-primary bg-primary text-primary-foreground' : 'border-input',
                      )}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                    <span className="flex-1 truncate">{p.full_name}</span>
                    <span className="text-xs text-muted-foreground">{p.role}</span>
                  </button>
                )
              })}
            </div>

            {selected.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Responsable principal</p>
                <Select value={lead} onChange={(e) => setLead(e.target.value)}>
                  {selected.map((id) => (
                    <option key={id} value={id}>
                      {candidates.find((p) => p.id === id)?.full_name ?? id}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing(false)}>
                Cancelar
              </Button>
              <Button
                size="sm"
                loading={syncMutation.isPending}
                disabled={selected.length === 0}
                onClick={saveAssignments}
              >
                <UserPlus /> Guardar asignación
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
