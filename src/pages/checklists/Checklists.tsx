import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Search,
  Plus,
  ClipboardCheck,
  Eye,
  Check,
  X,
  MoreHorizontal,
  Download,
  Car,
} from 'lucide-react'
import { listChecklists, reviewChecklist, listVehicles } from '@/lib/db'
import { generateChecklistPdf } from '@/lib/pdf'
import { useAuth } from '@/hooks/useAuth'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Card } from '@/components/ui/card'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Skeleton } from '@/components/ui/skeleton'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { toast } from '@/components/ui/toast'
import { CHECKLIST_STATUS, CHECKLIST_TYPE_LABELS } from '@/lib/constants'
import { formatDate } from '@/lib/utils'
import type { Checklist, ChecklistType } from '@/types'

export function ChecklistsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user, can } = useAuth()
  const [search, setSearch] = useState('')
  const [type, setType] = useState('all')
  const [status, setStatus] = useState('all')

  const { data = [], isLoading } = useQuery({ queryKey: ['checklists'], queryFn: listChecklists })
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: listVehicles })

  const vehicleMap = useMemo(
    () => new Map((vehicles.data ?? []).map((v) => [v.id, v])),
    [vehicles.data],
  )

  const filtered = useMemo(
    () =>
      data.filter((c) => {
        const vehicle = c.vehicle_id ? vehicleMap.get(c.vehicle_id) : null
        const matchSearch =
          !search ||
          [c.title, c.performed_by, vehicle?.plate, CHECKLIST_TYPE_LABELS[c.type]]
            .filter(Boolean)
            .some((x) => x!.toLowerCase().includes(search.toLowerCase()))
        return (
          matchSearch &&
          (type === 'all' || c.type === type) &&
          (status === 'all' || c.status === status)
        )
      }),
    [data, search, type, status, vehicleMap],
  )

  const reviewMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Checklist['status'] }) =>
      reviewChecklist(id, status, { user_id: user?.id ?? null, user_name: user?.full_name ?? 'Sistema' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['checklists'] })
      queryClient.invalidateQueries({ queryKey: ['activity'] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      toast({ title: 'Checklist actualizado', variant: 'success' })
    },
    onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
  })

  async function downloadPdf(c: Checklist) {
    try {
      await generateChecklistPdf(c, c.vehicle_id ? vehicleMap.get(c.vehicle_id) : null)
    } catch (e) {
      toast({ title: 'No se pudo generar el PDF', description: (e as Error).message, variant: 'error' })
    }
  }

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Checklists"
        subtitle="Inspecciones de vehículos, bodega, conductores y seguridad."
        actions={
          can('create_checklist') && (
            <Button asChild>
              <Link to="/checklists/new">
                <Plus /> Nuevo checklist
              </Link>
            </Button>
          )
        }
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por título, patente, responsable..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex flex-1 gap-3 sm:flex-none">
            <Select value={type} onChange={(e) => setType(e.target.value)} className="sm:w-52">
              <option value="all">Todos los tipos</option>
              {Object.entries(CHECKLIST_TYPE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-40">
              <option value="all">Todos los estados</option>
              {Object.entries(CHECKLIST_STATUS).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      {isLoading ? (
        <Card className="space-y-2 p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No hay checklists"
          description="Crea un checklist para registrar una inspección."
          action={
            can('create_checklist') ? (
              <Button asChild size="sm">
                <Link to="/checklists/new">
                  <Plus /> Crear checklist
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <Table className="table-zebra">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Checklist</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Vehículo</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Realizado por</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((c) => {
                const vehicle = c.vehicle_id ? vehicleMap.get(c.vehicle_id) : null
                return (
                  <TableRow key={c.id} className="cursor-pointer" onClick={() => navigate(`/checklists/${c.id}`)}>
                    <TableCell>
                      <p className="max-w-[240px] truncate font-medium">{c.title}</p>
                      {c.result && (
                        <span className={c.result === 'si' ? 'text-xs text-emerald-600' : 'text-xs text-red-600'}>
                          Resultado: {c.result === 'si' ? 'Aprobado' : 'Rechazado'}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {CHECKLIST_TYPE_LABELS[c.type as ChecklistType]}
                    </TableCell>
                    <TableCell>
                      {vehicle ? (
                        <span className="inline-flex items-center gap-1.5 font-mono text-xs">
                          <Car className="h-3.5 w-3.5 text-muted-foreground" /> {vehicle.plate}
                        </span>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge value={c.status} map={CHECKLIST_STATUS} />
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{c.performed_by}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{formatDate(c.performed_at)}</TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" onClick={(e) => e.stopPropagation()}>
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => navigate(`/checklists/${c.id}`)}>
                              <Eye /> Ver detalle
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => downloadPdf(c)}>
                              <Download /> Descargar PDF
                            </DropdownMenuItem>
                            {can('approve_checklist') && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => reviewMutation.mutate({ id: c.id, status: 'aprobado' })}>
                                  <Check /> Aprobar
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onClick={() => reviewMutation.mutate({ id: c.id, status: 'rechazado' })}
                                >
                                  <X /> Rechazar
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  )
}
