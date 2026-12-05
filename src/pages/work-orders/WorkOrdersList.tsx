import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table'
import {
  Search,
  Plus,
  ArrowUpDown,
  MoreHorizontal,
  Eye,
  Pencil,
  Trash2,
  RefreshCw,
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  Filter,
} from 'lucide-react'
import {
  listProfiles,
  listVehicles,
  listMachines,
} from '@/lib/db'
import {
  useWorkOrdersQuery,
  useSearchWorkOrdersQuery,
  useDeleteWorkOrderMutation,
  useTransitionWorkOrderMutation,
} from '@/features/work-orders/hooks/useWorkOrders'
import type {
  WorkOrderFilters,
  WorkOrderSortField,
} from '@/features/work-orders/types/workOrders.types'
import { useAuth } from '@/hooks/useAuth'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { EmptyState } from '@/components/EmptyState'
import { StatusTransitionDialog } from '@/components/work-orders/StatusTransitionDialog'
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
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { WORK_ORDER_STATUS, PRIORITY, MATERIAL_UNITS } from '@/lib/constants'
import { WORK_TYPE_OPTIONS } from '@/lib/constants'
import { formatDate } from '@/lib/utils'
import { computeWorkOrderIndicators, filterAllowedTransitions } from '@/lib/work-orders'
import type { Priority, WorkOrder, WorkOrderStatus } from '@/types'

const PAGE_SIZE = 10

