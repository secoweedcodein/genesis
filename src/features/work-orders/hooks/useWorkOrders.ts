import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/hooks/useAuth'
import type { ActivityContext } from '@/lib/db'
import type { WorkOrder, WorkOrderFile, WorkOrderStatus } from '@/types'
import type {
  AssignWorkersInput,
  CreateWorkOrderInput,
  SaveWorkOrderInput,
  TransitionWorkOrderInput,
  UpdateWorkOrderInput,
  WorkOrderListParams,
  WorkOrderMaterialInput,
  WorkOrderMaterialUpdate,
  WorkOrderProgressInput,
} from '../types/workOrders.types'
import {
  addWorkOrderProgress,
  addWorkOrderMaterialRecord,
  createWorkOrder,
  deleteWorkOrder,
  deleteWorkOrderAttachment,
  deleteWorkOrderMaterialRecord,
  designateWorkOrderLead,
  getWorkOrderAttachmentDownloadUrl,
  getWorkOrderByCode,
  getWorkOrderById,
  getWorkOrderMaterialSummary,
  getWorkOrderProgressSummary,
  getWorkOrderHistory,
  listActiveWorkerAssignments,
  listAssignmentHistory,
  listWorkOrderAssignments,
  listWorkOrderAttachmentRecords,
  listWorkOrderAudit,
  listWorkOrderMaterialRecords,
  listWorkOrderProgress,
  listWorkOrderStatusChanges,
  listWorkOrders,
  removeWorkOrderAssignment,
  saveWorkOrder,
  searchWorkOrders,
  setWorkOrderAssignments,
  transitionWorkOrder,
  updateWorkOrder,
  updateWorkOrderMaterialRecord,
  uploadWorkOrderAttachment,
} from '../services'
import { getWorkOrderPrintData } from '../services/workOrders.service'

export const workOrderKeys = {
  all: ['work-orders'] as const,
  search: (params: WorkOrderListParams) => ['work-orders', 'search', params] as const,
  detail: (id: string) => ['work-order', id] as const,
  workers: (id: string) => ['work-order-workers', id] as const,
  allWorkers: ['work-order-workers-all'] as const,
  assignmentHistory: (id: string) => ['work-order-workers', id, 'history'] as const,
  updates: (id: string) => ['work-order-updates', id] as const,
  progress: (id: string) => ['work-order-progress', id] as const,
  history: (id: string) => ['work-order-history', id] as const,
  statusHistory: (id: string) => ['work-order-status-history', id] as const,
  activity: (id: string) => ['work-order-activity', id] as const,
  materials: (id: string) => ['work-order-materials', id] as const,
  materialSummary: (id: string) => ['work-order-materials', id, 'summary'] as const,
  files: (id: string) => ['work-order-files', id] as const,
  print: (id: string) => ['work-order-print', id] as const,
} as const

function useActivityContext(): ActivityContext {
  const { user } = useAuth()
  return { user_id: user?.id ?? null, user_name: user?.full_name ?? 'Sistema' }
}

function invalidateOrderQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  id?: string,
) {
  queryClient.invalidateQueries({ queryKey: workOrderKeys.all })
  queryClient.invalidateQueries({ queryKey: ['activity'] })
  queryClient.invalidateQueries({ queryKey: ['notifications'] })
  queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  if (!id) return
  queryClient.invalidateQueries({ queryKey: workOrderKeys.detail(id) })
  queryClient.invalidateQueries({ queryKey: workOrderKeys.workers(id) })
  queryClient.invalidateQueries({ queryKey: workOrderKeys.updates(id) })
  queryClient.invalidateQueries({ queryKey: workOrderKeys.progress(id) })
  queryClient.invalidateQueries({ queryKey: workOrderKeys.history(id) })
  queryClient.invalidateQueries({ queryKey: workOrderKeys.statusHistory(id) })
  queryClient.invalidateQueries({ queryKey: workOrderKeys.activity(id) })
  queryClient.invalidateQueries({ queryKey: workOrderKeys.files(id) })
  queryClient.invalidateQueries({ queryKey: workOrderKeys.print(id) })
}

export function useWorkOrdersQuery() {
  return useQuery({ queryKey: workOrderKeys.all, queryFn: listWorkOrders })
}

export function useSearchWorkOrdersQuery(params: WorkOrderListParams) {
  return useQuery({
    queryKey: workOrderKeys.search(params),
    queryFn: () => searchWorkOrders(params),
    placeholderData: keepPreviousData,
  })
}

export function useWorkOrderQuery(id?: string) {
  return useQuery({
    queryKey: workOrderKeys.detail(id ?? ''),
    queryFn: () => getWorkOrderById(id!),
    enabled: !!id,
  })
}

