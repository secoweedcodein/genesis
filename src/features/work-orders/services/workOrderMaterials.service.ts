import type { ActivityContext } from '@/lib/db'
import {
  addWorkOrderMaterial,
  deleteWorkOrderMaterial,
  listWorkOrderMaterials,
  updateWorkOrderMaterial as editWorkOrderMaterialRecord,
} from '@/lib/db'
import {
  assertWorkOrderId,
  parseWorkOrderInput,
  runWorkOrderOperation,
  WorkOrderServiceError,
} from './errors'
import {
  workOrderMaterialInputSchema,
  workOrderMaterialUpdateSchema,
} from '../schemas/workOrders.schema'
import type {
  WorkOrderMaterialInput,
  WorkOrderMaterialSummary,
  WorkOrderMaterialUpdate,
} from '../types/workOrders.types'

export async function listWorkOrderMaterialRecords(id: string) {
  return runWorkOrderOperation('consultar materiales', async () => {
    const orderId = assertWorkOrderId(id)
    return listWorkOrderMaterials(orderId)
  })
}

export async function addWorkOrderMaterialRecord(
  id: string,
  input: WorkOrderMaterialInput,
  ctx: ActivityContext,
) {
  return runWorkOrderOperation('registrar material', async () => {
    const orderId = assertWorkOrderId(id)
    if (!ctx.user_id) throw new WorkOrderServiceError('Sesión no válida para registrar materiales', 'registrar material')
    const values = parseWorkOrderInput(workOrderMaterialInputSchema, input, 'registrar material')
    return addWorkOrderMaterial(orderId, values, ctx)
  })
}

export async function updateWorkOrderMaterialRecord(
  id: string,
  materialId: string,
  input: WorkOrderMaterialUpdate,
  ctx: ActivityContext,
) {
  return runWorkOrderOperation('actualizar material', async () => {
    const orderId = assertWorkOrderId(id)
    const target = assertWorkOrderId(materialId, 'material')
    if (!ctx.user_id) throw new WorkOrderServiceError('Sesión no válida para actualizar materiales', 'actualizar material')
    const values = parseWorkOrderInput(workOrderMaterialUpdateSchema, input, 'actualizar material')
    if (!Object.keys(values).length) {
      throw new WorkOrderServiceError('No hay cambios para actualizar', 'actualizar material')
    }
    const materials = await listWorkOrderMaterials(orderId)
    const material = materials.find((row) => row.id === target)
    if (!material) throw new WorkOrderServiceError('Material no encontrado', 'actualizar material')
    return editWorkOrderMaterialRecord(material, values, ctx)
  })
}

export async function deleteWorkOrderMaterialRecord(
  id: string,
  materialId: string,
  ctx: ActivityContext,
) {
  return runWorkOrderOperation('eliminar material', async () => {
    const orderId = assertWorkOrderId(id)
    const target = assertWorkOrderId(materialId, 'material')
    const materials = await listWorkOrderMaterials(orderId)
    const material = materials.find((row) => row.id === target)
    if (!material) throw new WorkOrderServiceError('Material no encontrado', 'eliminar material')
    await deleteWorkOrderMaterial(material, ctx)
  })
}

export async function getWorkOrderMaterialSummary(id: string): Promise<WorkOrderMaterialSummary> {
  return runWorkOrderOperation('resumir materiales', async () => {
    const orderId = assertWorkOrderId(id)
    const materials = await listWorkOrderMaterials(orderId)
    const byUnit = materials.reduce<Record<string, number>>((acc, material) => {
      const quantity = Number(material.quantity)
      acc[material.unit] = (acc[material.unit] ?? 0) + (Number.isFinite(quantity) ? quantity : 0)
      return acc
    }, {})
    return { total: materials.length, byUnit }
  })
}
