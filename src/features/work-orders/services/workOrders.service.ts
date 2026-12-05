import type { Role, WorkOrder, WorkOrderStatus } from '@/types'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { loadDemoDB } from '@/lib/demo'
import {
  createWorkOrder as createWorkOrderRecord,
  deleteWorkOrder as deleteWorkOrderRecord,
  getWorkOrder,
  listProfiles,
  listWorkOrderActivity,
  listWorkOrderFiles,
  listWorkOrderMaterials,
  listWorkOrderStatusHistory,
  listWorkOrderUpdates,
  listWorkOrderWorkers,
  listWorkOrders as listWorkOrderRecords,
  nextWorkOrderCode as nextWorkOrderCodeRpc,
  resolveWorkOrderLabels,
  syncWorkOrderWorkers,
  transitionWorkOrder as transitionWorkOrderRecord,
  updateWorkOrder as updateWorkOrderRecord,
  uploadSignature,
  type ActivityContext,
  type TransitionOptions,
  type WorkOrderPayload,
} from '@/lib/db'
import { normalizeLegacyStatus } from '@/lib/work-orders'
import {
  assertWorkOrderId,
  parseWorkOrderInput,
  runWorkOrderOperation,
  WorkOrderServiceError,
} from './errors'
import {
  workOrderAssignmentSchema,
  workOrderCreateSchema,
  workOrderListParamsSchema,
  workOrderTransitionInputSchema,
  workOrderUpdateSchema,
} from '../schemas/workOrders.schema'
import { assertTransitionAllowed } from '../utils/workOrderTransitions'
import type {
  CreateWorkOrderInput,
  PaginatedWorkOrders,
  SaveWorkOrderInput,
  TransitionWorkOrderInput,
  UpdateWorkOrderInput,
  WorkOrderFilters,
  WorkOrderListParams,
  WorkOrderPrintData,
  WorkOrderSortField,
} from '../types/workOrders.types'
import { canTransition } from '@/lib/work-orders'

const DEFAULT_PAGE_SIZE = 25
const MAX_PAGE_SIZE = 200

const SORT_COLUMNS: Record<WorkOrderSortField, string> = {
  code: 'code',
  title: 'title',
  status: 'status',
  priority: 'priority',
  assigned_to: 'assigned_to',
  scheduled_date: 'scheduled_date',
  delivery_date: 'delivery_date',
  created_at: 'created_at',
  updated_at: 'updated_at',
  finished_at: 'finished_at',
  progress: 'progress',
}

const CLOSED_STATUSES: WorkOrderStatus[] = ['finalizada', 'cerrada', 'cancelada']
const OVERDUE_STATUSES: WorkOrderStatus[] = [
  'borrador',
  'pendiente_aprobacion',
  'aprobada',
  'asignada',
  'en_ejecucion',
  'en_espera',
]

function asArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) return []
  return Array.isArray(value) ? value : [value]
}

function escapeSearchTerm(term: string): string {
  return term.replace(/[%,()]/g, ' ').replace(/\s+/g, ' ').trim()
}