export function useWorkOrderByCodeQuery(code?: string) {
  return useQuery({
    queryKey: [...workOrderKeys.all, 'code', code ?? ''] as const,
    queryFn: () => getWorkOrderByCode(code!),
    enabled: !!code,
  })
}

export function useCreateWorkOrderMutation() {
  const queryClient = useQueryClient()
  const ctx = useActivityContext()
  return useMutation({
    mutationFn: (input: CreateWorkOrderInput) => createWorkOrder(input, ctx),
    onSuccess: (order) => {
      invalidateOrderQueries(queryClient, order.id)
    },
  })
}

export function useUpdateWorkOrderMutation() {
  const queryClient = useQueryClient()
  const ctx = useActivityContext()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateWorkOrderInput }) => updateWorkOrder(id, input, ctx),
    onSuccess: (order) => {
      invalidateOrderQueries(queryClient, order.id)
    },
  })
}

export function useSaveWorkOrderMutation() {
  const queryClient = useQueryClient()
  const ctx = useActivityContext()
  return useMutation({
    mutationFn: (input: SaveWorkOrderInput) => saveWorkOrder(input, ctx),
    onSuccess: (order) => {
      invalidateOrderQueries(queryClient, order.id)
    },
  })
}

export function useTransitionWorkOrderMutation() {
  const queryClient = useQueryClient()
  const ctx = useActivityContext()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: TransitionWorkOrderInput }) =>
      transitionWorkOrder(id, input, ctx),
    onSuccess: (order) => {
      invalidateOrderQueries(queryClient, order.id)
    },
  })
}

export function useDeleteWorkOrderMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteWorkOrder(id),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: workOrderKeys.all })
      queryClient.invalidateQueries({ queryKey: workOrderKeys.detail(id) })
      queryClient.invalidateQueries({ queryKey: ['activity'] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}

export function useWorkOrderWorkersQuery(id?: string, includeRemoved = false) {
  return useQuery({
    queryKey: includeRemoved ? workOrderKeys.assignmentHistory(id ?? '') : workOrderKeys.workers(id ?? ''),
    queryFn: () => listWorkOrderAssignments(id!, includeRemoved),
    enabled: !!id,
  })
}

export function useActiveWorkOrderWorkersQuery() {
  return useQuery({
    queryKey: workOrderKeys.allWorkers,
    queryFn: listActiveWorkerAssignments,
  })
}

export function useAssignmentHistoryQuery(id?: string) {
  return useQuery({
    queryKey: workOrderKeys.assignmentHistory(id ?? ''),
    queryFn: () => listAssignmentHistory(id!),
    enabled: !!id,
  })
}

export function useSetWorkOrderAssignmentsMutation(id: string) {
  const queryClient = useQueryClient()
  const ctx = useActivityContext()
  return useMutation({
    mutationFn: (workers: AssignWorkersInput) => setWorkOrderAssignments(id, workers, ctx),
    onSuccess: () => {
      invalidateOrderQueries(queryClient, id)
      queryClient.invalidateQueries({ queryKey: workOrderKeys.allWorkers })
    },
  })
}

export function useRemoveWorkOrderAssignmentMutation(id: string) {
  const queryClient = useQueryClient()
  const ctx = useActivityContext()
  return useMutation({
    mutationFn: (userId: string) => removeWorkOrderAssignment(id, userId, ctx),
    onSuccess: () => {
      invalidateOrderQueries(queryClient, id)
      queryClient.invalidateQueries({ queryKey: workOrderKeys.allWorkers })
    },
  })
}

export function useDesignateWorkOrderLeadMutation(id: string) {
  const queryClient = useQueryClient()
  const ctx = useActivityContext()
  return useMutation({
    mutationFn: (userId: string) => designateWorkOrderLead(id, userId, ctx),
    onSuccess: () => {
      invalidateOrderQueries(queryClient, id)
      queryClient.invalidateQueries({ queryKey: workOrderKeys.allWorkers })
    },
  })
}

export function useWorkOrderProgressQuery(id?: string) {
  return useQuery({
    queryKey: workOrderKeys.updates(id ?? ''),
    queryFn: () => listWorkOrderProgress(id!),
    enabled: !!id,
  })
}

export function useWorkOrderProgressSummaryQuery(id?: string) {
  return useQuery({
    queryKey: workOrderKeys.progress(id ?? ''),
    queryFn: () => getWorkOrderProgressSummary(id!),
    enabled: !!id,
  })
}

export function useAddWorkOrderProgressMutation(id: string) {
  const queryClient = useQueryClient()
  const ctx = useActivityContext()
  return useMutation({
    mutationFn: (input: WorkOrderProgressInput) => addWorkOrderProgress(id, input, ctx),
    onSuccess: () => {
      invalidateOrderQueries(queryClient, id)
    },
  })
}

export function useWorkOrderHistoryQuery(id?: string) {
  return useQuery({
    queryKey: workOrderKeys.history(id ?? ''),
    queryFn: () => getWorkOrderHistory(id!),
    enabled: !!id,
  })
}

export function useWorkOrderStatusHistoryQuery(id?: string) {
  return useQuery({
    queryKey: workOrderKeys.statusHistory(id ?? ''),
    queryFn: () => listWorkOrderStatusChanges(id!),
    enabled: !!id,
  })
}

export function useWorkOrderActivityQuery(id?: string, limit = 100) {
  return useQuery({
    queryKey: [...workOrderKeys.activity(id ?? ''), limit] as const,
    queryFn: () => listWorkOrderAudit(id!, limit),
    enabled: !!id,
  })
}

export function useWorkOrderMaterialsQuery(id?: string) {
  return useQuery({
    queryKey: workOrderKeys.materials(id ?? ''),
    queryFn: () => listWorkOrderMaterialRecords(id!),
    enabled: !!id,
  })
}

export function useWorkOrderMaterialSummaryQuery(id?: string) {
  return useQuery({
    queryKey: workOrderKeys.materialSummary(id ?? ''),
    queryFn: () => getWorkOrderMaterialSummary(id!),
    enabled: !!id,
  })
}

export function useAddWorkOrderMaterialMutation(id: string) {
  const queryClient = useQueryClient()
  const ctx = useActivityContext()
  return useMutation({
    mutationFn: (input: WorkOrderMaterialInput) => addWorkOrderMaterialRecord(id, input, ctx),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: workOrderKeys.materials(id) })
      queryClient.invalidateQueries({ queryKey: workOrderKeys.materialSummary(id) })
      queryClient.invalidateQueries({ queryKey: ['activity'] })
    },
  })
}

