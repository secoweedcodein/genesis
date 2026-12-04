import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search, Plus, Cog, Pencil, Boxes, MapPin, Hash } from 'lucide-react'
import { listMachines, createMachine, updateMachine, listProfiles } from '@/lib/db'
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
import { MACHINE_STATUS } from '@/lib/constants'
import { machineSchema, type MachineValues } from '@/lib/validations'
import type { Machine } from '@/types'

const blank: MachineValues = {
  code: '',
  name: '',
  brand: '',
  model: '',
  serial: '',
  location: '',
  status: 'en_cargo',
  assigned_to: null,
}

export function MachinesPage() {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Machine | null>(null)

  const { data = [], isLoading } = useQuery({ queryKey: ['machines'], queryFn: listMachines })
  const profiles = useQuery({ queryKey: ['profiles'], queryFn: listProfiles })

  const filtered = useMemo(
    () =>
      data.filter((m) => {
        const matchSearch =
          !search ||
          [m.code, m.name, m.brand, m.model, m.serial, m.location]
            .filter(Boolean)
            .some((x) => x!.toLowerCase().includes(search.toLowerCase()))
        return matchSearch && (status === 'all' || m.status === status)
      }),
    [data, search, status],
  )

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<MachineValues>({ resolver: zodResolver(machineSchema) as any, defaultValues: blank })

  useEffect(() => {
    if (open) {
      reset(
        editing
          ? {
              code: editing.code,
              name: editing.name,
              brand: editing.brand ?? '',
              model: editing.model ?? '',
              serial: editing.serial ?? '',
              location: editing.location ?? '',
              status: editing.status,
              assigned_to: editing.assigned_to,
            }
          : blank,
      )
    }
  }, [open, editing, reset])

  const mutation = useMutation({
    mutationFn: (values: MachineValues) =>
      editing ? updateMachine(editing.id, { ...values, assigned_to: values.assigned_to || null }) : createMachine({ ...values, assigned_to: values.assigned_to || null }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machines'] })
      toast({ title: editing ? 'Máquina actualizada' : 'Máquina creada', variant: 'success' })
      setOpen(false)
      setEditing(null)
    },
    onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
  })

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Máquinas en Cargo"
        subtitle="Equipos y maquinaria bajo responsabilidad de la empresa."
        actions={
          can('manage_machines') && (
            <Button
              onClick={() => {
                setEditing(null)
                setOpen(true)
              }}
            >
              <Plus /> Nueva máquina
            </Button>
          )
        }
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por código, nombre, serie..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-48">
            <option value="all">Todos los estados</option>
            {Object.entries(MACHINE_STATUS).map(([key, meta]) => (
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
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Cog} title="No hay máquinas" description="Registra equipos y maquinaria en cargo." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((m) => (
            <Card key={m.id} className="transition-shadow hover:shadow-md">
              <CardContent className="p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-400">
                      <Boxes className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-mono text-xs text-muted-foreground">{m.code}</p>
                      <p className="font-medium">{m.name}</p>
                    </div>
                  </div>
                  <StatusBadge value={m.status} map={MACHINE_STATUS} />
                </div>

                <div className="mt-4 space-y-1.5 text-sm text-muted-foreground">
                  <p>{[m.brand, m.model].filter(Boolean).join(' ') || 'Sin marca/modelo'}</p>
                  <p className="flex items-center gap-1.5">
                    <Hash className="h-3.5 w-3.5" /> {m.serial || 'Sin serie'}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" /> {m.location || 'Sin ubicación'}
                  </p>
                </div>

                {can('manage_machines') && (
                  <div className="mt-4 border-t pt-3">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="w-full"
                      onClick={() => {
                        setEditing(m)
                        setOpen(true)
                      }}
                    >
                      <Pencil /> Editar
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar máquina' : 'Nueva máquina'}</DialogTitle>
            <DialogDescription>Identificación y ubicación del equipo.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Código *" error={errors.code?.message}>
                <Input placeholder="MQ-001" {...register('code')} />
              </Field>
              <Field label="Nombre *" error={errors.name?.message}>
                <Input placeholder="Grúa horquilla" {...register('name')} />
              </Field>
              <Field label="Marca">
                <Input placeholder="Toyota" {...register('brand')} />
              </Field>
              <Field label="Modelo">
                <Input placeholder="8FG25" {...register('model')} />
              </Field>
              <Field label="N° de serie">
                <Input placeholder="TY-00000" {...register('serial')} />
              </Field>
              <Field label="Ubicación">
                <Input placeholder="Bodega A" {...register('location')} />
              </Field>
              <Field label="Estado">
                <Select {...register('status')}>
                  {Object.entries(MACHINE_STATUS).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="space-y-1.5">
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
