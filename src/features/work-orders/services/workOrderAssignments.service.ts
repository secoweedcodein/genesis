import type { ActivityContext } from '@/lib/db'
import {
  listActiveWorkOrderWorkers,
  listWorkOrderWorkers,
  syncWorkOrderWorkers,
  type WorkerAssignmentInput,
} from '@/lib/db'
import {
  assertWorkOrderId,
  parseWorkOrderInput,
  runWorkOrderOperation,
  WorkOrderServiceError,
} from './errors'
import { workOrderAssignmentSchema } from '../schemas/workOrders.schema'
import type { AssignWorkersInput, WorkOrderListParams, WorkOrderWorker } from '../types/workOrders.types'
import { searchWorkOrders } from './workOrders.service'

function normalizeLead(workers: AssignWorkersInput): AssignWorkersInput {
  if (!workers.length) return []
  const hasLead = workers.some((worker) => worker.is_lead)
  return workers.map((worker, index) => ({
    ...worker,
    is_lead: hasLead ? worker.is_lead : index === 0,
  }))
}

function validateWorkers(input: unknown, operation: string): WorkerAssignmentInput[] {
  const parsed = parseWorkOrderInput(workOrderAssignmentSchema, input, operation)
  return normalizeLead(parsed as WorkerAssignmentInput[])
}

export async function listWorkOrderAssignments(
  id: string,
  includeRemoved = false,
): Promise<WorkOrderWorker[]> {
  return runWorkOrderOperation('consultar asignaciones', async () => {
    const orderId = assertWorkOrderId(id)
    return listWorkOrderWorkers(orderId, includeRemoved)
  })
}

export async function listAssignmentHistory(id: string): Promise<WorkOrderWorker[]> {
  return listWorkOrderAssignments(id, true)
}

export async function setWorkOrderAssignments(
  id: string,
  workers: AssignWorkersInput,
  ctx: ActivityContext,
): Promise<WorkOrderWorker[]> {
  return runWorkOrderOperation('actualizar asignaciones', async () => {
    const orderId = assertWorkOrderId(id)
    if (!ctx.user_id) {
      throw new WorkOrderServiceError('Sesión no válida para asignar trabajadores', 'actualizar asignaciones')
    }
    const normalized = validateWorkers(workers, 'actualizar asignaciones')
    return syncWorkOrderWorkers(orderId, normalized, ctx)
  })
}

export async function removeWorkOrderAssignment(
  id: string,
  userId: string,
  ctx: ActivityContext,
): Promise<WorkOrderWorker[]> {
  return runWorkOrderOperation('retirar trabajador', async () => {
    const orderId = assertWorkOrderId(id)
    const target = assertWorkOrderId(userId, 'trabajador')
    const current = await listWorkOrderWorkers(orderId)
    if (!current.some((worker) => worker.user_id === target)) {
      throw new WorkOrderServiceError('El trabajador no está asignado a esta orden', 'retirar trabajador')
    }
    const remaining = current
      .filter((worker) => worker.user_id !== target)
      .map((worker) => ({
        user_id: worker.user_id!,
        user_name: worker.user_name,
        is_lead: worker.is_lead,
      }))
    return setWorkOrderAssignments(orderId, normalizeLead(remaining), ctx)
  })
}

export async function designateWorkOrderLead(
  id: string,
  userId: string,
  ctx: ActivityContext,
): Promise<WorkOrderWorker[]> {
  return runWorkOrderOperation('designar responsable', async () => {
    const orderId = assertWorkOrderId(id)
    const target = assertWorkOrderId(userId, 'trabajador')
    const current = await listWorkOrderWorkers(orderId)
    if (!current.some((worker) => worker.user_id === target)) {
      throw new WorkOrderServiceError('El trabajador no está asignado a esta orden', 'designar responsable')
    }
    return setWorkOrderAssignments(
      orderId,
      current.map((worker) => ({
        user_id: worker.user_id!,
        user_name: worker.user_name,
        is_lead: worker.user_id === target,
      })),
      ctx,
    )
  })
}

export async function listWorkOrdersForWorker(
  workerId: string,
  params: WorkOrderListParams = {},
) {
  return runWorkOrderOperation('consultar órdenes de un trabajador', async () => {
    const target = assertWorkOrderId(workerId, 'trabajador')
    return searchWorkOrders({
      ...params,
      filters: { ...params.filters, worker_id: target },
    })
  })
}

export async function listActiveWorkerAssignments(): Promise<WorkOrderWorker[]> {
  return runWorkOrderOperation('consultar asignaciones activas', () => listActiveWorkOrderWorkers())
}
