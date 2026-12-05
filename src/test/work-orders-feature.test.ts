import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: {},
  STORAGE_BUCKET: 'signatures',
  WORK_ORDER_BUCKET: 'work-order-files',
}))

import type { ActivityContext } from '@/lib/db'
import { resetDemoDB } from '@/lib/demo'
import {
  createWorkOrder,
  getWorkOrderById,
  searchWorkOrders,
  transitionWorkOrder,
} from '@/features/work-orders/services/workOrders.service'
import {
  listWorkOrderAssignments,
  setWorkOrderAssignments,
  designateWorkOrderLead,
  removeWorkOrderAssignment,
} from '@/features/work-orders/services/workOrderAssignments.service'
import {
  addWorkOrderProgress,
  getWorkOrderProgressSummary,
  listWorkOrderProgress,
} from '@/features/work-orders/services/workOrderProgress.service'
import {
  addWorkOrderMaterialRecord,
  deleteWorkOrderMaterialRecord,
  getWorkOrderMaterialSummary,
  listWorkOrderMaterialRecords,
  updateWorkOrderMaterialRecord,
} from '@/features/work-orders/services/workOrderMaterials.service'
import {
  deleteWorkOrderAttachment,
  getWorkOrderAttachmentDownloadUrl,
  listWorkOrderAttachmentRecords,
  uploadWorkOrderAttachment,
} from '@/features/work-orders/services/workOrderAttachments.service'
import { getWorkOrderHistory } from '@/features/work-orders/services/workOrderHistory.service'
import type { CreateWorkOrderInput } from '@/features/work-orders/types/workOrders.types'

const adminCtx: ActivityContext = { user_id: 'demo-admin', user_name: 'Camila Rojas' }
const supervisorCtx: ActivityContext = { user_id: 'demo-supervisor', user_name: 'Diego Fuentes' }

function baseOrder(overrides: Partial<CreateWorkOrderInput> = {}): CreateWorkOrderInput {
  return {
    title: 'OT feature',
    description: 'Servicio centralizado',
    work_type: 'mantencion',
    status: 'borrador',
    priority: 'alta',
    client: 'Cliente feature',
    location: 'Planta',
    assigned_to: null,
    requested_by: 'Solicitante',
    reception_date: '2026-01-10',
    delivery_date: '2026-02-10',
    scheduled_date: '2026-01-15',
    observations: '',
    reception: { received_by: 'Bodega', guide_number: 'G-1', date: '2026-01-10' },
    items: [],
    ...overrides,
  }
}

async function createInExecution() {
  const created = await createWorkOrder(baseOrder({ title: 'OT en ejecución' }), adminCtx)
  await transitionWorkOrder(created.id, { to_status: 'pendiente_aprobacion' }, adminCtx)
  await transitionWorkOrder(created.id, { to_status: 'aprobada' }, adminCtx)
  await setWorkOrderAssignments(
    created.id,
    [{ user_id: 'demo-operador', user_name: 'Matías Silva', is_lead: true }],
    adminCtx,
  )
  await transitionWorkOrder(created.id, { to_status: 'asignada' }, adminCtx)
  return transitionWorkOrder(created.id, { to_status: 'en_ejecucion', progress: 10 }, adminCtx)
}

beforeEach(() => {
  localStorage.clear()
  resetDemoDB()
})

