import { useState, type ComponentType } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Download,
  Check,
  X,
  Car,
  Gauge,
  Calendar,
  PenLine,
  Clock,
  ClipboardCheck,
  User,
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import { getChecklist, reviewChecklist, listVehicles, listWorkOrders, listProfiles, listActivity } from '@/lib/db'
import { generateChecklistPdf } from '@/lib/pdf'
import { useAuth } from '@/hooks/useAuth'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { toast } from '@/components/ui/toast'
import { CHECKLIST_STATUS, CHECKLIST_TEMPLATES, CHECKLIST_TYPE_LABELS } from '@/lib/constants'
import { formatDate, cn } from '@/lib/utils'

const valueTone = (value: unknown) => {
  if (value === 'OK' || value === 'SI') return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
  if (value === 'M' || value === 'NO') return 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400'
  return 'bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-300'
}

export function ChecklistDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user, can } = useAuth()
  const [generating, setGenerating] = useState(false)

  const { data: checklist, isLoading } = useQuery({
    queryKey: ['checklist', id],
    queryFn: () => getChecklist(id!),
    enabled: !!id,
  })
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: listVehicles })
  const workOrders = useQuery({ queryKey: ['work-orders'], queryFn: listWorkOrders })
  const profiles = useQuery({ queryKey: ['profiles'], queryFn: listProfiles })
  const activity = useQuery({ queryKey: ['activity'], queryFn: () => listActivity(100) })

  const vehicle = vehicles.data?.find((v) => v.id === checklist?.vehicle_id) ?? null
  const linkedWO = workOrders.data?.find((w) => w.id === checklist?.work_order_id) ?? null
  const reviewer = profiles.data?.find((p) => p.id === checklist?.reviewed_by) ?? null

  const reviewMutation = useMutation({
    mutationFn: (status: 'aprobado' | 'rechazado') =>
      reviewChecklist(id!, status, { user_id: user?.id ?? null, user_name: user?.full_name ?? 'Sistema' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklist', id] })
      queryClient.invalidateQueries({ queryKey: ['checklists'] })
      queryClient.invalidateQueries({ queryKey: ['activity'] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      toast({ title: 'Checklist actualizado', variant: 'success' })
    },
    onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
  })

  async function handlePdf() {
    if (!checklist) return
    setGenerating(true)
    try {
      await generateChecklistPdf(checklist, vehicle)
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
        <Skeleton className="h-96" />
      </div>
    )
  }

  if (!checklist) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24">
        <ClipboardCheck className="h-10 w-10 text-muted-foreground" />
        <p className="font-medium">Checklist no encontrado</p>
        <Button variant="outline" onClick={() => navigate('/checklists')}>
          <ArrowLeft /> Volver
        </Button>
      </div>
    )
  }

  const template = CHECKLIST_TEMPLATES[checklist.type]
  const history = (activity.data ?? []).filter((a) => a.entity_id === checklist.id)
  const metaEntries = Object.entries(checklist.meta ?? {}).filter(
    ([key, value]) =>
      value &&
      !['realizado_por', 'cargo', 'area'].includes(key),
  )

  return (
    <div className="animate-fade-in space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Button variant="ghost" size="sm" asChild className="-ml-2 mb-1">
            <Link to="/checklists">
              <ArrowLeft /> Checklists
            </Link>
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{checklist.title}</h1>
            <StatusBadge value={checklist.status} map={CHECKLIST_STATUS} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {CHECKLIST_TYPE_LABELS[checklist.type]} · {formatDate(checklist.performed_at, true)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handlePdf} loading={generating}>
            <Download /> PDF
          </Button>
          {can('approve_checklist') && checklist.status !== 'aprobado' && (
            <Button onClick={() => reviewMutation.mutate('aprobado')} loading={reviewMutation.isPending}>
              <Check /> Aprobar
            </Button>
          )}
          {can('approve_checklist') && checklist.status !== 'rechazado' && (
            <Button variant="outline" onClick={() => reviewMutation.mutate('rechazado')}>
              <X className="text-destructive" /> Rechazar
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {vehicle && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Car className="h-4 w-4" /> Datos del vehículo
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-3">
                <Info label="Patente" value={vehicle.plate} mono />
                <Info label="Marca / Modelo" value={`${vehicle.brand} ${vehicle.model}`} />
                <Info label="Año" value={vehicle.year ? String(vehicle.year) : '—'} />
                <Info icon={Gauge} label="Kilometraje" value={`${vehicle.kms.toLocaleString('es-CL')} km`} />
                <Info icon={Calendar} label="Último checklist" value={formatDate(vehicle.last_checklist_at)} />
                <Info label="Responsable" value={vehicle.assigned_to_name || 'Sin asignar'} />
              </CardContent>
            </Card>
          )}

          {template.sections.map((section) => {
            const answers = checklist.data[section.id] ?? []
            const isDateSection = section.withDate
            return (
              <Card key={section.id}>
                <CardHeader>
                  <CardTitle className="text-base">{section.title}</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="divide-y">
                    {section.items.map((item) => {
                      const answer = answers.find((a) => a.itemId === item.id)
                      return (
                        <div key={item.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                          <span className="text-sm text-foreground/90">{item.label}</span>
                          <div className="flex items-center gap-2">
                            {isDateSection && answer?.note && (
                              <span className="text-xs text-muted-foreground">Fecha: {formatDate(answer.note as string)}</span>
                            )}
                            <span className={cn('rounded-md px-2 py-0.5 text-xs font-semibold', valueTone(answer?.value))}>
                              {answer?.value ?? '—'}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>
            )
          })}

          {linkedWO && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Orden de trabajo asociada</CardTitle>
              </CardHeader>
              <CardContent>
                <Link to={`/work-orders/${linkedWO.id}`} className="text-sm font-medium text-primary hover:underline">
                  {linkedWO.code} — {linkedWO.title}
                </Link>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Observaciones</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm text-foreground/90">
                {checklist.observations || 'Sin observaciones.'}
              </p>
            </CardContent>
          </Card>

          {checklist.signature_url && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <PenLine className="h-4 w-4" /> Firma
                </CardTitle>
              </CardHeader>
              <CardContent>
                <img
                  src={checklist.signature_url}
                  alt="Firma"
                  className="h-32 rounded-lg border bg-white object-contain p-2"
                />
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Detalle</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <Info label="Realizado por" value={checklist.performed_by} />
              <Info label="Cargo" value={checklist.performed_cargo || '—'} />
              <Info label="Área" value={checklist.area || '—'} />
              <Info label="Fecha" value={formatDate(checklist.performed_at, true)} />
              {checklist.result && (
                <div>
                  <p className="text-xs text-muted-foreground">Resultado</p>
                  <span
                    className={cn(
                      'mt-1 inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium',
                      checklist.result === 'si' ? valueTone('SI') : valueTone('NO'),
                    )}
                  >
                    {checklist.result === 'si' ? 'Sí' : 'No'}
                  </span>
                </div>
              )}
              {metaEntries.length > 0 && (
                <>
                  <Separator />
                  {metaEntries.map(([key, value]) => (
                    <Info key={key} label={labelForKey(key)} value={value} />
                  ))}
                </>
              )}
            </CardContent>
          </Card>

          {reviewer && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <User className="h-4 w-4" /> Revisión
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <Info label="Revisado por" value={reviewer.full_name} />
                <Info label="Fecha revisión" value={formatDate(checklist.reviewed_at, true)} />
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
              {history.map((h) => (
                <div key={h.id} className="flex gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand dark:bg-primary" />
                  <div>
                    <p className="text-sm">{h.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {h.user_name} · {formatDistanceToNow(new Date(h.created_at), { addSuffix: true, locale: es })}
                    </p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

function labelForKey(key: string) {
  const map: Record<string, string> = {
    trabajador: 'Trabajador evaluado',
    responsable_bodega: 'Responsable de bodega',
    fecha_ultima_revision: 'Última revisión técnica',
  }
  return map[key] ?? key.replace(/_/g, ' ')
}

function Info({
  icon: Icon,
  label,
  value,
  mono,
}: {
  icon?: ComponentType<{ className?: string }>
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="flex items-start gap-2">
      {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={cn('truncate text-sm font-medium', mono && 'font-mono')}>{value}</p>
      </div>
    </div>
  )
}
