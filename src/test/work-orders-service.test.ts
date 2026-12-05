import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: {},
  STORAGE_BUCKET: 'signatures',
  WORK_ORDER_BUCKET: 'work-order-files',
}))

import {
  addWorkOrderMaterial,
  addWorkOrderUpdate,
  createWorkOrder,
  deleteWorkOrderFile,
  deleteWorkOrderMaterial,
  getWorkOrder,
  listActiveWorkOrderWorkers,
  listWorkOrderActivity,
  listWorkOrderFiles,
  listWorkOrderMaterials,
  listWorkOrderStatusHistory,
  listWorkOrderUpdates,
  listWorkOrderWorkers,
  syncWorkOrderWorkers,
  transitionWorkOrder,
  uploadWorkOrderFile,
  type ActivityContext,
} from '@/lib/db'
import { resetDemoDB } from '@/lib/demo'

const adminCtx: ActivityContext = { user_id: 'demo-admin', user_name: 'Camila Rojas' }
const supervisorCtx: ActivityContext = { user_id: 'demo-supervisor', user_name: 'Diego Fuentes' }

async function createOrder() {
  return createWorkOrder(
    {
      title: 'OT de prueba integración',
      description: 'Validación del ciclo completo',
      work_type: 'mantencion',
      status: 'borrador',
      priority: 'alta',
      client: 'Cliente prueba',
      location: 'Planta',
      assigned_to: 'demo-operador',
      requested_by: 'Solicitante prueba',
      reception_date: '2026-01-10',
      delivery_date: '2026-02-10',
      scheduled_date: '2026-01-15',
      observations: '',
      reception: { received_by: 'Bodega', guide_number: 'G-1', date: '2026-01-10' },
      items: [{ id: 'item-1', description: 'Equipo', cost_center: 'CC-1', reference: 'REF-1' }],
    },
    adminCtx,
  )
}

beforeEach(() => {
  localStorage.clear()
  resetDemoDB()
})

