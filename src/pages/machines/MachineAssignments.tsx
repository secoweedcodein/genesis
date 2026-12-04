import { useMemo, useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, FileText, Plus, Save } from 'lucide-react'
import { createMachineAssignment, listMachineAssignments, listMachines, uploadSignature } from '@/lib/db'
import { generateMachineAssignmentPdf } from '@/lib/pdf'
import { useAuth } from '@/hooks/useAuth'
import { PageHeader } from '@/components/PageHeader'
import { SignaturePad } from '@/components/SignaturePad'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/EmptyState'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { toast } from '@/components/ui/toast'
import { blankWorkOrderItems } from '@/lib/constants'
import { formatDate, todayISO } from '@/lib/utils'
import { machineAssignmentSchema, type MachineAssignmentValues } from '@/lib/validations'
import type { MachineAssignment } from '@/types'

function defaults(): MachineAssignmentValues {
  return {
    machine_id: null,
    requested_by: '',
    delivery_date: todayISO(),
    items: blankWorkOrderItems(),
    observations: '',
    reception: { received_by: '', guide_number: '', date: todayISO() },
  }
}

export function MachineAssignmentsPage() {
  const { user, can } = useAuth()
  const queryClient = useQueryClient()
  const [signature, setSignature] = useState<string | null>(null)
  const assignments = useQuery({ queryKey: ['machine-assignments'], queryFn: listMachineAssignments })
  const machines = useQuery({ queryKey: ['machines'], queryFn: listMachines })
  const machineMap = useMemo(() => new Map((machines.data ?? []).map((m) => [m.id, m.name])), [machines.data])
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<MachineAssignmentValues>({
    resolver: zodResolver(machineAssignmentSchema),
    defaultValues: defaults(),
  })
  const { fields } = useFieldArray({ control, name: 'items' })

  const mutation = useMutation({
    mutationFn: async (values: MachineAssignmentValues) => {
      const signatureUrl = signature?.startsWith('data:') ? await uploadSignature(signature) : signature
      return createMachineAssignment(
        {
          ...values,
          machine_id: values.machine_id || null,
          observations: values.observations || '',
          signature_url: signatureUrl,
        },
        { user_id: user?.id ?? null, user_name: user?.full_name ?? 'Sistema' },
      )
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['machine-assignments'] })
      queryClient.invalidateQueries({ queryKey: ['activity'] })
      reset(defaults())
      setSignature(null)
      toast({ title: 'Entrega de equipos guardada', variant: 'success' })
    },
    onError: (error: Error) =>
      toast({ title: 'No se pudo guardar', description: error.message, variant: 'error' }),
  })

  async function downloadPdf(assignment: MachineAssignment) {
    try {
      await generateMachineAssignmentPdf(assignment, machineMap.get(assignment.machine_id ?? '') ?? '')
    } catch (error) {
      toast({ title: 'No se pudo generar el PDF', description: (error as Error).message, variant: 'error' })
    }
  }

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Entrega de Máquinas y Equipos"
        subtitle="Registra entregas, recepción y firma de los equipos asignados."
        actions={
          can('manage_machines') ? (
            <Button variant="outline" onClick={() => document.getElementById('machine-assignment-form')?.scrollIntoView({ behavior: 'smooth' })}>
              <Plus /> Nuevo formulario
            </Button>
          ) : undefined
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileText className="h-4 w-4" /> Formularios registrados
          </CardTitle>
        </CardHeader>
        <CardContent>
          {assignments.isLoading ? (
            <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
          ) : assignments.isError ? (
            <p role="alert" className="text-sm text-destructive">
              No se pudieron cargar los formularios: {(assignments.error as Error).message}
            </p>
          ) : !assignments.data?.length ? (
            <EmptyState icon={FileText} title="Sin entregas registradas" description="Crea el primer formulario de entrega de equipos." />
          ) : (
            <div className="overflow-x-auto">
              <Table className="table-zebra">
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha entrega</TableHead>
                    <TableHead>Equipo</TableHead>
                    <TableHead>Solicitado por</TableHead>
                    <TableHead>Recepcionado por</TableHead>
                    <TableHead className="text-right">PDF</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assignments.data.map((assignment) => (
                    <TableRow key={assignment.id}>
                      <TableCell>{formatDate(assignment.delivery_date)}</TableCell>
                      <TableCell>{machineMap.get(assignment.machine_id ?? '') ?? 'Sin equipo asociado'}</TableCell>
                      <TableCell>{assignment.requested_by}</TableCell>
                      <TableCell>{assignment.reception.received_by || 'Pendiente'}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" onClick={() => downloadPdf(assignment)} aria-label="Descargar PDF">
                          <Download /> PDF
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {can('manage_machines') && (
        <Card id="machine-assignment-form">
          <CardHeader>
            <CardTitle className="text-base">Formulario de entrega y recepción</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit((values) => mutation.mutate(values))} className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Solicitado por *</Label>
                  <Input {...register('requested_by')} placeholder="Nombre de quien solicita" />
                  {errors.requested_by && <p className="text-xs text-destructive">{errors.requested_by.message}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label>Fecha entrega *</Label>
                  <Input type="date" {...register('delivery_date')} />
                  {errors.delivery_date && <p className="text-xs text-destructive">{errors.delivery_date.message}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label>Equipo asociado</Label>
                  <Select {...register('machine_id')}>
                    <option value="">Sin equipo asociado</option>
                    {(machines.data ?? []).map((machine) => (
                      <option key={machine.id} value={machine.id}>{machine.code} — {machine.name}</option>
                    ))}
                  </Select>
                </div>
              </div>

              <div>
                <h3 className="mb-3 text-sm font-semibold">Detalle de equipos (15 ítems)</h3>
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">#</TableHead>
                        <TableHead>Descripción de equipo</TableHead>
                        <TableHead>C. Costo</TableHead>
                        <TableHead>Referencia</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {fields.map((field, index) => (
                        <TableRow key={field.id}>
                          <TableCell>{index + 1}</TableCell>
                          <TableCell><Input {...register(`items.${index}.description`)} aria-label={`Descripción ${index + 1}`} /></TableCell>
                          <TableCell><Input {...register(`items.${index}.cost_center`)} aria-label={`Centro de costo ${index + 1}`} /></TableCell>
                          <TableCell><Input {...register(`items.${index}.reference`)} aria-label={`Referencia ${index + 1}`} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <div className="space-y-2">
                  <Label>Observaciones</Label>
                  <Textarea {...register('observations')} className="min-h-28" placeholder="Observaciones de la entrega..." />
                </div>
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold">Datos de recepción</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Recepcionado por</Label>
                      <Input {...register('reception.received_by')} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>N° de Guía</Label>
                      <Input {...register('reception.guide_number')} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Fecha recepción</Label>
                      <Input type="date" {...register('reception.date')} />
                    </div>
                  </div>
                </div>
              </div>

              <SignaturePad value={signature} onChange={setSignature} label="Firma de recepción" />
              <div className="flex justify-end">
                <Button type="submit" loading={isSubmitting || mutation.isPending}>
                  <Save /> Guardar formulario
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
