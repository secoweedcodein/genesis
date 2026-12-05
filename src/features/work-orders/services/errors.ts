export class WorkOrderServiceError extends Error {
  readonly operation: string
  readonly details?: unknown

  constructor(message: string, operation: string, details?: unknown) {
    super(message)
    this.name = 'WorkOrderServiceError'
    this.operation = operation
    this.details = details
  }
}

export class WorkOrderValidationError extends WorkOrderServiceError {
  constructor(operation: string, details: unknown) {
    const issues = (details as { issues?: Array<{ path?: Array<string | number>; message?: string }> }).issues
    const summary = (issues ?? [])
      .slice(0, 3)
      .map((issue) => `${issue.path?.join('.') || 'campo'}: ${issue.message ?? 'valor inválido'}`)
      .join('; ')
    super(`Datos inválidos para la operación solicitada${summary ? `: ${summary}` : ''}`, operation, details)
    this.name = 'WorkOrderValidationError'
  }
}

interface ParseSchema<T> {
  safeParse(input: unknown): { success: true; data: T } | { success: false; error: unknown }
}

export function parseWorkOrderInput<T>(schema: ParseSchema<T>, input: unknown, operation: string): T {
  const result = schema.safeParse(input)
  if (!result.success) throw new WorkOrderValidationError(operation, result.error)
  return result.data
}

export function assertWorkOrderId(id: string | null | undefined, label = 'orden de trabajo'): string {
  if (!id || !id.trim()) {
    throw new WorkOrderServiceError(`Identificador de ${label} inválido`, 'validar identificador')
  }
  return id.trim()
}

export async function runWorkOrderOperation<T>(operation: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (error) {
    if (error instanceof WorkOrderServiceError) throw error
    const message = error instanceof Error ? error.message : 'Error inesperado'
    throw new WorkOrderServiceError(message, operation, error)
  }
}
