import type { Role, WorkOrder, WorkOrderStatus } from '@/types'
import { validateTransition, type TransitionCheckInput } from '@/lib/work-orders'
import { WorkOrderServiceError } from '../services/errors'
import type { TransitionOptions } from '@/lib/db'

export {
  canTransition,
  filterAllowedTransitions,
  getValidTransitions,
  normalizeLegacyStatus,
  statusLabel,
  validateTransition,
} from '@/lib/work-orders'

const STAFF_ONLY: WorkOrderStatus[] = ['borrador', 'pendiente_aprobacion', 'aprobada', 'asignada', 'cancelada']
const EXECUTION_ONLY: WorkOrderStatus[] = ['en_ejecucion', 'en_espera', 'finalizada', 'cerrada']

export interface TransitionActor {
  role?: Role
  isAssigned: boolean
}

export function assertTransitionAllowed(
  order: Pick<WorkOrder, 'status' | 'assigned_to'>,
  to: WorkOrderStatus,
  options: TransitionOptions,
  actor: TransitionActor,
  hasAssignee: boolean,
): void {
  const isStaff = actor.role === 'admin' || actor.role === 'supervisor'
  if (STAFF_ONLY.includes(to) && !isStaff) {
    throw new WorkOrderServiceError(
      'Solo administradores y supervisores pueden aprobar, asignar o cancelar',
      'validar transición',
    )
  }
  if (EXECUTION_ONLY.includes(to) && !isStaff && !actor.isAssigned) {
    throw new WorkOrderServiceError(
      'No tienes permisos para ejecutar o cerrar esta orden',
      'validar transición',
    )
  }

  const input: TransitionCheckInput = {
    from: order.status,
    to,
    hasAssignee,
    closeNotes: options.close_notes,
    cancellationReason: options.cancellation_reason,
    reopenReason: options.reopen_reason,
    isAdmin: actor.role === 'admin',
  }
  const check = validateTransition(input)
  if (!check.ok) {
    throw new WorkOrderServiceError(check.error ?? 'Transición no permitida', 'validar transición')
  }
}
