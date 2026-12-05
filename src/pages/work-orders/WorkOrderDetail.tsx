import { useState, type ComponentType } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import {
  useWorkOrderQuery,
  useDeleteWorkOrderMutation,
  useTransitionWorkOrderMutation,
} from '@/features/work-orders/hooks/useWorkOrders'
import { getWorkOrderPrintData } from '@/features/work-orders/services/workOrders.service'
import {
  ArrowLeft,
  Pencil,
  Download,
  Calendar,
  MapPin,
  User,
  Building2,
  Clock,
  Trash2,
  FileText,
  PenLine,
  RefreshCw,
  Truck,
  Wrench,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import { generateWorkOrderPdf } from '@/lib/pdf'
import { StatusBadge } from '@/components/StatusBadge'
import { StatusTransitionDialog } from '@/components/work-orders/StatusTransitionDialog'
import { WorkOrderWorkersCard } from '@/components/work-orders/WorkOrderWorkersCard'
import { WorkOrderUpdatesCard } from '@/components/work-orders/WorkOrderUpdatesCard'
import { WorkOrderMaterialsCard } from '@/components/work-orders/WorkOrderMaterialsCard'
import { WorkOrderFilesCard } from '@/components/work-orders/WorkOrderFilesCard'
import { WorkOrderHistoryCard } from '@/components/work-orders/WorkOrderHistoryCard'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { WORK_ORDER_STATUS, PRIORITY, WORK_TYPE_OPTIONS } from '@/lib/constants'
import { formatDate } from '@/lib/utils'
import { filterAllowedTransitions, isWorkingStatus } from '@/lib/work-orders'

export function WorkOrderDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, can } = useAuth()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [showTransition, setShowTransition] = useState(false)
  const [generating, setGenerating] = useState(false)

  const { data: order, isLoading } = useWorkOrderQuery(id)
  const transitionMutation = useTransitionWorkOrderMutation()
  const deleteMutation = useDeleteWorkOrderMutation()

  async function handlePdf() {
    if (!order) return
    setGenerating(true)
    try {
      const printData = await getWorkOrderPrintData(order.id)
      await generateWorkOrderPdf(order, undefined, printData)
    } catch (e) {
      toast({ title: 'No se pudo generar el PDF', description: (e as Error).message, variant: 'error' })
    } finally {
      setGenerating(false)
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-96 lg:col-span-2" />
          <Skeleton className="h-96" />
        </div>
      </div>
    )
  }

  if (!order) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24">
        <FileText className="h-10 w-10 text-muted-foreground" />
        <p className="font-medium">Orden de trabajo no encontrada</p>
        <Button variant="outline" onClick={() => navigate('/work-orders')}>
          <ArrowLeft /> Volver a la lista
        </Button>
      </div>
    )
  }

  const items = order.items.filter((i) => i.description || i.cost_center || i.reference)
  const allowedTransitions =
    order.status === 'cerrada' && user?.role !== 'admin'
      ? []
      : filterAllowedTransitions(order.status, {
          canApprove: can('approve_work_order'),
          canExecute: can('execute_work_order') || can('close_work_order'),
        })
  const canTransition = allowedTransitions.length > 0
  const workTypeLabel = WORK_TYPE_OPTIONS.find((t) => t.value === order.work_type)?.label

  return (
    <div className="animate-fade-in space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Button variant="ghost" size="sm" asChild className="-ml-2 mb-1">
            <Link to="/work-orders">
              <ArrowLeft /> Órdenes de trabajo
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl font-bold tracking-tight">{order.code}</h1>
            <StatusBadge value={order.status} map={WORK_ORDER_STATUS} />
            <StatusBadge value={order.priority} map={PRIORITY} />
          </div>
          <p className="mt-1 text-lg font-medium">{order.title}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {workTypeLabel ? `${workTypeLabel} · ` : ''}
            Creada {formatDistanceToNow(new Date(order.created_at), { addSuffix: true, locale: es })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canTransition && (
            <Button onClick={() => setShowTransition(true)}>
              <RefreshCw /> Cambiar estado
            </Button>
          )}
          <Button variant="outline" onClick={handlePdf} loading={generating}>
            <Download /> PDF
          </Button>
          {can('edit_work_order') && (
            <Button variant="outline" asChild>
              <Link to={`/work-orders/${order.id}/edit`}>
                <Pencil /> Editar
              </Link>
            </Button>
          )}
          {can('delete_work_order') && (
            <Button variant="outline" size="icon" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="text-destructive" />
            </Button>
          )}
        </div>
      </div>

      {isWorkingStatus(order.status) && (
        <Card className="p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">Progreso de ejecución</span>
            <span className="font-semibold text-primary">{order.progress}%</span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${order.progress}%` }}
            />
          </div>
        </Card>
      )}

      {order.status === 'cancelada' && (
        <Card className="border-destructive/40 bg-destructive/5 p-4">
          <div className="flex items-start gap-3">
            <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <div>
              <p className="text-sm font-semibold text-destructive">Orden cancelada</p>
              <p className="text-sm text-muted-foreground">
                {order.cancellation_reason || 'Sin motivo registrado.'}
              </p>
            </div>
          </div>
        </Card>
      )}

      {order.status === 'cerrada' && (
        <Card className="border-teal-500/40 bg-teal-500/5 p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" />
            <div className="space-y-1">
              <p className="text-sm font-semibold">Orden cerrada</p>
              {order.close_notes && <p className="text-sm text-muted-foreground">{order.close_notes}</p>}
              {order.close_result && (
                <p className="text-sm text-muted-foreground">Resultado: {order.close_result}</p>
              )}
              {order.closed_at && (
                <p className="text-xs text-muted-foreground">Cerrada el {formatDate(order.closed_at)}</p>
              )}
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Información general</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {order.description && <p className="text-sm text-foreground/90">{order.description}</p>}
              <div className="grid gap-4 sm:grid-cols-2">
                <Info icon={Building2} label="Cliente" value={order.client} />
                <Info icon={MapPin} label="Ubicación" value={order.location || '—'} />
                <Info icon={User} label="Solicitado por" value={order.requested_by} />
                <Info icon={User} label="Responsable" value={order.assigned_to_name || 'Sin asignar'} />
                <Info icon={Calendar} label="Fecha recepción" value={formatDate(order.reception_date)} />
                <Info icon={Calendar} label="Fecha entrega" value={formatDate(order.delivery_date)} />
                <Info icon={Calendar} label="Fecha programada" value={formatDate(order.scheduled_date)} />
                <Info icon={Calendar} label="Inicio" value={formatDate(order.start_date)} />
                {order.vehicle_label && <Info icon={Truck} label="Vehículo" value={order.vehicle_label} />}
                {order.machine_label && <Info icon={Wrench} label="Maquinaria" value={order.machine_label} />}
              </div>
              {order.started_at && (
                <p className="text-xs text-muted-foreground">
                  Iniciada {formatDistanceToNow(new Date(order.started_at), { addSuffix: true, locale: es })}
                  {order.finished_at
                    ? ` · Finalizada ${formatDistanceToNow(new Date(order.finished_at), { addSuffix: true, locale: es })}`
                    : ''}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Descripción de equipos</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {items.length === 0 ? (
                <p className="px-5 pb-5 text-sm text-muted-foreground">Sin ítems registrados.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-y bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="w-10 px-4 py-2 text-left font-semibold">#</th>
                        <th className="px-4 py-2 text-left font-semibold">Descripción</th>
                        <th className="px-4 py-2 text-left font-semibold">C. Costo</th>
                        <th className="px-4 py-2 text-left font-semibold">Referencia</th>
                      </tr>
                    </thead>
                    <tbody className="table-zebra">
                      {items.map((item, idx) => (
                        <tr key={item.id} className="border-b last:border-0">
                          <td className="px-4 py-2.5 text-xs text-muted-foreground">{idx + 1}</td>
                          <td className="px-4 py-2.5">{item.description || '—'}</td>
                          <td className="px-4 py-2.5 text-muted-foreground">{item.cost_center || '—'}</td>
                          <td className="px-4 py-2.5 text-muted-foreground">{item.reference || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-5 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Datos de recepción</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <Info icon={User} label="Recepcionado por" value={order.reception?.received_by || '—'} />
                <Info icon={FileText} label="N° de guía" value={order.reception?.guide_number || '—'} />
                <Info icon={Calendar} label="Fecha" value={formatDate(order.reception?.date)} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Observaciones</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm text-foreground/90">
                  {order.observations || 'Sin observaciones.'}
                </p>
              </CardContent>
            </Card>
          </div>

          {order.signature_url && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <PenLine className="h-4 w-4" /> Firma
                </CardTitle>
              </CardHeader>
              <CardContent>
                <img
                  src={order.signature_url}
                  alt="Firma"
                  className="h-32 rounded-lg border bg-white object-contain p-2"
                />
              </CardContent>
            </Card>
          )}

          <WorkOrderFilesCard order={order} canUpload={can('upload_work_order_files')} />
          <WorkOrderHistoryCard order={order} />
        </div>

        <div className="space-y-5">
          <WorkOrderWorkersCard order={order} canAssign={can('assign_work_order')} />
          <WorkOrderUpdatesCard order={order} canExecute={can('execute_work_order')} />
          <WorkOrderMaterialsCard order={order} canManage={can('manage_work_order_materials')} />

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4" /> Fechas clave
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <DateRow label="Aprobada" value={order.approved_at} />
              <DateRow label="Iniciada" value={order.started_at} />
              <DateRow label="Finalizada" value={order.finished_at} />
              <DateRow label="Cerrada" value={order.closed_at} />
              <DateRow label="Reabierta" value={order.reopened_at} />
              <DateRow label="Cancelada" value={order.cancelled_at} />
              {order.reopen_reason && (
                <>
                  <Separator className="my-2" />
                  <p className="text-xs text-muted-foreground">Motivo reapertura</p>
                  <p>{order.reopen_reason}</p>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {showTransition && (
        <StatusTransitionDialog
          order={order}
          open={showTransition}
          onOpenChange={setShowTransition}
          isAdmin={user?.role === 'admin'}
          pending={transitionMutation.isPending}
          allowedTransitions={allowedTransitions}
          onConfirm={(to, opts) =>
            transitionMutation.mutate(
              { id: order.id, input: { to_status: to, ...opts } },
              {
                onSuccess: () => {
                  setShowTransition(false)
                  toast({ title: 'Estado actualizado', variant: 'success' })
                },
                onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
              },
            )
          }
        />
      )}

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar orden de trabajo</DialogTitle>
            <DialogDescription>
              Se eliminará permanentemente la OT {order.code}. Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              loading={deleteMutation.isPending}
              onClick={() =>
                deleteMutation.mutate(order.id, {
                  onSuccess: () => {
                    toast({ title: 'OT eliminada', variant: 'success' })
                    navigate('/work-orders')
                  },
                  onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
                })
              }
            >
              <Trash2 /> Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Info({
  icon: Icon,
  label,
  value,
}: {
  icon: ComponentType<{ className?: string }>
  label: string
  value: string
}) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium">{value}</p>
      </div>
    </div>
  )
}

function DateRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value ? formatDate(value) : '—'}</span>
    </div>
  )
}
