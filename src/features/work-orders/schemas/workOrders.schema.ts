import { z } from 'zod'
import {
  workOrderCloseSchema,
  workOrderItemSchema,
  workOrderMaterialSchema,
  workOrderProgressSchema,
  workOrderSchema,
  workOrderStatusSchema,
  workOrderTransitionSchema,
} from '@/lib/validations'

const nullableId = z.string().min(1, 'Identificador inválido').nullable().optional()

const workOrderCreateBaseSchema = workOrderSchema
  .omit({ items: true })
  .extend({
    code: z.string().trim().min(1).optional(),
    assigned_to: nullableId,
    vehicle_id: nullableId,
    machine_id: nullableId,
    items: z.array(workOrderItemSchema).default([]),
    signature_url: z.string().nullable().optional(),
    progress: z.coerce.number().int().min(0).max(100).optional(),
  })

export const workOrderCreateSchema = workOrderCreateBaseSchema.superRefine((value, ctx) => {
  if (!['borrador', 'pendiente_aprobacion', 'aprobada'].includes(value.status)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['status'],
      message: 'El estado inicial debe ser borrador, pendiente de aprobación o aprobada',
    })
  }
})

export const workOrderUpdateSchema = workOrderCreateBaseSchema
  .omit({ status: true, code: true })
  .partial()
  .extend({
    status: workOrderStatusSchema.optional(),
  })

export const workOrderListFiltersSchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.union([workOrderStatusSchema, z.array(workOrderStatusSchema)]).optional(),
  priority: z.union([z.enum(['baja', 'media', 'alta', 'urgente']), z.array(z.enum(['baja', 'media', 'alta', 'urgente']))]).optional(),
  assigned_to: z.string().min(1).optional(),
  worker_id: z.string().min(1).optional(),
  vehicle_id: z.string().min(1).optional(),
  machine_id: z.string().min(1).optional(),
  work_type: z.string().min(1).optional(),
  created_from: z.string().optional(),
  created_to: z.string().optional(),
  scheduled_from: z.string().optional(),
  scheduled_to: z.string().optional(),
  delivery_from: z.string().optional(),
  delivery_to: z.string().optional(),
  finished_from: z.string().optional(),
  finished_to: z.string().optional(),
  overdue: z.boolean().optional(),
})

export const workOrderSortSchema = z.object({
  field: z.enum([
    'code',
    'title',
    'status',
    'priority',
    'assigned_to',
    'scheduled_date',
    'delivery_date',
    'created_at',
    'updated_at',
    'finished_at',
    'progress',
  ]),
  direction: z.enum(['asc', 'desc']),
})

export const workOrderListParamsSchema = z.object({
  filters: workOrderListFiltersSchema.optional(),
  sort: workOrderSortSchema.optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(200).optional(),
})

export const workOrderAssignmentSchema = z
  .array(
    z.object({
      user_id: z.string().min(1, 'Usuario inválido'),
      user_name: z.string().trim().optional(),
      is_lead: z.boolean().optional().default(false),
    }),
  )
  .superRefine((workers, ctx) => {
    const seen = new Set<string>()
    for (const worker of workers) {
      if (seen.has(worker.user_id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Trabajador duplicado: ${worker.user_id}`,
        })
      }
      seen.add(worker.user_id)
    }
    if (workers.filter((worker) => worker.is_lead).length > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Solo puede existir un responsable principal',
      })
    }
  })

export const workOrderTransitionInputSchema = workOrderTransitionSchema
  .extend({
    progress: z.coerce.number().int().min(0).max(100).optional(),
    close_notes: z.string().optional(),
    cancellation_reason: z.string().optional(),
    reopen_reason: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.to_status === 'cancelada' && !(value.cancellation_reason ?? value.observation ?? '').trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cancellation_reason'],
        message: 'Debes indicar el motivo de cancelación',
      })
    }
    if (value.to_status === 'cerrada' && !(value.close_notes ?? '').trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['close_notes'],
        message: 'El cierre requiere la descripción del trabajo realizado',
      })
    }
  })

export const workOrderProgressInputSchema = workOrderProgressSchema

export const workOrderMaterialInputSchema = workOrderMaterialSchema

export const workOrderMaterialUpdateSchema = workOrderMaterialSchema.partial()

export const workOrderFileUploadSchema = z.object({
  file: z.custom<File>((value) => typeof File !== 'undefined' && value instanceof File, 'Archivo inválido'),
  category: z.enum(['evidencia', 'documento', 'informe', 'otro']).default('evidencia'),
})

export const workOrderCloseInputSchema = workOrderCloseSchema

export {
  workOrderCloseSchema,
  workOrderItemSchema,
  workOrderMaterialSchema,
  workOrderProgressSchema,
  workOrderSchema,
  workOrderStatusSchema,
  workOrderTransitionSchema,
}
