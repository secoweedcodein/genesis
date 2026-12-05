import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().email('Ingresa un correo válido'),
  password: z.string().min(4, 'La contraseña debe tener al menos 4 caracteres'),
})
export type LoginValues = z.infer<typeof loginSchema>

export const workOrderItemSchema = z.object({
  id: z.string(),
  description: z.string(),
  cost_center: z.string(),
  reference: z.string(),
})

export const workOrderStatusSchema = z.enum([
  'borrador',
  'pendiente_aprobacion',
  'aprobada',
  'asignada',
  'en_ejecucion',
  'en_espera',
  'finalizada',
  'cerrada',
  'cancelada',
])

export const workOrderSchema = z.object({
  title: z.string().min(3, 'El título debe tener al menos 3 caracteres'),
  description: z.string().optional().default(''),
  work_type: z.string().optional().default('general'),
  client: z.string().min(2, 'Ingresa el cliente'),
  location: z.string().optional().default(''),
  requested_by: z.string().min(2, 'Ingresa quién solicita'),
  priority: z.enum(['baja', 'media', 'alta', 'urgente']),
  status: workOrderStatusSchema,
  assigned_to: z.string().nullable().optional(),
  vehicle_id: z.string().nullable().optional(),
  machine_id: z.string().nullable().optional(),
  reception_date: z.string().min(1, 'Ingresa la fecha de recepción'),
  delivery_date: z.string().min(1, 'Ingresa la fecha de entrega'),
  scheduled_date: z.string().optional().default(''),
  start_date: z.string().optional().default(''),
  observations: z.string().optional().default(''),
  reception: z.object({
    received_by: z.string().optional().default(''),
    guide_number: z.string().optional().default(''),
    date: z.string().optional().default(''),
  }),
  items: z.array(workOrderItemSchema).length(15),
})
export type WorkOrderValues = z.infer<typeof workOrderSchema>

export const workOrderProgressSchema = z.object({
  description: z.string().min(3, 'Describe el avance realizado'),
  observation: z.string().optional().default(''),
  progress: z.coerce.number().int().min(0).max(100),
})
export type WorkOrderProgressValues = z.infer<typeof workOrderProgressSchema>

export const workOrderMaterialSchema = z.object({
  name: z.string().min(2, 'Ingresa el nombre del material'),
  description: z.string().optional().default(''),
  quantity: z.coerce.number().positive('La cantidad debe ser mayor a cero'),
  unit: z.string().min(1, 'Selecciona una unidad'),
  observations: z.string().optional().default(''),
})
export type WorkOrderMaterialValues = z.infer<typeof workOrderMaterialSchema>

export const workOrderCloseSchema = z.object({
  close_notes: z.string().min(10, 'Describe el trabajo realizado (mínimo 10 caracteres)'),
  close_result: z.string().optional().default(''),
  observation: z.string().optional().default(''),
})
export type WorkOrderCloseValues = z.infer<typeof workOrderCloseSchema>

export const workOrderTransitionSchema = z.object({
  to_status: workOrderStatusSchema,
  observation: z.string().optional().default(''),
  cancellation_reason: z.string().optional(),
  reopen_reason: z.string().optional(),
  close_notes: z.string().optional(),
  close_result: z.string().optional(),
})
export type WorkOrderTransitionValues = z.infer<typeof workOrderTransitionSchema>

export const vehicleSchema = z.object({
  plate: z.string().min(4, 'Ingresa la patente'),
  brand: z.string().min(1, 'Ingresa la marca'),
  model: z.string().min(1, 'Ingresa el modelo'),
  year: z.coerce.number().min(1980).max(2100).optional(),
  kms: z.coerce.number().min(0),
  status: z.enum(['operativo', 'en_chequeo', 'en_mantencion', 'fuera_servicio']),
  assigned_to: z.string().nullable().optional(),
})
export type VehicleValues = z.infer<typeof vehicleSchema>

export const machineSchema = z.object({
  code: z.string().min(1, 'Ingresa el código'),
  name: z.string().min(2, 'Ingresa el nombre'),
  brand: z.string().optional().default(''),
  model: z.string().optional().default(''),
  serial: z.string().optional().default(''),
  location: z.string().optional().default(''),
  status: z.enum(['en_cargo', 'operativa', 'en_mantencion', 'fuera_servicio']),
  assigned_to: z.string().nullable().optional(),
})
export type MachineValues = z.infer<typeof machineSchema>

export const machineAssignmentSchema = z.object({
  machine_id: z.string().nullable().optional(),
  requested_by: z.string().min(2, 'Ingresa quién solicita'),
  delivery_date: z.string().min(1, 'Ingresa la fecha de entrega'),
  observations: z.string().optional().default(''),
  reception: z.object({
    received_by: z.string().optional().default(''),
    guide_number: z.string().optional().default(''),
    date: z.string().optional().default(''),
  }),
  items: z.array(workOrderItemSchema).length(15),
})
export type MachineAssignmentValues = z.infer<typeof machineAssignmentSchema>

export const checklistMetaSchema = z.object({
  vehicle_id: z.string().nullable().optional(),
  work_order_id: z.string().nullable().optional(),
  performed_by: z.string().min(3, 'Ingresa el nombre de quien realiza'),
  performed_cargo: z.string().min(2, 'Ingresa el cargo'),
  area: z.string().min(2, 'Ingresa el área'),
  performed_at: z.string(),
  observations: z.string().optional().default(''),
  result: z.enum(['si', 'no']).nullable().optional(),
})
export type ChecklistMetaValues = z.infer<typeof checklistMetaSchema>
export const registerSchema = z
  .object({
    full_name: z.string().min(3, 'Ingresa tu nombre completo'),
    email: z.string().email('Ingresa un correo válido'),
    password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
    confirmPassword: z.string().min(6, 'Confirma tu contraseña'),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword'],
  })
export type RegisterValues = z.infer<typeof registerSchema>
