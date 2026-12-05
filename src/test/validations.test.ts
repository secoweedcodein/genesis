import { describe, it, expect } from 'vitest'
import {
  workOrderSchema,
  vehicleSchema,
  loginSchema,
  checklistMetaSchema,
  machineAssignmentSchema,
} from '@/lib/validations'

const validItems = Array.from({ length: 15 }, (_, i) => ({
  id: `item-${i + 1}`,
  description: '',
  cost_center: '',
  reference: '',
}))

describe('validaciones', () => {
  it('loginSchema rechaza correos inválidos y claves cortas', () => {
    const bad = loginSchema.safeParse({ email: 'no-es-correo', password: '12' })
    expect(bad.success).toBe(false)
    expect(loginSchema.safeParse({ email: 'a@b.cl', password: 'genesis123' }).success).toBe(true)
  })

  it('workOrderSchema exige título, cliente, solicitante y 15 ítems', () => {
    const base = {
      title: 'Montaje nave',
      client: 'Minera',
      requested_by: 'Camila',
      priority: 'alta',
      status: 'pendiente_aprobacion',
      reception_date: '2026-01-01',
      delivery_date: '2026-01-10',
      reception: { received_by: '', guide_number: '', date: '' },
      items: validItems,
    }
    expect(workOrderSchema.safeParse(base).success).toBe(true)
    expect(workOrderSchema.safeParse({ ...base, title: 'a' }).success).toBe(false)
    expect(workOrderSchema.safeParse({ ...base, items: validItems.slice(0, 14) }).success).toBe(false)
  })

  it('machineAssignmentSchema exige solicitante, fecha y 15 filas', () => {
    const base = {
      requested_by: 'Camila Rojas',
      delivery_date: '2026-01-10',
      items: validItems,
      reception: { received_by: '', guide_number: '', date: '' },
    }
    expect(machineAssignmentSchema.safeParse(base).success).toBe(true)
    expect(machineAssignmentSchema.safeParse({ ...base, items: validItems.slice(0, 14) }).success).toBe(false)
  })

  it('vehicleSchema convierte números y valida estado', () => {
    const parsed = vehicleSchema.safeParse({
      plate: 'ABCD12',
      brand: 'Toyota',
      model: 'Hilux',
      year: '2022',
      kms: '1000',
      status: 'operativo',
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.kms).toBe(1000)
      expect(parsed.data.year).toBe(2022)
    }
    expect(
      vehicleSchema.safeParse({ plate: 'ABCD12', brand: 'x', model: 'y', kms: 0, status: 'invalido' }).success,
    ).toBe(false)
  })

  it('checklistMetaSchema exige datos de realización', () => {
    expect(
      checklistMetaSchema.safeParse({
        performed_by: 'Matías Silva',
        performed_cargo: 'Operador',
        area: 'Terreno',
        performed_at: '2026-01-01',
      }).success,
    ).toBe(true)
    expect(checklistMetaSchema.safeParse({ performed_by: 'M' }).success).toBe(false)
  })
})
