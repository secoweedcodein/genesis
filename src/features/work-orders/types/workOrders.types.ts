import type { ActivityContext, TransitionOptions, WorkOrderPayload, WorkerAssignmentInput } from '@/lib/db'
import type {
  Priority,
  WorkOrder,
  WorkOrderFile,
  WorkOrderFileCategory,
  WorkOrderMaterial,
  WorkOrderStatus,
  WorkOrderStatusHistory,
  WorkOrderUpdateEntry,
  WorkOrderWorker,
} from '@/types'

export type WorkOrderSortField =
  | 'code'
  | 'title'
  | 'status'
  | 'priority'
  | 'assigned_to'
  | 'scheduled_date'
  | 'delivery_date'
  | 'created_at'
  | 'updated_at'
  | 'finished_at'
  | 'progress'

export interface WorkOrderSort {
  field: WorkOrderSortField
  direction: 'asc' | 'desc'
}

export interface WorkOrderFilters {
  search?: string
  status?: WorkOrderStatus | WorkOrderStatus[]
  priority?: Priority | Priority[]
  assigned_to?: string
  worker_id?: string
  vehicle_id?: string
  machine_id?: string
  work_type?: string
  created_from?: string
  created_to?: string
  scheduled_from?: string
  scheduled_to?: string
  delivery_from?: string
  delivery_to?: string
  finished_from?: string
  finished_to?: string
  overdue?: boolean
}

export interface WorkOrderListParams {
  filters?: WorkOrderFilters
  sort?: WorkOrderSort
  page?: number
  pageSize?: number
}

export interface PaginatedWorkOrders {
  data: WorkOrder[]
  count: number
  page: number
  pageSize: number
  pageCount: number
}

export type CreateWorkOrderInput = WorkOrderPayload

export type UpdateWorkOrderInput = Partial<WorkOrderPayload>

export interface TransitionWorkOrderInput extends TransitionOptions {
  to_status: WorkOrderStatus
}

export type AssignWorkersInput = WorkerAssignmentInput[]

export interface SaveWorkOrderInput {
  id?: string
  values: WorkOrderPayload
  workers?: Array<Pick<WorkerAssignmentInput, 'user_id' | 'is_lead'>>
  signature?: string | null
}

export interface WorkOrderProgressInput {
  description: string
  observation?: string
  progress: number
}

export interface WorkOrderMaterialInput {
  name: string
  description?: string
  quantity: number
  unit: string
  observations?: string
}

export type WorkOrderMaterialUpdate = Partial<WorkOrderMaterialInput>

export interface WorkOrderFileUploadInput {
  file: File
  category: WorkOrderFileCategory
}

export interface WorkOrderPrintData {
  workers: WorkOrderWorker[]
  updates: WorkOrderUpdateEntry[]
  materials: WorkOrderMaterial[]
  files: WorkOrderFile[]
  history: WorkOrderStatusHistory[]
}

export interface WorkOrderProgressSummary {
  progress: number
  status: WorkOrderStatus
  lastUpdate: WorkOrderUpdateEntry | null
}

export interface WorkOrderMaterialSummary {
  total: number
  byUnit: Record<string, number>
}

export type {
  ActivityContext,
  TransitionOptions,
  WorkOrder,
  WorkerAssignmentInput,
  WorkOrderFile,
  WorkOrderMaterial,
  WorkOrderPayload,
  WorkOrderStatus,
  WorkOrderStatusHistory,
  WorkOrderUpdateEntry,
  WorkOrderWorker,
}