export function WorkOrdersListPage() {
  const { can, user } = useAuth()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [priority, setPriority] = useState('all')
  const [responsible, setResponsible] = useState('all')
  const [worker, setWorker] = useState('all')
  const [vehicle, setVehicle] = useState('all')
  const [machine, setMachine] = useState('all')
  const [workType, setWorkType] = useState('all')
  const [createdFrom, setCreatedFrom] = useState('')
  const [createdTo, setCreatedTo] = useState('')
  const [scheduledFrom, setScheduledFrom] = useState('')
  const [scheduledTo, setScheduledTo] = useState('')
  const [finishedFrom, setFinishedFrom] = useState('')
  const [finishedTo, setFinishedTo] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [page, setPage] = useState(1)
  const [sorting, setSorting] = useState<SortingState>([{ id: 'created_at', desc: true }])
  const [toDelete, setToDelete] = useState<WorkOrder | null>(null)
  const [transitionTarget, setTransitionTarget] = useState<{
    order: WorkOrder
    initial?: WorkOrderStatus
  } | null>(null)

  const filters = useMemo<WorkOrderFilters>(
    () => ({
      search: search.trim() || undefined,
      status: status === 'all' ? undefined : (status as WorkOrderStatus),
      priority: priority === 'all' ? undefined : (priority as Priority),
      assigned_to: responsible === 'all' ? undefined : responsible,
      worker_id: worker === 'all' ? undefined : worker,
      vehicle_id: vehicle === 'all' ? undefined : vehicle,
      machine_id: machine === 'all' ? undefined : machine,
      work_type: workType === 'all' ? undefined : workType,
      created_from: createdFrom || undefined,
      created_to: createdTo || undefined,
      scheduled_from: scheduledFrom || undefined,
      scheduled_to: scheduledTo || undefined,
      finished_from: finishedFrom || undefined,
      finished_to: finishedTo || undefined,
    }),
    [
      search,
      status,
      priority,
      responsible,
      worker,
      vehicle,
      machine,
      workType,
      createdFrom,
      createdTo,
      scheduledFrom,
      scheduledTo,
      finishedFrom,
      finishedTo,
    ],
  )

  const sort = useMemo(
    () => ({
      field: ((sorting[0]?.id === 'assigned_to_name' ? 'assigned_to' : sorting[0]?.id) ?? 'created_at') as WorkOrderSortField,
      direction: sorting[0]?.desc ? ('desc' as const) : ('asc' as const),
    }),
    [sorting],
  )

  const workOrders = useSearchWorkOrdersQuery({ filters, sort, page, pageSize: PAGE_SIZE })
  const allOrders = useWorkOrdersQuery()
  const profiles = useQuery({ queryKey: ['profiles'], queryFn: listProfiles })
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: listVehicles })
  const machines = useQuery({ queryKey: ['machines'], queryFn: listMachines })

  const data = useMemo(() => workOrders.data?.data ?? [], [workOrders.data])
  const total = workOrders.data?.count ?? 0

  useEffect(() => {
    setPage(1)
  }, [
    search,
    status,
    priority,
    responsible,
    worker,
    vehicle,
    machine,
    workType,
    createdFrom,
    createdTo,
    scheduledFrom,
    scheduledTo,
    finishedFrom,
    finishedTo,
  ])

  const indicators = useMemo(() => computeWorkOrderIndicators(allOrders.data ?? []), [allOrders.data])
  const pageCount = workOrders.data?.pageCount ?? 1
  const currentPage = workOrders.data?.page ?? 1

  const statusMutation = useTransitionWorkOrderMutation()
  const deleteMutation = useDeleteWorkOrderMutation()

  const columns = useMemo<ColumnDef<WorkOrder>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Código',
        cell: ({ row }) => <span className="font-mono text-xs font-medium">{row.original.code}</span>,
      },
      {
        accessorKey: 'title',
        header: 'Orden de trabajo',
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="max-w-[260px] truncate font-medium">{row.original.title}</p>
            <p className="max-w-[260px] truncate text-xs text-muted-foreground">
              {row.original.client}
              {row.original.work_type ? ` · ${WORK_TYPE_OPTIONS.find((t) => t.value === row.original.work_type)?.label ?? row.original.work_type}` : ''}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Estado',
        cell: ({ row }) => (
          <div className="space-y-1">
            <StatusBadge value={row.original.status} map={WORK_ORDER_STATUS} />
            {['en_ejecucion', 'en_espera'].includes(row.original.status) && (
              <p className="text-[11px] text-muted-foreground">{row.original.progress}%</p>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'priority',
        header: 'Prioridad',
        cell: ({ row }) => <StatusBadge value={row.original.priority} map={PRIORITY} />,
      },
      {
        accessorKey: 'assigned_to_name',
        header: 'Responsable',
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">{row.original.assigned_to_name || 'Sin asignar'}</span>
        ),
      },
      {
        accessorKey: 'scheduled_date',
        header: 'Programada',
        cell: ({ row }) => <span className="text-sm">{formatDate(row.original.scheduled_date)}</span>,
      },
      {
        accessorKey: 'delivery_date',
        header: 'Entrega',
        cell: ({ row }) => <span className="text-sm">{formatDate(row.original.delivery_date)}</span>,
      },
      {
        id: 'created_at',
        accessorKey: 'created_at',
        header: 'Creada',
        cell: ({ row }) => <span className="text-sm text-muted-foreground">{formatDate(row.original.created_at)}</span>,
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => {
          const wo = row.original
          const transitions =
            wo.status === 'cerrada' && user?.role !== 'admin'
              ? []
              : filterAllowedTransitions(wo.status, {
                  canApprove: can('approve_work_order'),
                  canExecute: can('execute_work_order') || can('close_work_order'),
                })
          return (
            <div className="flex justify-end">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" onClick={(e) => e.stopPropagation()}>
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => navigate(`/work-orders/${wo.id}`)}>
                    <Eye /> Ver detalle
                  </DropdownMenuItem>
                  {can('edit_work_order') && (
                    <DropdownMenuItem onClick={() => navigate(`/work-orders/${wo.id}/edit`)}>
                      <Pencil /> Editar
                    </DropdownMenuItem>
                  )}
                  {transitions.length > 0 && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel>Cambiar estado</DropdownMenuLabel>
                      {transitions.map((key) => (
                        <DropdownMenuItem key={key} onClick={() => setTransitionTarget({ order: wo, initial: key })}>
                          <RefreshCw /> {WORK_ORDER_STATUS[key]?.label ?? key}
                        </DropdownMenuItem>
                      ))}
                    </>
                  )}
                  {can('delete_work_order') && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => setToDelete(wo)}
                      >
                        <Trash2 /> Eliminar
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )
        },
      },
    ],
    [can, navigate, user?.role],
  )

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })

  const statusOptions = Object.entries(WORK_ORDER_STATUS)
  const priorityOptions = Object.entries(PRIORITY)

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Órdenes de Trabajo"
        subtitle={`${allOrders.data?.length ?? 0} órdenes registradas. ${total} coinciden con los filtros.`}
        actions={
          can('create_work_order') && (
            <Button asChild>
              <Link to="/work-orders/new">
                <Plus /> Nueva OT
              </Link>
            </Button>
          )
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Indicator label="Pendientes" value={indicators.pending} tone="text-amber-600" />
        <Indicator label="En ejecución" value={indicators.inProgress} tone="text-blue-600" />
        <Indicator label="En espera" value={indicators.paused} tone="text-violet-600" />
        <Indicator label="Finalizadas" value={indicators.finished + indicators.closed} tone="text-emerald-600" />
        <Indicator label="Vencidas" value={indicators.overdue} tone="text-red-600" />
      </div>

      <Card className="p-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar por código, título, cliente..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-48">
              <option value="all">Todos los estados</option>
              {statusOptions.map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </Select>
            <Select value={priority} onChange={(e) => setPriority(e.target.value)} className="sm:w-36">
              <option value="all">Prioridad</option>
              {priorityOptions.map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </Select>
            <Button variant="outline" onClick={() => setShowFilters((v) => !v)}>
              <Filter /> Más filtros
            </Button>
          </div>

          {showFilters && (
            <div className="grid gap-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-3">
              <FilterField label="Responsable">
                <Select value={responsible} onChange={(e) => setResponsible(e.target.value)}>
                  <option value="all">Todos</option>
                  {(profiles.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                </Select>
              </FilterField>
              <FilterField label="Trabajador asignado">
                <Select value={worker} onChange={(e) => setWorker(e.target.value)}>
                  <option value="all">Todos</option>
                  {(profiles.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                </Select>
              </FilterField>
              <FilterField label="Vehículo">
                <Select value={vehicle} onChange={(e) => setVehicle(e.target.value)}>
                  <option value="all">Todos</option>
                  {(vehicles.data ?? []).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plate} · {v.brand} {v.model}
                    </option>
                  ))}
                </Select>
              </FilterField>
              <FilterField label="Maquinaria">
                <Select value={machine} onChange={(e) => setMachine(e.target.value)}>
                  <option value="all">Todas</option>
                  {(machines.data ?? []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} · {m.name}
                    </option>
                  ))}
                </Select>
              </FilterField>
              <FilterField label="Tipo de trabajo">
                <Select value={workType} onChange={(e) => setWorkType(e.target.value)}>
                  <option value="all">Todos</option>
                  {WORK_TYPE_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              </FilterField>
              <FilterField label="Unidad de medida (referencia)">
                <Select disabled>
                  <option>{MATERIAL_UNITS.length} unidades disponibles</option>
                </Select>
              </FilterField>
              <FilterField label="Creación desde">
                <Input type="date" value={createdFrom} onChange={(e) => setCreatedFrom(e.target.value)} />
              </FilterField>
              <FilterField label="Creación hasta">
                <Input type="date" value={createdTo} onChange={(e) => setCreatedTo(e.target.value)} />
              </FilterField>
              <FilterField label="Programada desde">
                <Input type="date" value={scheduledFrom} onChange={(e) => setScheduledFrom(e.target.value)} />
              </FilterField>
              <FilterField label="Programada hasta">
                <Input type="date" value={scheduledTo} onChange={(e) => setScheduledTo(e.target.value)} />
              </FilterField>
              <FilterField label="Finalización desde">
                <Input type="date" value={finishedFrom} onChange={(e) => setFinishedFrom(e.target.value)} />
              </FilterField>
              <FilterField label="Finalización hasta">
                <Input type="date" value={finishedTo} onChange={(e) => setFinishedTo(e.target.value)} />
              </FilterField>
            </div>
          )}
        </div>
      </Card>

      {workOrders.isLoading ? (
        <Card className="space-y-2 p-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </Card>
      ) : data.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No se encontraron órdenes"
          description="Ajusta los filtros o crea una nueva orden de trabajo."
          action={
            can('create_work_order') ? (
              <Button asChild size="sm">
                <Link to="/work-orders/new">
                  <Plus /> Crear OT
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <Card className="overflow-hidden">
            <Table className="table-zebra">
              <TableHeader>
                {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id} className="hover:bg-transparent">
                    {hg.headers.map((header) => (
                      <TableHead key={header.id}>
                        {header.isPlaceholder ? null : header.column.getCanSort() ? (
                          <button
                            className="flex items-center gap-1 hover:text-foreground"
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            <ArrowUpDown className="h-3 w-3" />
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/work-orders/${row.original.id}`)}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <p className="text-sm text-muted-foreground">
              Mostrando {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, total)} de{' '}
              {total}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
              >
                <ChevronLeft /> Anterior
              </Button>
              <span className="text-sm text-muted-foreground">
                {currentPage} / {pageCount}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                disabled={currentPage >= pageCount}
              >
                Siguiente <ChevronRight />
              </Button>
            </div>
          </div>
        </>
      )}

      {transitionTarget && (
        <StatusTransitionDialog
          order={transitionTarget.order}
          open={!!transitionTarget}
          onOpenChange={(open) => !open && setTransitionTarget(null)}
          isAdmin={user?.role === 'admin'}
          pending={statusMutation.isPending}
          initialTarget={transitionTarget.initial}
          allowedTransitions={
            transitionTarget.order.status === 'cerrada' && user?.role !== 'admin'
              ? []
              : filterAllowedTransitions(transitionTarget.order.status, {
                  canApprove: can('approve_work_order'),
                  canExecute: can('execute_work_order') || can('close_work_order'),
                })
          }
          onConfirm={(to, opts) =>
            statusMutation.mutate(
              { id: transitionTarget.order.id, input: { to_status: to, ...opts } },
              {
                onSuccess: () => {
                  setTransitionTarget(null)
                  toast({ title: 'Estado actualizado', variant: 'success' })
                },
                onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
              },
            )
          }
        />
      )}

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar orden de trabajo</DialogTitle>
            <DialogDescription>
              ¿Confirmas eliminar la OT {toDelete?.code}? Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              loading={deleteMutation.isPending}
              onClick={() =>
                toDelete &&
                deleteMutation.mutate(toDelete.id, {
                  onSuccess: () => {
                    setToDelete(null)
                    toast({ title: 'OT eliminada', variant: 'success' })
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

function Indicator({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${tone}`}>{value}</p>
    </Card>
  )
}

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      {children}
    </div>
  )
}