export function useUpdateWorkOrderMaterialMutation(id: string) {
  const queryClient = useQueryClient()
  const ctx = useActivityContext()
  return useMutation({
    mutationFn: ({ materialId, input }: { materialId: string; input: WorkOrderMaterialUpdate }) =>
      updateWorkOrderMaterialRecord(id, materialId, input, ctx),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: workOrderKeys.materials(id) })
      queryClient.invalidateQueries({ queryKey: workOrderKeys.materialSummary(id) })
      queryClient.invalidateQueries({ queryKey: ['activity'] })
    },
  })
}

export function useDeleteWorkOrderMaterialMutation(id: string) {
  const queryClient = useQueryClient()
  const ctx = useActivityContext()
  return useMutation({
    mutationFn: (materialId: string) => deleteWorkOrderMaterialRecord(id, materialId, ctx),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: workOrderKeys.materials(id) })
      queryClient.invalidateQueries({ queryKey: workOrderKeys.materialSummary(id) })
      queryClient.invalidateQueries({ queryKey: ['activity'] })
    },
  })
}

export function useWorkOrderFilesQuery(id?: string) {
  return useQuery({
    queryKey: workOrderKeys.files(id ?? ''),
    queryFn: () => listWorkOrderAttachmentRecords(id!),
    enabled: !!id,
  })
}

export function useUploadWorkOrderAttachmentMutation(id: string) {
  const queryClient = useQueryClient()
  const ctx = useActivityContext()
  return useMutation({
    mutationFn: ({ file, category }: { file: File; category: WorkOrderFile['category'] }) =>
      uploadWorkOrderAttachment(id, { file, category }, ctx),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: workOrderKeys.files(id) })
      queryClient.invalidateQueries({ queryKey: ['activity'] })
    },
  })
}

export function useDeleteWorkOrderAttachmentMutation(id: string) {
  const queryClient = useQueryClient()
  const ctx = useActivityContext()
  return useMutation({
    mutationFn: (fileId: string) => deleteWorkOrderAttachment(id, fileId, ctx),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: workOrderKeys.files(id) })
      queryClient.invalidateQueries({ queryKey: ['activity'] })
    },
  })
}

export function useWorkOrderAttachmentDownloadUrl() {
  return useMutation({
    mutationFn: (file: WorkOrderFile) => getWorkOrderAttachmentDownloadUrl(file),
  })
}

export function useWorkOrderPrintDataQuery(id?: string) {
  return useQuery({
    queryKey: workOrderKeys.print(id ?? ''),
    queryFn: () => getWorkOrderPrintData(id!),
    enabled: !!id,
  })
}

export function useWorkOrderIndicatorsQuery() {
  return useQuery({
    queryKey: workOrderKeys.all,
    queryFn: listWorkOrders,
    select: (orders: WorkOrder[]) => orders,
  })
}

export type { WorkOrder, WorkOrderStatus }
