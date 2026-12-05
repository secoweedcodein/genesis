import type { ActivityContext } from '@/lib/db'
import { deleteWorkOrderFile, listWorkOrderFiles, uploadWorkOrderFile } from '@/lib/db'
import { isSupabaseConfigured, supabase, WORK_ORDER_BUCKET } from '@/lib/supabase'
import { validateWorkOrderFile } from '@/lib/work-orders'
import {
  assertWorkOrderId,
  parseWorkOrderInput,
  runWorkOrderOperation,
  WorkOrderServiceError,
} from './errors'
import { workOrderFileUploadSchema } from '../schemas/workOrders.schema'
import type { WorkOrderFileUploadInput } from '../types/workOrders.types'
import type { WorkOrderFile } from '@/types'

export async function listWorkOrderAttachmentRecords(id: string) {
  return runWorkOrderOperation('consultar archivos', async () => {
    const orderId = assertWorkOrderId(id)
    return listWorkOrderFiles(orderId)
  })
}

export async function uploadWorkOrderAttachment(
  id: string,
  input: WorkOrderFileUploadInput,
  ctx: ActivityContext,
) {
  return runWorkOrderOperation('subir archivo', async () => {
    const orderId = assertWorkOrderId(id)
    if (!ctx.user_id) throw new WorkOrderServiceError('Sesión no válida para subir archivos', 'subir archivo')
    const values = parseWorkOrderInput(workOrderFileUploadSchema, input, 'subir archivo')
    const validation = validateWorkOrderFile(values.file)
    if (!validation.ok) throw new WorkOrderServiceError(validation.error ?? 'Archivo inválido', 'subir archivo')
    return uploadWorkOrderFile(orderId, values.file, values.category, ctx)
  })
}

export async function deleteWorkOrderAttachment(
  id: string,
  fileId: string,
  ctx: ActivityContext,
) {
  return runWorkOrderOperation('eliminar archivo', async () => {
    const orderId = assertWorkOrderId(id)
    const target = assertWorkOrderId(fileId, 'archivo')
    const files = await listWorkOrderFiles(orderId)
    const file = files.find((row) => row.id === target)
    if (!file) throw new WorkOrderServiceError('Archivo no encontrado', 'eliminar archivo')
    await deleteWorkOrderFile(file, ctx)
  })
}

export async function getWorkOrderAttachmentDownloadUrl(file: WorkOrderFile): Promise<string> {
  return runWorkOrderOperation('obtener referencia de descarga', async () => {
    const target = assertWorkOrderId(file.storage_path, 'archivo')
    if (file.signed_url) return file.signed_url
    if (!isSupabaseConfigured || target.startsWith('data:')) return target
    const { data, error } = await supabase.storage.from(WORK_ORDER_BUCKET).createSignedUrl(target, 3600)
    if (error) throw error
    if (!data?.signedUrl) throw new WorkOrderServiceError('No se pudo generar la URL de descarga', 'obtener referencia de descarga')
    return data.signedUrl
  })
}
