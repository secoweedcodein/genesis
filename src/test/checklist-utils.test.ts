import { describe, it, expect } from 'vitest'
import {
  emptyAnswers,
  setAnswer,
  getAnswer,
  computeProgress,
} from '@/lib/checklist-utils'
import { CHECKLIST_TEMPLATES } from '@/lib/constants'

describe('checklist-utils', () => {
  it('emptyAnswers genera una entrada por cada ítem de la plantilla', () => {
    const state = emptyAnswers('vehiculo')
    const expected = CHECKLIST_TEMPLATES.vehiculo.sections.reduce((acc, s) => acc + s.items.length, 0)
    const actual = Object.values(state).reduce((acc, list) => acc + list.length, 0)
    expect(actual).toBe(expected)
    expect(state.motor_frenos).toHaveLength(7)
  })

  it('incluye el checklist C-013 con 10 revisiones y 5 elementos de EPP', () => {
    const state = emptyAnswers('grua_horquilla')
    expect(state.general).toHaveLength(10)
    expect(state.epp).toHaveLength(5)
    expect(computeProgress('grua_horquilla', state).total).toBe(15)
  })

  it('setAnswer crea y actualiza respuestas sin mutar el estado', () => {
    const state = emptyAnswers('bodega')
    const next = setAnswer(state, 'verificacion_general', 'orden_aseo', { value: 'SI' })
    expect(next).not.toBe(state)
    expect(getAnswer(next, 'verificacion_general', 'orden_aseo')?.value).toBe('SI')
    expect(getAnswer(state, 'verificacion_general', 'orden_aseo')?.value).toBeNull()

    const updated = setAnswer(next, 'verificacion_general', 'orden_aseo', { value: 'NO' })
    expect(getAnswer(updated, 'verificacion_general', 'orden_aseo')?.value).toBe('NO')
  })

  it('computeProgress cuenta respondidos, pendientes y fallas', () => {
    const state = emptyAnswers('epp')
    expect(computeProgress('epp', state)).toMatchObject({ total: 5, answered: 0, complete: false, percent: 0 })

    const withAnswers = setAnswer(
      setAnswer(setAnswer(state, 'epp', 'casco', { value: 'SI' }), 'epp', 'guantes', { value: 'NO' }),
      'epp',
      'antiparras',
      { value: 'SI' },
    )
    expect(computeProgress('epp', withAnswers)).toMatchObject({ answered: 3, issues: 1 })
  })

  it('marca completo cuando todos los ítems tienen respuesta', () => {
    let state = emptyAnswers('epp')
    for (const item of CHECKLIST_TEMPLATES.epp.sections[0].items) {
      state = setAnswer(state, 'epp', item.id, { value: 'SI' })
    }
    const progress = computeProgress('epp', state)
    expect(progress.complete).toBe(true)
    expect(progress.percent).toBe(100)
    expect(progress.issues).toBe(0)
  })
})
