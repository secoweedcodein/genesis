import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search, Plus, Car, Pencil, ClipboardCheck, Gauge, Calendar } from 'lucide-react'
import { listVehicles, createVehicle, updateVehicle, listProfiles } from '@/lib/db'
import { useAuth } from '@/hooks/useAuth'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { VEHICLE_STATUS } from '@/lib/constants'
import { vehicleSchema, type VehicleValues } from '@/lib/validations'
import { formatDate } from '@/lib/utils'
import type { Vehicle } from '@/types'

export function VehiclesPage() {
  const { can } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Vehicle | null>(null)

  const { data = [], isLoading } = useQuery({ queryKey: ['vehicles'], queryFn: listVehicles })
  const profiles = useQuery({ queryKey: ['profiles'], queryFn: listProfiles })

  const filtered = useMemo(
    () =>
      data.filter((v) => {
        const matchSearch =
          !search ||
          [v.plate, v.brand, v.model, v.assigned_to_name].filter(Boolean).some((x) =>
            x!.toLowerCase().includes(search.toLowerCase()),
          )
        return matchSearch && (status === 'all' || v.status === status)
      }),
    [data, search, status],
  )

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<VehicleValues>({
    resolver: zodResolver(vehicleSchema) as any,
    defaultValues: { plate: '', brand: '', model: '', year: new Date().getFullYear(), kms: 0, status: 'operativo', assigned_to: null },
  })

  useEffect(() => {
    if (open) {
      reset(
        editing
          ? {
              plate: editing.plate,
              brand: editing.brand,
              model: editing.model,
              year: editing.year ?? new Date().getFullYear(),
              kms: editing.kms,
              status: editing.status,
              assigned_to: editing.assigned_to,
            }
          : { plate: '', brand: '', model: '', year: new Date().getFullYear(), kms: 0, status: 'operativo', assigned_to: null },
      )
    }
  }, [open, editing, reset])

  const mutation = useMutation({
    mutationFn: (values: VehicleValues) =>
      editing
        ? updateVehicle(editing.id, {
            ...values,
            year: values.year ?? null,
            assigned_to: values.assigned_to || null,
          })
        : createVehicle({ ...values, year: values.year ?? null, assigned_to: values.assigned_to || null }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vehicles'] })
      toast({ title: editing ? 'Vehículo actualizado' : 'Vehículo creado', variant: 'success' })
      setOpen(false)
      setEditing(null)
    },
    onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
  })

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Vehículos"
        subtitle="Flota vehicular y estado de inspección."
        actions={
          can('manage_vehicles') && (
            <Button
              onClick={() => {
                setEditing(null)
                setOpen(true)
              }}
            >
              <Plus /> Nuevo vehículo
            </Button>
          )
        }
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por patente, marca, modelo..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-48">
            <option value="all">Todos los estados</option>
            {Object.entries(VEHICLE_STATUS).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-48" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Car} title="No hay vehículos" description="Agrega un vehículo para comenzar." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((v) => (
            <Card key={v.id} className="overflow-hidden transition-shadow hover:shadow-md">
              <CardContent className="p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand/10 text-brand dark:bg-primary/15 dark:text-primary">
                      <Car className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-mono text-base font-bold">{v.plate}</p>
                      <p className="text-sm text-muted-foreground">
                        {v.brand} {v.model} {v.year ? `· ${v.year}` : ''}
                      </p>
                    </div>
                  </div>
                  <StatusBadge value={v.status} map={VEHICLE_STATUS} />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Gauge className="h-3.5 w-3.5" />
                    {v.kms.toLocaleString('es-CL')} km
                  </div>
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatDate(v.last_checklist_at)}
                  </div>
                </div>
                <p className="mt-2 truncate text-xs text-muted-foreground">
                  Responsable: {v.assigned_to_name || 'Sin asignar'}
                </p>

                <div className="mt-4 flex gap-2 border-t pt-4">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => navigate(`/checklists/new?type=vehiculo&vehicle=${v.id}`)}
                  >
                    <ClipboardCheck /> Checklist
                  </Button>
                  {can('manage_vehicles') && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditing(v)
                        setOpen(true)
                      }}
                    >
                      <Pencil /> Editar
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar vehículo' : 'Nuevo vehículo'}</DialogTitle>
            <DialogDescription>Datos generales y estado del vehículo.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Patente *" error={errors.plate?.message}>
                <Input placeholder="ABCD-12" {...register('plate')} />
              </Field>
              <Field label="Marca *" error={errors.brand?.message}>
                <Input placeholder="Toyota" {...register('brand')} />
              </Field>
              <Field label="Modelo *" error={errors.model?.message}>
                <Input placeholder="Hilux" {...register('model')} />
              </Field>
              <Field label="Año" error={errors.year?.message}>
                <Input type="number" {...register('year')} />
              </Field>
              <Field label="Kilometraje" error={errors.kms?.message}>
                <Input type="number" {...register('kms')} />
              </Field>
              <Field label="Estado">
                <Select {...register('status')}>
                  {Object.entries(VEHICLE_STATUS).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Responsable</Label>
                <Select {...register('assigned_to')}>
                  <option value="">Sin asignar</option>
                  {(profiles.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" loading={isSubmitting || mutation.isPending}>
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <p className="text-center text-xs text-muted-foreground">
        ¿Necesitas registrar una inspección?{' '}
        <Link to="/checklists/new" className="text-primary hover:underline">
          Crear checklist
        </Link>
      </p>
    </div>
  )
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
