import { describe, it, expect } from 'vitest'
import { formatDate, initials, cn, dataUrlToBlob, slugify } from '@/lib/utils'

describe('utils', () => {
  it('cn combina clases y resuelve conflictos de tailwind', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4')
    expect(cn('text-sm', false && 'hidden', 'font-bold')).toBe('text-sm font-bold')
  })

  it('formatDate formatea fechas ISO y devuelve guion para valores vacíos', () => {
    expect(formatDate('2026-01-15')).toBe('15/01/2026')
    expect(formatDate(null)).toBe('—')
    expect(formatDate('')).toBe('—')
    expect(formatDate('no-es-fecha')).toBe('—')
  })

  it('initials obtiene hasta dos iniciales', () => {
    expect(initials('Camila Rojas')).toBe('CR')
    expect(initials('Matías')).toBe('M')
    expect(initials(null)).toBe('GM')
  })

  it('slugify normaliza acentos y espacios', () => {
    expect(slugify('Checklist Vehículo N° 1')).toBe('checklist-vehiculo-n-1')
  })

  it('dataUrlToBlob crea un blob con el tipo correcto', () => {
    const dataUrl = 'data:text/plain;base64,aG9sYQ=='
    const blob = dataUrlToBlob(dataUrl)
    expect(blob.type).toBe('text/plain')
    expect(blob.size).toBe(4)
  })
})
