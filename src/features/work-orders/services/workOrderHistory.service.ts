import { listWorkOrderActivity, listWorkOrderStatusHistory } from '@/lib/db'
import { assertWorkOrderId, runWorkOrderOperation } from './errors'

export async function listWorkOrderStatusChanges(id: string) {
  return runWorkOrderOperation('consultar cambios de estado', async () => {
    const orderId = assertWorkOrderId(id)
    return listWorkOrderStatusHistory(orderId)
  })
}

export async function listWorkOrderAudit(id: string, limit = 100) {
  return runWorkOrderOperation('consultar auditoría de la orden', async () => {
    const orderId = assertWorkOrderId(id)
    return listWorkOrderActivity(orderId, limit)
  })
}

export async function getWorkOrderHistory(id: string, activityLimit = 100) {
  return runWorkOrderOperation('consultar historial de la orden', async () => {
    const orderId = assertWorkOrderId(id)
    const [history, activity] = await Promise.all([
      listWorkOrderStatusHistory(orderId),
      listWorkOrderActivity(orderId, activityLimit),
    ])
    return { history, activity }
  })
}
