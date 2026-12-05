import type { ActivityContext } from '@/lib/db'
import { addWorkOrderUpdate, getWorkOrder, listWorkOrderUpdates } from '@/lib/db'
import {
  assertWorkOrderId,
  parseWorkOrderInput,
  runWorkOrderOperation,
  WorkOrderServiceError,
} from './errors'
import { workOrderProgressInputSchema } from '../schemas/workOrders.schema'
import type { WorkOrderProgressInput, WorkOrderProgressSummary } from '../types/workOrders.types'
import { isWorkingStatus } from '@/lib/work-orders'

export async function listWorkOrderProgress(id: string) {
  return runWorkOrderOperation('consultar avances', async () => {
    const orderId = assertWorkOrderId(id)
    return listWorkOrderUpdates(orderId)
  })
}

export async function addWorkOrderProgress(
  id: string,
  input: WorkOrderProgressInput,
  ctx: ActivityContext,
) {
  return runWorkOrderOperation('registrar avance', async () => {
    const orderId = assertWorkOrderId(id)
    if (!ctx.user_id) throw new WorkOrderServiceError('Sesión no válida para registrar avances', 'registrar avance')
    const values = parseWorkOrderInput(workOrderProgressInputSchema, input, 'registrar avance')
    const order = await getWorkOrder(orderId)
    if (!order) throw new WorkOrderServiceError('Orden de trabajo no encontrada', 'registrar avance')
    if (!isWorkingStatus(order.status)) {
      throw new WorkOrderServiceError(
        'Solo puedes registrar avances en órdenes en ejecución o en espera',
        'registrar avance',
      )
    }
    return addWorkOrderUpdate(
      orderId,
      {
        description: values.description,
        observation: values.observation,
        progress: values.progress,
      },
      ctx,
    )
  })
}

export async function getWorkOrderProgressSummary(id: string): Promise<WorkOrderProgressSummary> {
  return runWorkOrderOperation('consultar progreso', async () => {
    const orderId = assertWorkOrderId(id)
    const order = await getWorkOrder(orderId)
    if (!order) throw new WorkOrderServiceError('Orden de trabajo no encontrada', 'consultar progreso')
    const updates = await listWorkOrderUpdates(orderId)
    return { progress: order.progress, status: order.status, lastUpdate: updates[0] ?? null }
  })
}
