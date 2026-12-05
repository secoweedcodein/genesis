import { useEffect, useMemo, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { WORK_ORDER_STATUS } from '@/lib/constants'
import { getValidTransitions } from '@/lib/work-orders'
import type { TransitionOptions } from '@/lib/db'
import type { WorkOrder, WorkOrderStatus } from '@/types'

interface Props {
  order: WorkOrder
  open: boolean
  onOpenChange: (open: boolean) => void
  isAdmin: boolean
  pending?: boolean
  allowedTransitions?: WorkOrderStatus[]
  initialTarget?: WorkOrderStatus | null
  onConfirm: (to: WorkOrderStatus, opts: TransitionOptions) => void
}

export function StatusTransitionDialog({
  order,
  open,
  onOpenChange,
  isAdmin,
  pending,
  allowedTransitions,
  initialTarget,
  onConfirm,
}: Props) {
  const transitionsKey = (allowedTransitions ?? getValidTransitions(order.status)).join(',')
  const transitions = useMemo(
    () => (transitionsKey ? (transitionsKey.split(',') as WorkOrderStatus[]) : []),
    [transitionsKey],
  )
  const [target, setTarget] = useState<WorkOrderStatus | ''>(transitions[0] ?? '')
  const [observation, setObservation] = useState('')
  const [closeNotes, setCloseNotes] = useState(order.close_notes ?? '')
  const [closeResult, setCloseResult] = useState(order.close_result ?? '')
  const [cancelReason, setCancelReason] = useState('')
  const [reopenReason, setReopenReason] = useState('')
  const [progress, setProgress] = useState<string>(String(Math.max(1, order.progress || 1)))

  useEffect(() => {
    if (open) {
      setTarget(initialTarget && transitions.includes(initialTarget) ? initialTarget : transitions[0] ?? '')
      setObservation('')
      setCloseNotes(order.close_notes ?? '')
      setCloseResult(order.close_result ?? '')
      setCancelReason('')
      setReopenReason('')
      setProgress(String(Math.max(1, order.progress || 1)))
    }
  }, [open, initialTarget, transitions, order.close_notes, order.close_result, order.progress])

  if (transitions.length === 0) return null

  function submit() {
    if (!target) return
    const opts: TransitionOptions = { observation }
    if (target === 'cancelada') opts.cancellation_reason = cancelReason
    if (target === 'cerrada') {
      opts.close_notes = closeNotes
      opts.close_result = closeResult
    }
    if (order.status === 'cerrada' && target === 'finalizada') opts.reopen_reason = reopenReason
    if (target === 'en_ejecucion') opts.progress = Number(progress) || undefined
    onConfirm(target, opts)
  }

  const disabled = !target || pending

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cambiar estado de {order.code}</DialogTitle>
          <DialogDescription>
            Estado actual: <strong>{WORK_ORDER_STATUS[order.status]?.label ?? order.status}</strong>. Solo se
            permiten transiciones válidas del ciclo de vida.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Nuevo estado</Label>
            <Select value={target} onChange={(e) => setTarget(e.target.value as WorkOrderStatus)}>
              {transitions.map((status) => (
                <option key={status} value={status}>
                  {WORK_ORDER_STATUS[status]?.label ?? status}
                </option>
              ))}
            </Select>
          </div>

          {target === 'en_ejecucion' && (
            <div className="space-y-1.5">
              <Label>Progreso inicial (%)</Label>
              <Input
                type="number"
                min={1}
                max={99}
                value={progress}
                onChange={(e) => setProgress(e.target.value)}
              />
            </div>
          )}

          {target === 'cerrada' && (
            <>
              <div className="space-y-1.5">
                <Label>Descripción del trabajo realizado *</Label>
                <Textarea
                  value={closeNotes}
                  onChange={(e) => setCloseNotes(e.target.value)}
                  placeholder="Detalle de lo ejecutado y resultado final"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Resultado</Label>
                <Textarea
                  value={closeResult}
                  onChange={(e) => setCloseResult(e.target.value)}
                  placeholder="Resultado o conformidad del trabajo"
                />
              </div>
            </>
          )}

          {target === 'cancelada' && (
            <div className="space-y-1.5">
              <Label>Motivo de cancelación *</Label>
              <Textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
            </div>
          )}

          {order.status === 'cerrada' && target === 'finalizada' && (
            <div className="space-y-1.5">
              <Label>Motivo de reapertura *</Label>
              <Textarea value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} />
              {!isAdmin && (
                <p className="text-xs text-destructive">Solo un administrador puede reabrir una orden cerrada.</p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Observación del cambio</Label>
            <Textarea
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              placeholder="Opcional: contexto del cambio de estado"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={disabled} loading={pending}>
            <ArrowRight /> Confirmar cambio
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
