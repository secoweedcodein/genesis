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

export type WorkOrderStatus =
  | 'borrador'
  | 'pendiente_aprobacion'
  | 'aprobada'
  | 'asignada'
  | 'en_ejecucion'
  | 'en_espera'
  | 'finalizada'
  | 'cerrada'
  | 'cancelada'
export type Priority = 'baja' | 'media' | 'alta' | 'urgente'
export type WorkOrderFileCategory = 'evidencia' | 'documento' | 'informe' | 'otro'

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
  work_type: string | null
  status: WorkOrderStatus
  priority: Priority
  client: string
  location: string
  assigned_to: string | null
  assigned_to_name?: string | null
  requested_by: string
  reception_date: string | null
  delivery_date: string | null
  scheduled_date: string | null
  start_date: string | null
  started_at: string | null
  finished_at: string | null
  progress: number
  vehicle_id: string | null
  vehicle_label?: string | null
  machine_id: string | null
  machine_label?: string | null
  observations: string
  reception: WorkOrderReception
  items: WorkOrderItem[]
  signature_url: string | null
  approved_at?: string | null
  approved_by?: string | null
  closed_at?: string | null
  closed_by?: string | null
  close_notes?: string | null
  close_result?: string | null
  reopened_at?: string | null
  reopened_by?: string | null
  reopen_reason?: string | null
  cancelled_at?: string | null
  cancelled_by?: string | null
  cancellation_reason?: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface WorkOrderWorker {
  id: string
  work_order_id: string
  user_id: string | null
  user_name: string
  is_lead: boolean
  assigned_by: string | null
  assigned_by_name: string
  assigned_at: string
  removed_at: string | null
  removed_by: string | null
  removed_by_name: string
}

export interface WorkOrderStatusHistory {
  id: string
  work_order_id: string
  from_status: WorkOrderStatus | null
  to_status: WorkOrderStatus
  changed_by: string | null
  changed_by_name: string
  observation: string
  created_at: string
}

export interface WorkOrderUpdateEntry {
  id: string
  work_order_id: string
  description: string
  observation: string
  progress: number
  status: WorkOrderStatus
  user_id: string | null
  user_name: string
  created_at: string
}

export interface WorkOrderMaterial {
  id: string
  work_order_id: string
  name: string
  description: string
  quantity: number
  unit: string
  observations: string
  inventory_item_id: string | null
  registered_by: string | null
  registered_by_name: string
  created_at: string
}

export interface WorkOrderFile {
  id: string
  work_order_id: string
  file_name: string
  storage_path: string
  file_size: number
  mime_type: string
  category: WorkOrderFileCategory
  uploaded_by: string | null
  uploaded_by_name: string
  created_at: string
  signed_url?: string | null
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
  dedupe_key?: string | null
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
