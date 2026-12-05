import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Save, FileText, Users, CalendarClock, Car, Cog } from 'lucide-react'
import { listProfiles, listVehicles, listMachines } from '@/lib/db'
import {
  useWorkOrderQuery,
  useWorkOrderWorkersQuery,
  useSaveWorkOrderMutation,
} from '@/features/work-orders/hooks/useWorkOrders'
import type { WorkOrderPayload } from '@/features/work-orders/types/workOrders.types'
import { PageHeader } from '@/components/PageHeader'
import { SignaturePad } from '@/components/SignaturePad'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toast'
import { blankWorkOrderItems, WORK_TYPE_OPTIONS, PRIORITY } from '@/lib/constants'
import { workOrderSchema, type WorkOrderValues } from '@/lib/validations'
import { todayISO } from '@/lib/utils'
import type { WorkOrderItem } from '@/types'

function defaults(): WorkOrderValues {
  return {
    title: '',
    description: '',
    work_type: 'general',
    client: '',
    location: '',
    requested_by: '',
    priority: 'media',
    status: 'borrador',
    assigned_to: null,
    vehicle_id: null,
    machine_id: null,
    reception_date: todayISO(),
    delivery_date: todayISO(),
    scheduled_date: todayISO(),
    start_date: '',
    observations: '',
    reception: { received_by: '', guide_number: '', date: todayISO() },
    items: blankWorkOrderItems(),
  }
}

const INITIAL_STATUSES = ['borrador', 'pendiente_aprobacion', 'aprobada'] as const

