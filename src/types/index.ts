export type Role = 'admin' | 'supervisor' | 'operador' | 'bodega'

export interface Profile {
  id: string
  full_name: string
  email: string
  role: Role
  cargo: string | null
  area: string | null
  phone: string | null
  active: boolean
  created_at: string
}

export type WorkOrderStatus = 'pendiente' | 'en_progreso' | 'en_revision' | 'completada' | 'cancelada'
export type Priority = 'baja' | 'media' | 'alta' | 'urgente'

export interface WorkOrderItem {
  id: string
  description: string
  cost_center: string
  reference: string
}

export interface WorkOrderReception {
  received_by: string
  guide_number: string
  date: string
}

export interface WorkOrder {
  id: string
  code: string
  title: string
  description: string
  status: WorkOrderStatus
  priority: Priority
  client: string
  location: string
  assigned_to: string | null
  assigned_to_name?: string | null
  requested_by: string
  reception_date: string
  delivery_date: string
  observations: string
  reception: WorkOrderReception
  items: WorkOrderItem[]
  signature_url: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type VehicleStatus = 'operativo' | 'en_chequeo' | 'en_mantencion' | 'fuera_servicio'

export interface Vehicle {
  id: string
  plate: string
  brand: string
  model: string
  year: number | null
  kms: number
  status: VehicleStatus
  assigned_to: string | null
  assigned_to_name?: string | null
  last_checklist_at: string | null
  created_at: string
}

export type MachineStatus = 'en_cargo' | 'operativa' | 'en_mantencion' | 'fuera_servicio'

export interface Machine {
  id: string
  code: string
  name: string
  brand: string | null
  model: string | null
  serial: string | null
  location: string | null
  status: MachineStatus
  assigned_to: string | null
  created_at: string
}

export interface MachineAssignmentReception {
  received_by: string
  guide_number: string
  date: string
}

export interface MachineAssignment {
  id: string
  machine_id: string | null
  requested_by: string
  delivery_date: string
  items: WorkOrderItem[]
  observations: string
  reception: MachineAssignmentReception
  signature_url: string | null
  created_by: string | null
  created_at: string
}

export type ChecklistType = 'vehiculo' | 'bodega' | 'conductor' | 'epp' | 'revision_tecnica' | 'grua_horquilla'
export type ChecklistStatus = 'pendiente' | 'completado' | 'aprobado' | 'rechazado'

export interface ChecklistAnswer {
  itemId: string
  value: string | boolean | null
  note?: string
}

export interface Checklist {
  id: string
  type: ChecklistType
  title: string
  status: ChecklistStatus
  vehicle_id: string | null
  work_order_id: string | null
  result: 'si' | 'no' | null
  data: Record<string, ChecklistAnswer[]>
  meta: Record<string, string>
  observations: string
  performed_by: string
  performed_cargo: string
  area: string
  performed_at: string
  signature_url: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  created_by: string | null
  created_at: string
}

export interface Notification {
  id: string
  user_id: string | null
  title: string
  message: string
  type: 'info' | 'success' | 'warning' | 'error'
  read: boolean
  link: string | null
  created_at: string
}

export interface ActivityLog {
  id: string
  entity_type: string
  entity_id: string
  action: string
  description: string
  user_id: string | null
  user_name: string
  created_at: string
}
