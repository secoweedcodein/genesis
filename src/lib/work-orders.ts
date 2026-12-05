import { WORK_ORDER_STATUS, WORK_ORDER_TRANSITIONS, WORK_ORDER_FILE_MAX_BYTES, WORK_ORDER_FILE_MIME_TYPES } from './constants'
import type { WorkOrder, WorkOrderStatus } from '@/types'

export const CLOSED_WORK_ORDER_STATUSES: WorkOrderStatus[] = ['finalizada', 'cerrada', 'cancelada']
export const WORKING_WORK_ORDER_STATUSES: WorkOrderStatus[] = ['en_ejecucion', 'en_espera']

const LEGACY_STATUS_MAP: Record<string, WorkOrderStatus> = {
  pendiente: 'pendiente_aprobacion',
  en_progreso: 'en_ejecucion',
  en_revision: 'en_espera',
  completada: 'finalizada',
}

export function normalizeLegacyStatus(status: string): WorkOrderStatus {
  return LEGACY_STATUS_MAP[status] ?? (status as WorkOrderStatus)
}

export function getValidTransitions(status: WorkOrderStatus): WorkOrderStatus[] {
  return WORK_ORDER_TRANSITIONS[status] ?? []
}

export function canTransition(from: WorkOrderStatus, to: WorkOrderStatus): boolean {
  return getValidTransitions(from).includes(to)
}

const STAFF_ONLY_TRANSITIONS: WorkOrderStatus[] = [
  'borrador',
  'pendiente_aprobacion',
  'aprobada',
  'asignada',
  'cancelada',
]
const EXECUTION_TRANSITIONS: WorkOrderStatus[] = ['en_ejecucion', 'en_espera', 'finalizada', 'cerrada']

export function filterAllowedTransitions(
  status: WorkOrderStatus,
  permissions: { canApprove: boolean; canExecute: boolean },
): WorkOrderStatus[] {
  return getValidTransitions(status).filter((to) => {
    if (STAFF_ONLY_TRANSITIONS.includes(to)) return permissions.canApprove
    if (EXECUTION_TRANSITIONS.includes(to)) return permissions.canApprove || permissions.canExecute
    return true
  })
}

export function statusLabel(status: WorkOrderStatus): string {
  return WORK_ORDER_STATUS[status]?.label ?? status
}

export function isClosedStatus(status: WorkOrderStatus): boolean {
  return CLOSED_WORK_ORDER_STATUSES.includes(status)
}

export function isWorkingStatus(status: WorkOrderStatus): boolean {
  return WORKING_WORK_ORDER_STATUSES.includes(status)
}

export function normalizeProgressForStatus(status: WorkOrderStatus, progress: number): number {
  const value = Number.isFinite(progress) ? Math.round(progress) : 0
  if (['borrador', 'pendiente_aprobacion', 'aprobada', 'asignada'].includes(status)) return 0
  if (['finalizada', 'cerrada'].includes(status)) return 100
  if (isWorkingStatus(status)) return Math.min(99, Math.max(1, value))
  return Math.max(0, Math.min(100, value))
}

export function validateProgressForStatus(
  status: WorkOrderStatus,
  progress: number,
): { ok: boolean; error?: string; value: number } {
  const value = Number(progress)
  if (!Number.isFinite(value)) return { ok: false, error: 'El progreso debe ser numérico', value: 0 }
  if (isWorkingStatus(status) && (value < 0 || value > 99)) {
    return { ok: false, error: 'Durante la ejecución el progreso debe estar entre 1 y 99%', value }
  }
  if (['finalizada', 'cerrada'].includes(status) && value !== 100) {
    return { ok: false, error: 'Una orden finalizada debe estar al 100%', value }
  }
  return { ok: true, value: normalizeProgressForStatus(status, value) }
}

export interface TransitionCheckInput {
  from: WorkOrderStatus
  to: WorkOrderStatus
  hasAssignee: boolean
  closeNotes?: string
  cancellationReason?: string
  reopenReason?: string
  isAdmin?: boolean
}

export function validateTransition(input: TransitionCheckInput): { ok: boolean; error?: string } {
  const { from, to } = input
  if (from === to) return { ok: false, error: 'La orden ya se encuentra en ese estado' }
  if (!canTransition(from, to)) {
    return { ok: false, error: `Transición no permitida: ${statusLabel(from)} → ${statusLabel(to)}` }
  }
  if (['asignada', 'en_ejecucion'].includes(to) && !input.hasAssignee) {
    return { ok: false, error: 'Debes asignar un responsable o trabajador antes de continuar' }
  }
  if (to === 'cancelada' && !(input.cancellationReason ?? '').trim()) {
    return { ok: false, error: 'Debes indicar el motivo de cancelación' }
  }
  if (to === 'cerrada') {
    if (!(input.closeNotes ?? '').trim()) {
      return { ok: false, error: 'El cierre requiere la descripción del trabajo realizado' }
    }
  }
  if (from === 'cerrada' && to === 'finalizada') {
    if (!input.isAdmin) return { ok: false, error: 'Solo un administrador puede reabrir una orden cerrada' }
    if (!(input.reopenReason ?? '').trim()) return { ok: false, error: 'Debes indicar el motivo de reapertura' }
  }
  return { ok: true }
}

export function validateWorkOrderFile(file: { name: string; size: number; type: string }): {
  ok: boolean
  error?: string
} {
  if (!file.name) return { ok: false, error: 'Selecciona un archivo válido' }
  if (file.size <= 0) return { ok: false, error: 'El archivo está vacío' }
  if (file.size > WORK_ORDER_FILE_MAX_BYTES) {
    return { ok: false, error: 'El archivo supera el máximo de 10 MB' }
  }
  if (file.type && !WORK_ORDER_FILE_MIME_TYPES.includes(file.type)) {
    return { ok: false, error: 'Formato de archivo no permitido' }
  }
  return { ok: true }
}

export function computeWorkOrderIndicators(orders: WorkOrder[]) {
  const pendingStatuses: WorkOrderStatus[] = ['borrador', 'pendiente_aprobacion', 'aprobada', 'asignada']
  return {
    total: orders.length,
    pending: orders.filter((o) => pendingStatuses.includes(o.status)).length,
    inProgress: orders.filter((o) => o.status === 'en_ejecucion').length,
    paused: orders.filter((o) => o.status === 'en_espera').length,
    finished: orders.filter((o) => o.status === 'finalizada').length,
    closed: orders.filter((o) => o.status === 'cerrada').length,
    cancelled: orders.filter((o) => o.status === 'cancelada').length,
    overdue: orders.filter(
      (o) =>
        !!o.delivery_date &&
        o.delivery_date < new Date().toISOString().slice(0, 10) &&
        !isClosedStatus(o.status),
    ).length,
  }
}

export function nextProgressSuggestion(status: WorkOrderStatus, current: number): number {
  if (status === 'en_ejecucion') return Math.min(99, Math.max(1, current + 10))
  return current
}
