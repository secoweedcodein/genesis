import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Save, FileText } from 'lucide-react'
import { getWorkOrder, createWorkOrder, updateWorkOrder, listProfiles, uploadSignature } from '@/lib/db'
import { useAuth } from '@/hooks/useAuth'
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
import { blankWorkOrderItems, WORK_ORDER_STATUS, PRIORITY } from '@/lib/constants'
import { workOrderSchema, type WorkOrderValues } from '@/lib/validations'
import { todayISO } from '@/lib/utils'
import type { WorkOrderItem } from '@/types'

function defaults(): WorkOrderValues {
  return {
    title: '',
    description: '',
    client: '',
    location: '',
    requested_by: '',
    priority: 'media',
    status: 'pendiente',
    assigned_to: null,
    reception_date: todayISO(),
    delivery_date: todayISO(),
    observations: '',
    reception: { received_by: '', guide_number: '', date: todayISO() },
    items: blankWorkOrderItems(),
  }
}

export function WorkOrderFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const [signature, setSignature] = useState<string | null>(null)

  const orderQuery = useQuery({
    queryKey: ['work-order', id],
    queryFn: () => getWorkOrder(id!),
    enabled: isEdit,
  })
  const profiles = useQuery({ queryKey: ['profiles'], queryFn: listProfiles })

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
        client: o.client,
        location: o.location,
        requested_by: o.requested_by,
        priority: o.priority,
        status: o.status,
        assigned_to: o.assigned_to,
        reception_date: o.reception_date,
        delivery_date: o.delivery_date,
        observations: o.observations,
        reception: o.reception,
        items: items.slice(0, 15),
      })
      setSignature(o.signature_url)
    }
  }, [orderQuery.data, reset])

  const mutation = useMutation({
    mutationFn: async (values: WorkOrderValues) => {
      let signatureUrl = signature
      if (signature && signature.startsWith('data:')) {
        signatureUrl = await uploadSignature(signature)
      }
      const ctx = { user_id: user?.id ?? null, user_name: user?.full_name ?? 'Sistema' }
      const payload = { ...values, assigned_to: values.assigned_to ?? null, signature_url: signatureUrl }
      if (isEdit && id) return updateWorkOrder(id, payload, ctx)
      return createWorkOrder(payload, ctx)
    },
    onSuccess: (wo) => {
      queryClient.invalidateQueries({ queryKey: ['work-orders'] })
      queryClient.invalidateQueries({ queryKey: ['work-order', id] })
      queryClient.invalidateQueries({ queryKey: ['activity'] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      toast({ title: isEdit ? 'OT actualizada' : 'OT creada', description: wo.code, variant: 'success' })
      navigate(`/work-orders/${wo.id}`)
    },
    onError: (e: Error) => toast({ title: 'No se pudo guardar', description: e.message, variant: 'error' }),
  })

  const assignees = useMemo(
    () => (profiles.data ?? []).filter((p) => p.role !== 'bodega'),
    [profiles.data],
  )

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

      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-5">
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
            <div className="space-y-1.5">
              <Label>Responsable asignado</Label>
              <Select {...register('assigned_to')}>
                <option value="">Sin asignar</option>
                {assignees.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Estado</Label>
              <Select {...register('status')}>
                {Object.entries(WORK_ORDER_STATUS).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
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
            <div className="space-y-1.5">
              <Label>Fecha de recepción *</Label>
              <Input type="date" {...register('reception_date')} />
              {errors.reception_date && <p className="text-xs text-destructive">{errors.reception_date.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Fecha de entrega *</Label>
              <Input type="date" {...register('delivery_date')} />
              {errors.delivery_date && <p className="text-xs text-destructive">{errors.delivery_date.message}</p>}
            </div>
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
