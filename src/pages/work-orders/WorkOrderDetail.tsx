import { useState, type ComponentType, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import { getWorkOrder, updateWorkOrder, deleteWorkOrder, listProfiles, listActivity } from '@/lib/db'
import { generateWorkOrderPdf } from '@/lib/pdf'
import { useAuth } from '@/hooks/useAuth'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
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
import { WORK_ORDER_STATUS, PRIORITY } from '@/lib/constants'
import { formatDate } from '@/lib/utils'
import type { WorkOrder } from '@/types'

export function WorkOrderDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user, can } = useAuth()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [generating, setGenerating] = useState(false)

  const { data: order, isLoading } = useQuery({
    queryKey: ['work-order', id],
    queryFn: () => getWorkOrder(id!),
    enabled: !!id,
  })
  const profiles = useQuery({ queryKey: ['profiles'], queryFn: listProfiles })
  const activity = useQuery({ queryKey: ['activity'], queryFn: () => listActivity(100) })

  const ctx = { user_id: user?.id ?? null, user_name: user?.full_name ?? 'Sistema' }

  const updateMutation = useMutation({
    mutationFn: (payload: Partial<WorkOrder>) => updateWorkOrder(id!, payload, ctx),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['work-order', id] })
      queryClient.invalidateQueries({ queryKey: ['work-orders'] })
      queryClient.invalidateQueries({ queryKey: ['activity'] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      toast({ title: 'OT actualizada', variant: 'success' })
    },
    onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteWorkOrder(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['work-orders'] })
      toast({ title: 'OT eliminada', variant: 'success' })
      navigate('/work-orders')
    },
  })

  async function handlePdf() {
    if (!order) return
    setGenerating(true)
    try {
      await generateWorkOrderPdf(order)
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
  const history = (activity.data ?? []).filter((a) => a.entity_id === order.id)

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
            Creada {formatDistanceToNow(new Date(order.created_at), { addSuffix: true, locale: es })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={handlePdf} loading={generating}>
            <Download /> PDF
          </Button>
          {can('edit_work_order') && (
            <Button asChild>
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
              </div>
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
        </div>

        <div className="space-y-5">
          {can('edit_work_order') && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Gestión</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Estado</Label>
                  <Select
                    value={order.status}
                    onChange={(e) => updateMutation.mutate({ status: e.target.value as WorkOrder['status'] })}
                    disabled={updateMutation.isPending}
                  >
                    {Object.entries(WORK_ORDER_STATUS).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Responsable</Label>
                  <Select
                    value={order.assigned_to ?? ''}
                    onChange={(e) => updateMutation.mutate({ assigned_to: e.target.value || null })}
                    disabled={updateMutation.isPending}
                  >
                    <option value="">Sin asignar</option>
                    {(profiles.data ?? [])
                      .filter((p) => p.role !== 'bodega')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.full_name}
                        </option>
                      ))}
                  </Select>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4" /> Historial
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {history.length === 0 && <p className="text-sm text-muted-foreground">Sin movimientos registrados.</p>}
              {history.map((h, i) => (
                <div key={h.id}>
                  <div className="flex gap-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand dark:bg-primary" />
                    <div>
                      <p className="text-sm">{h.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {h.user_name} · {formatDistanceToNow(new Date(h.created_at), { addSuffix: true, locale: es })}
                      </p>
                    </div>
                  </div>
                  {i < history.length - 1 && <Separator className="my-2" />}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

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
            <Button variant="destructive" loading={deleteMutation.isPending} onClick={() => deleteMutation.mutate()}>
              <Trash2 /> Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Label({ children }: { children: ReactNode }) {
  return <p className="text-xs font-medium text-muted-foreground">{children}</p>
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
