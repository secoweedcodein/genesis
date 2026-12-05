import { describe, expect, it } from 'vitest'
import {
  canTransition,
  computeWorkOrderIndicators,
  getValidTransitions,
  nextProgressSuggestion,
  normalizeProgressForStatus,
  validateProgressForStatus,
  validateTransition,
  validateWorkOrderFile,
} from '@/lib/work-orders'
import { WORK_ORDER_FILE_MAX_BYTES } from '@/lib/constants'
import type { WorkOrder } from '@/types'

function order(partial: Partial<WorkOrder>): WorkOrder {
  return {
    id: 'wo-test',
    code: 'OT-2026-999',
    title: 'Test',
    description: '',
    work_type: 'general',
    status: 'borrador',
    priority: 'media',
    client: 'Cliente',
    location: '',
    assigned_to: null,
    requested_by: 'Solicitante',
    reception_date: null,
    delivery_date: null,
    scheduled_date: null,
    start_date: null,
    started_at: null,
    finished_at: null,
    progress: 0,
    vehicle_id: null,
    machine_id: null,
    observations: '',
    reception: { received_by: '', guide_number: '', date: '' },
    items: [],
    signature_url: null,
    created_by: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

describe('ciclo de vida de OT', () => {
  it('expone transiciones válidas del nuevo ciclo', () => {
    expect(getValidTransitions('borrador')).toEqual(['pendiente_aprobacion', 'aprobada', 'cancelada'])
    expect(getValidTransitions('en_ejecucion')).toEqual(['en_espera', 'finalizada', 'cancelada'])
    expect(canTransition('cerrada', 'finalizada')).toBe(true)
    expect(canTransition('cancelada', 'borrador')).toBe(false)
  })

  it('normaliza el progreso según el estado', () => {
    expect(normalizeProgressForStatus('aprobada', 75)).toBe(0)
    expect(normalizeProgressForStatus('en_ejecucion', 0)).toBe(1)
    expect(normalizeProgressForStatus('en_ejecucion', 150)).toBe(99)
    expect(normalizeProgressForStatus('finalizada', 30)).toBe(100)
    expect(normalizeProgressForStatus('cancelada', 30)).toBe(30)
  })

  it('valida rangos de progreso durante ejecución y cierre', () => {
    expect(validateProgressForStatus('en_ejecucion', 50).ok).toBe(true)
    expect(validateProgressForStatus('en_ejecucion', 100).ok).toBe(false)
    expect(validateProgressForStatus('finalizada', 99).ok).toBe(false)
    expect(validateProgressForStatus('finalizada', 100).ok).toBe(true)
  })

  it('sugiere el siguiente avance sin superar 99%', () => {
    expect(nextProgressSuggestion('en_ejecucion', 0)).toBe(10)
    expect(nextProgressSuggestion('en_ejecucion', 95)).toBe(99)
    expect(nextProgressSuggestion('en_espera', 50)).toBe(50)
  })

  it('exige asignación, motivo de cancelación y notas de cierre', () => {
    expect(
      validateTransition({ from: 'aprobada', to: 'asignada', hasAssignee: false }).ok,
    ).toBe(false)
    expect(
      validateTransition({ from: 'en_ejecucion', to: 'cancelada', hasAssignee: true }).ok,
    ).toBe(false)
    expect(
      validateTransition({
        from: 'finalizada',
        to: 'cerrada',
        hasAssignee: true,
        closeNotes: 'Trabajo terminado',
      }).ok,
    ).toBe(true)
  })

  it('solo permite reapertura de cerrada a finalizada por admin con motivo', () => {
    expect(
      validateTransition({
        from: 'cerrada',
        to: 'finalizada',
        hasAssignee: true,
        reopenReason: 'Retrabajo',
        isAdmin: false,
      }).ok,
    ).toBe(false)
    expect(
      validateTransition({
        from: 'cerrada',
        to: 'finalizada',
        hasAssignee: true,
        reopenReason: 'Retrabajo',
        isAdmin: true,
      }).ok,
    ).toBe(true)
  })

  it('calcula indicadores con estados nuevos', () => {
    const indicators = computeWorkOrderIndicators([
      order({ status: 'borrador' }),
      order({ status: 'en_ejecucion' }),
      order({ status: 'en_espera' }),
      order({ status: 'finalizada' }),
      order({ status: 'cerrada' }),
      order({ status: 'cancelada' }),
      order({ status: 'asignada', delivery_date: '2020-01-01' }),
    ])
    expect(indicators.total).toBe(7)
    expect(indicators.pending).toBe(2)
    expect(indicators.inProgress).toBe(1)
    expect(indicators.paused).toBe(1)
    expect(indicators.finished).toBe(1)
    expect(indicators.closed).toBe(1)
    expect(indicators.cancelled).toBe(1)
    expect(indicators.overdue).toBe(1)
  })
})

describe('validación de archivos de OT', () => {
  it('acepta imágenes y PDF dentro del límite', () => {
    expect(validateWorkOrderFile({ name: 'evidencia.png', size: 1024, type: 'image/png' }).ok).toBe(true)
    expect(validateWorkOrderFile({ name: 'informe.pdf', size: 1024, type: 'application/pdf' }).ok).toBe(true)
  })

  it('rechaza vacíos, formatos no permitidos y exceso de tamaño', () => {
    expect(validateWorkOrderFile({ name: 'x.exe', size: 10, type: 'application/x-msdownload' }).ok).toBe(false)
    expect(validateWorkOrderFile({ name: '', size: 10, type: 'image/png' }).ok).toBe(false)
    expect(validateWorkOrderFile({ name: 'x.png', size: 0, type: 'image/png' }).ok).toBe(false)
    expect(
      validateWorkOrderFile({ name: 'grande.png', size: WORK_ORDER_FILE_MAX_BYTES + 1, type: 'image/png' }).ok,
    ).toBe(false)
  })
})