describe('capa de servicios de órdenes de trabajo', () => {
  it('valida el estado inicial al crear y rechaza transiciones inválidas', async () => {
    await expect(
      createWorkOrder(baseOrder({ status: 'en_ejecucion' }), adminCtx),
    ).rejects.toThrow(/estado inicial/i)

    await expect(createWorkOrder(baseOrder({ title: '' }), adminCtx)).rejects.toThrow(/título/i)

    const created = await createWorkOrder(baseOrder(), adminCtx)
    expect(created.code).toMatch(/^OT-\d{4}-\d{3}$/)
    await expect(
      transitionWorkOrder(created.id, { to_status: 'asignada' }, adminCtx),
    ).rejects.toThrow(/no permitida/i)
    await expect(
      transitionWorkOrder(created.id, { to_status: 'cancelada' }, adminCtx),
    ).rejects.toThrow(/motivo/i)
  })

  it('busca, filtra, ordena y pagina desde el servicio', async () => {
    const first = await createWorkOrder(
      baseOrder({ title: 'Feature Alfa', status: 'borrador', priority: 'alta' }),
      adminCtx,
    )
    await createWorkOrder(
      baseOrder({ title: 'Feature Beta', status: 'aprobada', priority: 'baja' }),
      adminCtx,
    )

    const filtered = await searchWorkOrders({
      filters: { search: 'Feature', status: 'borrador' },
      sort: { field: 'title', direction: 'asc' },
      page: 1,
      pageSize: 10,
    })
    expect(filtered.data).toHaveLength(1)
    expect(filtered.data[0].id).toBe(first.id)
    expect(filtered.count).toBe(1)

    const paged = await searchWorkOrders({
      filters: { search: 'Feature' },
      page: 2,
      pageSize: 1,
    })
    expect(paged.count).toBe(2)
    expect(paged.pageCount).toBe(2)
    expect(paged.page).toBe(2)
    expect(paged.data).toHaveLength(1)

    await expect(getWorkOrderById(first.id)).resolves.toMatchObject({ title: 'Feature Alfa' })
  })

  it('centraliza asignaciones, responsable y retiro de personal', async () => {
    const created = await createWorkOrder(baseOrder({ title: 'OT asignaciones' }), adminCtx)
    const assigned = await setWorkOrderAssignments(
      created.id,
      [
        { user_id: 'demo-supervisor', user_name: 'Diego Fuentes', is_lead: false },
        { user_id: 'demo-operador', user_name: 'Matías Silva', is_lead: false },
      ],
      adminCtx,
    )
    expect(assigned).toHaveLength(2)
    expect(assigned.find((worker) => worker.is_lead)?.user_id).toBe('demo-supervisor')

    const lead = await designateWorkOrderLead(created.id, 'demo-operador', adminCtx)
    expect(lead.find((worker) => worker.is_lead)?.user_id).toBe('demo-operador')
    expect((await getWorkOrderById(created.id))?.assigned_to).toBe('demo-operador')

    const remaining = await removeWorkOrderAssignment(created.id, 'demo-supervisor', adminCtx)
    expect(remaining).toHaveLength(1)
    expect((await listWorkOrderAssignments(created.id))[0]?.user_id).toBe('demo-operador')

    await expect(
      setWorkOrderAssignments(
        created.id,
        [
          { user_id: 'demo-operador', user_name: 'Matías Silva', is_lead: true },
          { user_id: 'demo-operador', user_name: 'Matías Silva', is_lead: false },
        ],
        adminCtx,
      ),
    ).rejects.toThrow(/duplicado/i)
  })

  it('registra avances solo en ejecución y expone el resumen de progreso', async () => {
    const created = await createWorkOrder(baseOrder({ title: 'OT avances' }), adminCtx)
    await expect(
      addWorkOrderProgress(created.id, { description: 'Inicio', progress: 30 }, adminCtx),
    ).rejects.toThrow(/en ejecución/i)

    const running = await createInExecution()
    const update = await addWorkOrderProgress(
      running.id,
      { description: 'Desmontaje', observation: 'Sin novedades', progress: 45 },
      supervisorCtx,
    )
    expect(update.progress).toBe(45)
    expect(await listWorkOrderProgress(running.id)).toHaveLength(1)
    await expect(getWorkOrderProgressSummary(running.id)).resolves.toMatchObject({
      progress: 45,
      status: 'en_ejecucion',
    })
  })

  it('gestiona materiales y archivos con resúmenes y auditoría', async () => {
    const created = await createWorkOrder(baseOrder({ title: 'OT materiales' }), adminCtx)
    const material = await addWorkOrderMaterialRecord(
      created.id,
      { name: 'Pernos', quantity: 10, unit: 'unidad', observations: 'Grado 8' },
      adminCtx,
    )
    const updated = await updateWorkOrderMaterialRecord(
      created.id,
      material.id,
      { quantity: 12 },
      adminCtx,
    )
    expect(updated.quantity).toBe(12)
    expect(await getWorkOrderMaterialSummary(created.id)).toMatchObject({
      total: 1,
      byUnit: { unidad: 12 },
    })

    const file = new File(['contenido'], 'evidencia.png', { type: 'image/png' })
    const uploaded = await uploadWorkOrderAttachment(
      created.id,
      { file, category: 'evidencia' },
      adminCtx,
    )
    expect((await listWorkOrderAttachmentRecords(created.id))[0].id).toBe(uploaded.id)
    await expect(getWorkOrderAttachmentDownloadUrl(uploaded)).resolves.toContain('data:')

    await deleteWorkOrderAttachment(created.id, uploaded.id, adminCtx)
    expect(await listWorkOrderAttachmentRecords(created.id)).toHaveLength(0)

    await deleteWorkOrderMaterialRecord(created.id, material.id, adminCtx)
    expect(await listWorkOrderMaterialRecords(created.id)).toHaveLength(0)

    const history = await getWorkOrderHistory(created.id)
    expect(history.activity.some((entry) => entry.action === 'material')).toBe(true)
    expect(history.activity.some((entry) => entry.action === 'archivo')).toBe(true)
  })
})