export function WorkOrderFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const [signature, setSignature] = useState<string | null>(null)
  const [selectedWorkers, setSelectedWorkers] = useState<string[]>([])
  const [leadWorker, setLeadWorker] = useState<string>('')

  const orderQuery = useWorkOrderQuery(isEdit ? id : undefined)
  const profiles = useQuery({ queryKey: ['profiles'], queryFn: listProfiles })
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: listVehicles })
  const machines = useQuery({ queryKey: ['machines'], queryFn: listMachines })
  const workersQuery = useWorkOrderWorkersQuery(isEdit ? id : undefined)

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<WorkOrderValues>({
    resolver: zodResolver(workOrderSchema) as any,
    defaultValues: defaults(),
  })

  const { fields } = useFieldArray({ control, name: 'items' })

  useEffect(() => {
    if (orderQuery.data) {
      const o = orderQuery.data
      const items: WorkOrderItem[] = [...o.items]
      while (items.length < 15) items.push({ id: `item-${items.length + 1}`, description: '', cost_center: '', reference: '' })
      reset({
        title: o.title,
        description: o.description,
        work_type: o.work_type ?? 'general',
        client: o.client,
        location: o.location,
        requested_by: o.requested_by,
        priority: o.priority,
        status: o.status,
        assigned_to: o.assigned_to,
        vehicle_id: o.vehicle_id,
        machine_id: o.machine_id,
        reception_date: o.reception_date ?? todayISO(),
        delivery_date: o.delivery_date ?? todayISO(),
        scheduled_date: o.scheduled_date ?? '',
        start_date: o.start_date ?? '',
        observations: o.observations,
        reception: o.reception,
        items: items.slice(0, 15),
      })
      setSignature(o.signature_url)
    }
  }, [orderQuery.data, reset])

  useEffect(() => {
    if (workersQuery.data) {
      setSelectedWorkers(workersQuery.data.map((w) => w.user_id).filter(Boolean) as string[])
      const lead = workersQuery.data.find((w) => w.is_lead) ?? workersQuery.data[0]
      setLeadWorker(lead?.user_id ?? '')
    }
  }, [workersQuery.data])

  const mutation = useSaveWorkOrderMutation()

  function handleSave(values: WorkOrderValues) {
    const lead = leadWorker || selectedWorkers[0] || ''
    mutation.mutate(
      {
        id: isEdit && id ? id : undefined,
        values: values as WorkOrderPayload,
        workers: selectedWorkers.map((uid) => ({ user_id: uid, is_lead: uid === lead })),
        signature,
      },
      {
        onSuccess: (wo) => {
          toast({
            title: isEdit ? 'OT actualizada' : 'OT creada',
            description: wo.code,
            variant: 'success',
          })
          navigate(`/work-orders/${wo.id}`)
        },
        onError: (e: Error) =>
          toast({ title: 'No se pudo guardar', description: e.message, variant: 'error' }),
      },
    )
  }

  const assignees = useMemo(
    () => (profiles.data ?? []).filter((p) => p.role !== 'bodega' && p.active),
    [profiles.data],
  )

  function toggleWorker(userId: string) {
    setSelectedWorkers((prev) => {
      const next = prev.includes(userId) ? prev.filter((x) => x !== userId) : [...prev, userId]
      setLeadWorker((lead) => (next.includes(lead) ? lead : next[0] ?? ''))
      return next
    })
  }

  if (isEdit && orderQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-96" />
      </div>
    )
  }

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title={isEdit ? 'Editar Orden de Trabajo' : 'Nueva Orden de Trabajo'}
        subtitle={isEdit ? orderQuery.data?.code : 'Completa el formulario para registrar una nueva OT.'}
        actions={
          <Button variant="outline" asChild>
            <Link to={isEdit && id ? `/work-orders/${id}` : '/work-orders'}>
              <ArrowLeft /> Volver
            </Link>
          </Button>
        }
      />

      <form onSubmit={handleSubmit(handleSave)} className="space-y-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4" /> Información general
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Título de la OT *</Label>
              <Input placeholder="Ej: Montaje estructural nave 3" {...register('title')} />
              {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Descripción</Label>
              <Textarea placeholder="Detalle de los trabajos a realizar..." {...register('description')} />
            </div>
            <div className="space-y-1.5">
              <Label>Tipo de trabajo</Label>
              <Select {...register('work_type')}>
                {WORK_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Prioridad</Label>
              <Select {...register('priority')}>
                {Object.entries(PRIORITY).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </Select>
            </div>
            {!isEdit && (
              <div className="space-y-1.5">
                <Label>Estado inicial</Label>
                <Select {...register('status')}>
                  {INITIAL_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status === 'borrador' ? 'Borrador' : status === 'pendiente_aprobacion' ? 'Pendiente de aprobación' : 'Aprobada'}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Cliente *</Label>
              <Input placeholder="Nombre del cliente" {...register('client')} />
              {errors.client && <p className="text-xs text-destructive">{errors.client.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Ubicación</Label>
              <Input placeholder="Sector / planta" {...register('location')} />
            </div>
            <div className="space-y-1.5">
              <Label>Solicitado por *</Label>
              <Input placeholder="Nombre de quien solicita" {...register('requested_by')} />
              {errors.requested_by && <p className="text-xs text-destructive">{errors.requested_by.message}</p>}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="h-4 w-4" /> Fechas y recursos
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Fecha de recepción *</Label>
              <Input type="date" {...register('reception_date')} />
              {errors.reception_date && <p className="text-xs text-destructive">{errors.reception_date.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Fecha programada</Label>
              <Input type="date" {...register('scheduled_date')} />
            </div>
            <div className="space-y-1.5">
              <Label>Fecha de entrega *</Label>
              <Input type="date" {...register('delivery_date')} />
              {errors.delivery_date && <p className="text-xs text-destructive">{errors.delivery_date.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Fecha de inicio</Label>
              <Input type="date" {...register('start_date')} />
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5">
                <Car className="h-3.5 w-3.5" /> Vehículo relacionado
              </Label>
              <Select {...register('vehicle_id')}>
                <option value="">Sin vehículo</option>
                {(vehicles.data ?? []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plate} · {v.brand} {v.model}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5">
                <Cog className="h-3.5 w-3.5" /> Maquinaria relacionada
              </Label>
              <Select {...register('machine_id')}>
                <option value="">Sin maquinaria</option>
                {(machines.data ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} · {m.name}
                  </option>
                ))}
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4" /> Personal asignado
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {assignees.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hay usuarios activos disponibles.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {assignees.map((p) => {
                  const checked = selectedWorkers.includes(p.id)
                  return (
                    <label
                      key={p.id}
                      className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors hover:bg-accent"
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 accent-brand"
                        checked={checked}
                        onChange={() => toggleWorker(p.id)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{p.full_name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {p.cargo ?? p.role}
                        </span>
                      </span>
                      {checked && (
                        <input
                          type="radio"
                          name="lead_worker"
                          className="mt-1 h-4 w-4 accent-brand"
                          title="Responsable principal"
                          checked={leadWorker === p.id}
                          onChange={() => setLeadWorker(p.id)}
                        />
                      )}
                    </label>
                  )
                })}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Marca el círculo de un trabajador para designarlo como responsable principal.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Descripción de equipos ({fields.length} ítems)</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="w-10 px-3 py-2 text-left font-semibold">#</th>
                    <th className="min-w-[240px] px-3 py-2 text-left font-semibold">Descripción del equipo</th>
                    <th className="w-32 px-3 py-2 text-left font-semibold">C. Costo</th>
                    <th className="w-36 px-3 py-2 text-left font-semibold">Referencia</th>
                  </tr>
                </thead>
                <tbody className="table-zebra">
                  {fields.map((field, index) => (
                    <tr key={field.id} className="border-b last:border-0">
                      <td className="px-3 py-1.5 text-xs text-muted-foreground">{index + 1}</td>
                      <td className="px-3 py-1.5">
                        <Input
                          className="h-9 border-0 bg-transparent shadow-none focus-visible:bg-background"
                          placeholder="Descripción del equipo"
                          {...register(`items.${index}.description` as const)}
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <Input
                          className="h-9 border-0 bg-transparent shadow-none focus-visible:bg-background"
                          placeholder="CC-000"
                          {...register(`items.${index}.cost_center` as const)}
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <Input
                          className="h-9 border-0 bg-transparent shadow-none focus-visible:bg-background"
                          placeholder="REF-000"
                          {...register(`items.${index}.reference` as const)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Datos de recepción</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Recepcionado por</Label>
                <Input placeholder="Nombre" {...register('reception.received_by')} />
              </div>
              <div className="space-y-1.5">
                <Label>N° de guía</Label>
                <Input placeholder="G-0000-0000" {...register('reception.guide_number')} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Fecha</Label>
                <Input type="date" {...register('reception.date')} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Observaciones y firma</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Observaciones</Label>
                <Textarea placeholder="Notas adicionales..." {...register('observations')} />
              </div>
              <SignaturePad value={signature} onChange={setSignature} label="Firma del responsable" />
            </CardContent>
          </Card>
        </div>

        <div className="sticky bottom-0 z-10 flex items-center justify-end gap-2 rounded-xl border bg-card/90 p-3 shadow-lg backdrop-blur">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>
            Cancelar
          </Button>
          <Button type="submit" loading={isSubmitting || mutation.isPending}>
            <Save /> {isEdit ? 'Guardar cambios' : 'Crear OT'}
          </Button>
        </div>
      </form>
    </div>
  )
}