function pageSize(value?: number): number {
  const size = Math.min(Math.max(value ?? DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE)
  return size
}

function pageNumber(value?: number): number {
  return Math.max(value ?? 1, 1)
}

function compareValues(left: unknown, right: unknown): number {
  if (left === right) return 0
  if (left === null || left === undefined) return 1
  if (right === null || right === undefined) return -1
  if (typeof left === 'number' && typeof right === 'number') return left - right
  return String(left).localeCompare(String(right), 'es')
}

function demoSortField(order: WorkOrder, field: WorkOrderSortField): unknown {
  if (field === 'assigned_to') return order.assigned_to_name ?? order.assigned_to
  return order[field]
}

function applyDemoFilters(orders: WorkOrder[], filters: WorkOrderFilters): WorkOrder[] {
  const term = escapeSearchTerm(filters.search ?? '').toLowerCase()
  const statuses = asArray(filters.status)
  const priorities = asArray(filters.priority)
  let workerOrderIds: Set<string> | null = null
  if (filters.worker_id) {
    workerOrderIds = new Set(
      loadDemoDB()
        .work_order_workers.filter((worker) => !worker.removed_at && worker.user_id === filters.worker_id)
        .map((worker) => worker.work_order_id),
    )
  }
  const today = new Date().toISOString().slice(0, 10)

  return orders.filter((order) => {
    if (term) {
      const haystack = [order.code, order.title, order.client, order.location, order.requested_by, order.assigned_to_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(term)) return false
    }
    if (statuses.length && !statuses.includes(order.status)) return false
    if (priorities.length && !priorities.includes(order.priority)) return false
    if (filters.assigned_to && order.assigned_to !== filters.assigned_to) return false
    if (workerOrderIds && !workerOrderIds.has(order.id)) return false
    if (filters.vehicle_id && order.vehicle_id !== filters.vehicle_id) return false
    if (filters.machine_id && order.machine_id !== filters.machine_id) return false
    if (filters.work_type && order.work_type !== filters.work_type) return false

    const created = order.created_at.slice(0, 10)
    if (filters.created_from && created < filters.created_from) return false
    if (filters.created_to && created > filters.created_to) return false
    if (filters.scheduled_from && (!order.scheduled_date || order.scheduled_date < filters.scheduled_from)) return false
    if (filters.scheduled_to && (!order.scheduled_date || order.scheduled_date > filters.scheduled_to)) return false
    if (filters.delivery_from && (!order.delivery_date || order.delivery_date < filters.delivery_from)) return false
    if (filters.delivery_to && (!order.delivery_date || order.delivery_date > filters.delivery_to)) return false
    const finished = order.finished_at?.slice(0, 10) ?? ''
    if (filters.finished_from && (!finished || finished < filters.finished_from)) return false
    if (filters.finished_to && (!finished || finished > filters.finished_to)) return false
    if (filters.overdue && (!order.delivery_date || order.delivery_date >= today || CLOSED_STATUSES.includes(order.status))) {
      return false
    }
    return true
  })
}

function paginate<T>(rows: T[], page: number, size: number): { rows: T[]; pageCount: number } {
  const pageCount = Math.max(1, Math.ceil(rows.length / size))
  const current = Math.min(page, pageCount)
  return {
    rows: rows.slice((current - 1) * size, current * size),
    pageCount,
  }
}

async function resolveActorRole(ctx: ActivityContext): Promise<Role | undefined> {
  if (!ctx.user_id) return undefined
  if (!isSupabaseConfigured) {
    return loadDemoDB().profiles.find((profile) => profile.id === ctx.user_id)?.role
  }
  const { data } = await supabase.from('profiles').select('role').eq('id', ctx.user_id).maybeSingle()
  return (data?.role as Role | undefined) ?? undefined
}

function requireOrder(order: WorkOrder | null, id: string): WorkOrder {
  if (!order) throw new WorkOrderServiceError(`Orden de trabajo no encontrada: ${id}`, 'obtener orden')
  return order
}

export async function listWorkOrders(): Promise<WorkOrder[]> {
  return runWorkOrderOperation('listar órdenes de trabajo', () => listWorkOrderRecords())
}

export async function searchWorkOrders(params: WorkOrderListParams = {}): Promise<PaginatedWorkOrders> {
  return runWorkOrderOperation('buscar órdenes de trabajo', async () => {
    const parsed = parseWorkOrderInput(workOrderListParamsSchema, params, 'buscar órdenes de trabajo')
    const filters = parsed.filters ?? {}
    const sort = parsed.sort ?? { field: 'created_at' as const, direction: 'desc' as const }
    const page = pageNumber(parsed.page)
    const size = pageSize(parsed.pageSize)

    if (!isSupabaseConfigured) {
      const rows = loadDemoDB().work_orders.map((order) => ({
        ...order,
        status: normalizeLegacyStatus(order.status),
      }))
      const filtered = applyDemoFilters(rows, filters)
      filtered.sort((a, b) => {
        const result = compareValues(demoSortField(a, sort.field), demoSortField(b, sort.field))
        return sort.direction === 'asc' ? result : -result
      })
      const { rows: pageRows, pageCount } = paginate(filtered, page, size)
      const data = await resolveWorkOrderLabels(pageRows)
      return { data, count: filtered.length, page: Math.min(page, pageCount), pageSize: size, pageCount }
    }

    const statuses = asArray(filters.status)
    const priorities = asArray(filters.priority)
    let workerOrderIds: string[] | null = null
    if (filters.worker_id) {
      const { data: workerRows, error: workerError } = await supabase
        .from('work_order_workers')
        .select('work_order_id')
        .eq('user_id', filters.worker_id)
        .is('removed_at', null)
      if (workerError) throw workerError
      workerOrderIds = [...new Set((workerRows ?? []).map((row: { work_order_id: string }) => row.work_order_id))]
      if (!workerOrderIds.length) {
        return { data: [], count: 0, page: 1, pageSize: size, pageCount: 1 }
      }
    }

    const from = (page - 1) * size
    const to = from + size - 1
    let query = supabase.from('work_orders').select('*', { count: 'exact' })

    if (statuses.length) query = query.in('status', statuses)
    if (priorities.length) query = query.in('priority', priorities)
    if (filters.assigned_to) query = query.eq('assigned_to', filters.assigned_to)
    if (workerOrderIds) query = query.in('id', workerOrderIds)
    if (filters.vehicle_id) query = query.eq('vehicle_id', filters.vehicle_id)
    if (filters.machine_id) query = query.eq('machine_id', filters.machine_id)
    if (filters.work_type) query = query.eq('work_type', filters.work_type)

    const term = escapeSearchTerm(filters.search ?? '')
    if (term) {
      query = query.or(
        `code.ilike.%${term}%,title.ilike.%${term}%,client.ilike.%${term}%,location.ilike.%${term}%,requested_by.ilike.%${term}%`,
      )
    }
    if (filters.created_from) query = query.gte('created_at', `${filters.created_from}T00:00:00`)
    if (filters.created_to) query = query.lte('created_at', `${filters.created_to}T23:59:59.999`)
    if (filters.scheduled_from) query = query.gte('scheduled_date', filters.scheduled_from)
    if (filters.scheduled_to) query = query.lte('scheduled_date', filters.scheduled_to)
    if (filters.delivery_from) query = query.gte('delivery_date', filters.delivery_from)
    if (filters.delivery_to) query = query.lte('delivery_date', filters.delivery_to)
    if (filters.finished_from) query = query.gte('finished_at', `${filters.finished_from}T00:00:00`)
    if (filters.finished_to) query = query.lte('finished_at', `${filters.finished_to}T23:59:59.999`)
    if (filters.overdue) {
      query = query.lt('delivery_date', new Date().toISOString().slice(0, 10)).in('status', OVERDUE_STATUSES)
    }

    const { data, error, count } = await query
      .order(SORT_COLUMNS[sort.field], { ascending: sort.direction === 'asc' })
      .range(from, to)
    if (error) throw error

    const total = count ?? 0
    const pageCount = Math.max(1, Math.ceil(total / size))
    return {
      data: await resolveWorkOrderLabels((data ?? []) as WorkOrder[]),
      count: total,
      page: Math.min(page, pageCount),
      pageSize: size,
      pageCount,
    }
  })
}

export async function getWorkOrderById(id: string): Promise<WorkOrder | null> {
  return runWorkOrderOperation('obtener orden de trabajo', async () => {
    const orderId = assertWorkOrderId(id)
    return getWorkOrder(orderId)
  })
}

export async function getWorkOrderByCode(code: string): Promise<WorkOrder | null> {
  return runWorkOrderOperation('obtener orden por código', async () => {
    const normalized = code?.trim()
    if (!normalized) throw new WorkOrderServiceError('Código de orden inválido', 'obtener orden por código')
    if (!isSupabaseConfigured) {
      const row = loadDemoDB().work_orders.find((order) => order.code.toLowerCase() === normalized.toLowerCase())
      if (!row) return null
      const [resolved] = await resolveWorkOrderLabels([{ ...row, status: normalizeLegacyStatus(row.status) }])
      return resolved
    }
    const { data, error } = await supabase.from('work_orders').select('*').eq('code', normalized).maybeSingle()
    if (error) throw error
    if (!data) return null
    const [resolved] = await resolveWorkOrderLabels([data as WorkOrder])
    return resolved
  })
}

export async function generateWorkOrderCode(): Promise<string> {
  return runWorkOrderOperation('generar código de orden', () => nextWorkOrderCodeRpc())
}

export async function createWorkOrder(input: CreateWorkOrderInput, ctx: ActivityContext): Promise<WorkOrder> {
  return runWorkOrderOperation('crear orden de trabajo', async () => {
    if (!ctx.user_id) throw new WorkOrderServiceError('Sesión no válida para crear órdenes', 'crear orden de trabajo')
    const values = parseWorkOrderInput(workOrderCreateSchema, input, 'crear orden de trabajo')
    return createWorkOrderRecord(values as WorkOrderPayload, ctx)
  })
}

export async function updateWorkOrder(
  id: string,
  input: UpdateWorkOrderInput,
  ctx: ActivityContext,
): Promise<WorkOrder> {
  return runWorkOrderOperation('actualizar orden de trabajo', async () => {
    const orderId = assertWorkOrderId(id)
    if (!ctx.user_id) throw new WorkOrderServiceError('Sesión no válida para actualizar órdenes', 'actualizar orden de trabajo')
    const values = parseWorkOrderInput(workOrderUpdateSchema, input, 'actualizar orden de trabajo')
    return updateWorkOrderRecord(orderId, values as Partial<WorkOrderPayload>, ctx)
  })
}

export async function transitionWorkOrder(
  id: string,
  input: TransitionWorkOrderInput,
  ctx: ActivityContext,
): Promise<WorkOrder> {
  return runWorkOrderOperation('cambiar estado de orden', async () => {
    const orderId = assertWorkOrderId(id)
    if (!ctx.user_id) throw new WorkOrderServiceError('Sesión no válida para cambiar estados', 'cambiar estado de orden')
    const parsed = parseWorkOrderInput(workOrderTransitionInputSchema, input, 'cambiar estado de orden')
    const order = requireOrder(await getWorkOrder(orderId), orderId)
    const workers = await listWorkOrderWorkers(orderId)
    const role = await resolveActorRole(ctx)
    const isAssigned =
      order.assigned_to === ctx.user_id || workers.some((worker) => worker.user_id === ctx.user_id)
    const options: TransitionOptions = {
      observation: parsed.observation,
      progress: parsed.progress,
      cancellation_reason: parsed.cancellation_reason,
      reopen_reason: parsed.reopen_reason,
      close_notes: parsed.close_notes,
      close_result: parsed.close_result,
    }
    assertTransitionAllowed(
      order,
      parsed.to_status,
      options,
      { role, isAssigned },
      !!order.assigned_to || workers.length > 0,
    )
    return transitionWorkOrderRecord(orderId, parsed.to_status, options, ctx)
  })
}

export async function deleteWorkOrder(id: string): Promise<void> {
  return runWorkOrderOperation('eliminar orden de trabajo', async () => {
    const orderId = assertWorkOrderId(id)
    await deleteWorkOrderRecord(orderId)
  })
}

export async function saveWorkOrder(input: SaveWorkOrderInput, ctx: ActivityContext): Promise<WorkOrder> {
  return runWorkOrderOperation('guardar orden de trabajo', async () => {
    if (!ctx.user_id) throw new WorkOrderServiceError('Sesión no válida para guardar órdenes', 'guardar orden de trabajo')
    const workers = parseWorkOrderInput(
      workOrderAssignmentSchema,
      input.workers ?? [],
      'guardar asignaciones de la orden',
    )
    const signatureUrl =
      input.signature && input.signature.startsWith('data:') ? await uploadSignature(input.signature) : input.signature
    const lead = workers.find((worker) => worker.is_lead) ?? workers[0]
    const payload: WorkOrderPayload = {
      ...input.values,
      assigned_to: lead?.user_id ?? input.values.assigned_to ?? null,
      signature_url: signatureUrl ?? null,
    }

    const order = input.id
      ? await updateWorkOrder(input.id, payload, ctx)
      : await createWorkOrder(payload, ctx)

    if (input.workers !== undefined) {
      const profiles = await listProfiles()
      const profileMap = new Map(profiles.map((profile) => [profile.id, profile.full_name]))
      await syncWorkOrderWorkers(
        order.id,
        workers.map((worker) => ({
          user_id: worker.user_id,
          user_name: profileMap.get(worker.user_id) ?? worker.user_id,
          is_lead: lead?.user_id === worker.user_id,
        })),
        ctx,
      )
      return requireOrder(await getWorkOrder(order.id), order.id)
    }
    return order
  })
}

export async function getWorkOrderPrintData(id: string): Promise<WorkOrderPrintData> {
  return runWorkOrderOperation('obtener datos de impresión', async () => {
    const orderId = assertWorkOrderId(id)
    const [workers, updates, materials, files, history] = await Promise.all([
      listWorkOrderWorkers(orderId),
      listWorkOrderUpdates(orderId),
      listWorkOrderMaterials(orderId),
      listWorkOrderFiles(orderId),
      listWorkOrderStatusHistory(orderId),
    ])
    return { workers, updates, materials, files, history }
  })
}

export async function listWorkOrderTimeline(id: string, limit = 100) {
  return runWorkOrderOperation('obtener historial de la orden', async () => {
    const orderId = assertWorkOrderId(id)
    const [history, activity] = await Promise.all([
      listWorkOrderStatusHistory(orderId),
      listWorkOrderActivity(orderId, limit),
    ])
    return { history, activity }
  })
}

export function getWorkOrderNextStatuses(status: WorkOrderStatus): WorkOrderStatus[] {
  return (['borrador', 'pendiente_aprobacion', 'aprobada', 'asignada', 'en_ejecucion', 'en_espera', 'finalizada', 'cerrada', 'cancelada'] as WorkOrderStatus[]).filter(
    (candidate) => canTransition(status, candidate),
  )
}
