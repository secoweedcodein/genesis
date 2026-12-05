import { useState } from 'react'
import { Package, Plus, Trash2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toast'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  useWorkOrderMaterialsQuery,
  useAddWorkOrderMaterialMutation,
  useDeleteWorkOrderMaterialMutation,
} from '@/features/work-orders/hooks/useWorkOrders'
import { MATERIAL_UNITS } from '@/lib/constants'
import type { WorkOrder, WorkOrderMaterial } from '@/types'

interface Props {
  order: WorkOrder
  canManage: boolean
}

export function WorkOrderMaterialsCard({ order, canManage }: Props) {
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [unit, setUnit] = useState(MATERIAL_UNITS[0])
  const [observations, setObservations] = useState('')
  const [toDelete, setToDelete] = useState<WorkOrderMaterial | null>(null)

  const materials = useWorkOrderMaterialsQuery(order.id)
  const addMutation = useAddWorkOrderMaterialMutation(order.id)
  const deleteMutation = useDeleteWorkOrderMaterialMutation(order.id)

  function registerMaterial() {
    addMutation.mutate(
      {
        name: name.trim(),
        description: description.trim(),
        quantity: Number(quantity),
        unit,
        observations: observations.trim(),
      },
      {
        onSuccess: () => {
          toast({ title: 'Material registrado', variant: 'success' })
          setName('')
          setDescription('')
          setQuantity('1')
          setObservations('')
          setShowForm(false)
        },
        onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
      },
    )
  }

  function removeMaterial(material: WorkOrderMaterial) {
    deleteMutation.mutate(material.id, {
      onSuccess: () => {
        toast({ title: 'Material eliminado', variant: 'success' })
        setToDelete(null)
      },
      onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
    })
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Package className="h-4 w-4" /> Materiales
        </CardTitle>
        {canManage && !showForm && (
          <Button variant="outline" size="sm" onClick={() => setShowForm(true)}>
            <Plus /> Agregar
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {showForm && (
          <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Nombre del material *</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Pernos 3/8" />
              </div>
              <div className="space-y-1.5">
                <Label>Cantidad *</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Unidad</Label>
                <Select value={unit} onChange={(e) => setUnit(e.target.value)}>
                  {MATERIAL_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Descripción</Label>
                <Input value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Observaciones</Label>
                <Textarea
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                  className="min-h-[60px]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowForm(false)}>
                Cancelar
              </Button>
              <Button
                size="sm"
                loading={addMutation.isPending}
                disabled={!name.trim() || !(Number(quantity) > 0)}
                onClick={registerMaterial}
              >
                <Plus /> Registrar
              </Button>
            </div>
          </div>
        )}

        {materials.isLoading ? (
          <Skeleton className="h-16" />
        ) : (materials.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin materiales registrados.</p>
        ) : (
          <div className="divide-y">
            {(materials.data ?? []).map((m) => (
              <div key={m.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {m.name}{' '}
                    <span className="font-normal text-muted-foreground">
                      — {m.quantity} {m.unit}
                    </span>
                  </p>
                  {m.description && <p className="text-xs text-muted-foreground">{m.description}</p>}
                  {m.observations && <p className="text-xs text-muted-foreground">{m.observations}</p>}
                  <p className="text-xs text-muted-foreground">{m.registered_by_name}</p>
                </div>
                {canManage && (
                  <Button variant="ghost" size="icon-sm" onClick={() => setToDelete(m)}>
                    <Trash2 className="text-destructive" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar material</DialogTitle>
            <DialogDescription>¿Eliminar {toDelete?.name} de esta orden de trabajo?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              loading={deleteMutation.isPending}
              onClick={() => toDelete && removeMaterial(toDelete)}
            >
              <Trash2 /> Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