describe('servicio demo de órdenes de trabajo', () => {
  it('recorre el ciclo borrador → cierre y reapertura', async () => {
    const created = await createOrder()
    expect(created.code).toMatch(/^OT-\d{4}-\d{3}$/)
    expect(created.status).toBe('borrador')
    expect(created.progress).toBe(0)

    await transitionWorkOrder(created.id, 'pendiente_aprobacion', { observation: 'Enviar a revisión' }, adminCtx)
    await transitionWorkOrder(created.id, 'aprobada', { observation: 'Aprobada' }, adminCtx)
    await transitionWorkOrder(created.id, 'asignada', { observation: 'Asignada al operador' }, adminCtx)
    const running = await transitionWorkOrder(created.id, 'en_ejecucion', { progress: 15 }, adminCtx)
    expect(running.status).toBe('en_ejecucion')
    expect(running.progress).toBe(15)
    expect(running.started_at).not.toBeNull()

    const update = await addWorkOrderUpdate(
      created.id,
      { description: 'Desmontaje completado', observation: 'Sin novedades', progress: 55 },
      supervisorCtx,
    )
    expect(update.progress).toBe(55)

    const finished = await transitionWorkOrder(created.id, 'finalizada', {}, adminCtx)
    expect(finished.status).toBe('finalizada')
    expect(finished.progress).toBe(100)

    await expect(transitionWorkOrder(created.id, 'cerrada', {}, adminCtx)).rejects.toThrow(/cierre requiere/i)

    const closed = await transitionWorkOrder(
      created.id,
      'cerrada',
      { close_notes: 'Trabajo realizado y verificado', close_result: 'Conforme' },
      adminCtx,
    )
    expect(closed.status).toBe('cerrada')
    expect(closed.close_notes).toBe('Trabajo realizado y verificado')

    await expect(
      transitionWorkOrder(created.id, 'finalizada', { reopen_reason: 'Retrabajo' }, supervisorCtx),
    ).rejects.toThrow(/administrador/i)

    const reopened = await transitionWorkOrder(
      created.id,
      'finalizada',
      { reopen_reason: 'Retrabajo solicitado por cliente' },
      adminCtx,
    )
    expect(reopened.status).toBe('finalizada')
    expect(reopened.reopened_at).not.toBeNull()
    expect(reopened.closed_at).toBeNull()

    const history = await listWorkOrderStatusHistory(created.id)
    expect(history.length).toBeGreaterThanOrEqual(7)
    expect((await getWorkOrder(created.id))?.status).toBe('finalizada')
  })

  it('exige motivo al cancelar y bloquea transiciones inválidas', async () => {
    const created = await createOrder()
    await expect(transitionWorkOrder(created.id, 'asignada', {}, adminCtx)).rejects.toThrow(/no permitida/i)
    await expect(transitionWorkOrder(created.id, 'cancelada', {}, adminCtx)).rejects.toThrow(/motivo/i)

    const cancelled = await transitionWorkOrder(
      created.id,
      'cancelada',
      { cancellation_reason: 'Duplicada' },
      adminCtx,
    )
    expect(cancelled.status).toBe('cancelada')
    expect(cancelled.cancellation_reason).toBe('Duplicada')
    await expect(transitionWorkOrder(created.id, 'borrador', {}, adminCtx)).rejects.toThrow(/no permitida/i)
  })

  it('sincroniza trabajadores y define responsable principal', async () => {
    const created = await createOrder()
    const workers = await syncWorkOrderWorkers(
      created.id,
      [
        { user_id: 'demo-supervisor', user_name: 'Diego Fuentes', is_lead: false },
        { user_id: 'demo-operador', user_name: 'Matías Silva', is_lead: true },
      ],
      adminCtx,
    )
    expect(workers).toHaveLength(2)
    expect(workers.find((w) => w.is_lead)?.user_id).toBe('demo-operador')

    const order = await getWorkOrder(created.id)
    expect(order?.assigned_to).toBe('demo-operador')
    expect((await listWorkOrderWorkers(created.id)).length).toBe(2)
    expect((await listActiveWorkOrderWorkers()).some((w) => w.work_order_id === created.id)).toBe(true)

    const remaining = await syncWorkOrderWorkers(
      created.id,
      [{ user_id: 'demo-supervisor', user_name: 'Diego Fuentes', is_lead: true }],
      adminCtx,
    )
    expect(remaining).toHaveLength(1)
    expect((await getWorkOrder(created.id))?.assigned_to).toBe('demo-supervisor')
  })

  it('registra y elimina materiales y archivos con historial de actividad', async () => {
    const created = await createOrder()
    const material = await addWorkOrderMaterial(
      created.id,
      { name: 'Pernos', quantity: 12, unit: 'unidad', observations: 'Grado 8' },
      adminCtx,
    )
    expect((await listWorkOrderMaterials(created.id))[0].name).toBe('Pernos')
    await deleteWorkOrderMaterial(material, adminCtx)
    expect(await listWorkOrderMaterials(created.id)).toHaveLength(0)

    const file = new File(['contenido'], 'evidencia.png', { type: 'image/png' })
    const uploaded = await uploadWorkOrderFile(created.id, file, 'evidencia', adminCtx)
    expect(uploaded.file_name).toBe('evidencia.png')
    expect(uploaded.signed_url).toBeTruthy()

    const files = await listWorkOrderFiles(created.id)
    expect(files).toHaveLength(1)
    await deleteWorkOrderFile(uploaded, adminCtx)
    expect(await listWorkOrderFiles(created.id)).toHaveLength(0)

    const activity = await listWorkOrderActivity(created.id)
    expect(activity.some((a) => a.action === 'material')).toBe(true)
    expect(activity.some((a) => a.action === 'archivo')).toBe(true)
    expect(await listWorkOrderUpdates(created.id)).toHaveLength(0)
  })
})
