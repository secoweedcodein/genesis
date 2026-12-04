import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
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
} from 'lucide-react'
import { listWorkOrders, updateWorkOrder, deleteWorkOrder } from '@/lib/db'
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
import { WORK_ORDER_STATUS, PRIORITY } from '@/lib/constants'
import { formatDate } from '@/lib/utils'
import type { WorkOrder } from '@/types'

export function WorkOrdersListPage() {
  const { can, user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [priority, setPriority] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [sorting, setSorting] = useState<SortingState>([{ id: 'created_at', desc: true }])
  const [toDelete, setToDelete] = useState<WorkOrder | null>(null)

  const { data = [], isLoading } = useQuery({ queryKey: ['work-orders'], queryFn: listWorkOrders })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: WorkOrder['status'] }) =>
      updateWorkOrder(id, { status }, { user_id: user?.id ?? null, user_name: user?.full_name ?? 'Sistema' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['work-orders'] })
      queryClient.invalidateQueries({ queryKey: ['activity'] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast({ title: 'Estado actualizado', variant: 'success' })
    },
    onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteWorkOrder(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['work-orders'] })
      toast({ title: 'OT eliminada', variant: 'success' })
      setToDelete(null)
    },
    onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
  })

  const filtered = useMemo(() => {
    return data.filter((w) => {
      const matchSearch =
        !search ||
        [w.code, w.title, w.client, w.location, w.assigned_to_name, w.requested_by]
          .filter(Boolean)
          .some((v) => v!.toLowerCase().includes(search.toLowerCase()))
      const matchStatus = status === 'all' || w.status === status
      const matchPriority = priority === 'all' || w.priority === priority
      const matchDate = !dateFrom || (!!w.delivery_date && w.delivery_date >= dateFrom)
      return matchSearch && matchStatus && matchPriority && matchDate
    })
  }, [data, search, status, priority, dateFrom])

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
            <p className="max-w-[260px] truncate text-xs text-muted-foreground">{row.original.client}</p>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Estado',
        cell: ({ row }) => <StatusBadge value={row.original.status} map={WORK_ORDER_STATUS} />,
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
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel>Cambiar estado</DropdownMenuLabel>
                  {Object.entries(WORK_ORDER_STATUS)
                    .filter(([key]) => key !== wo.status)
                    .map(([key, meta]) => (
                      <DropdownMenuItem
                        key={key}
                        onClick={() => statusMutation.mutate({ id: wo.id, status: key as WorkOrder['status'] })}
                      >
                        <RefreshCw /> {meta.label}
                      </DropdownMenuItem>
                    ))}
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
    [can, navigate, statusMutation],
  )

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  })

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Órdenes de Trabajo"
        subtitle={`${data.length} órdenes registradas en el sistema.`}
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

      <Card className="p-4">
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
          <div className="flex flex-1 gap-3 sm:flex-none">
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-40">
              <option value="all">Todos los estados</option>
              {Object.entries(WORK_ORDER_STATUS).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </Select>
            <Select value={priority} onChange={(e) => setPriority(e.target.value)} className="sm:w-36">
              <option value="all">Prioridad</option>
              {Object.entries(PRIORITY).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </Select>
            <div className="relative">
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="sm:w-44"
                title="Entrega desde"
              />
            </div>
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
              onClick={() => toDelete && deleteMutation.mutate(toDelete.id)}
            >
              <Trash2 /> Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
