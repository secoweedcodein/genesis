import { isSupabaseConfigured, STORAGE_BUCKET, WORK_ORDER_BUCKET, supabase } from './supabase'
import { dataUrlToBlob, todayISO } from './utils'
import { loadDemoDB, saveDemoDB, uid } from './demo'
import {
  isWorkingStatus,
  normalizeLegacyStatus,
  normalizeProgressForStatus,
  statusLabel,
  validateTransition,
  validateWorkOrderFile,
} from './work-orders'
import type {
  ActivityLog,
  Checklist,
  ChecklistType,
  Machine,
  MachineAssignment,
  Notification,
  Profile,
  Vehicle,
  WorkOrder,
  WorkOrderFile,
  WorkOrderFileCategory,
  WorkOrderMaterial,
  WorkOrderStatus,
  WorkOrderStatusHistory,
  WorkOrderUpdateEntry,
  WorkOrderWorker,
} from '@/types'

const now = () => new Date().toISOString()

async function resolveNames<T extends { assigned_to: string | null; assigned_to_name?: string | null }>(
  rows: T[],
): Promise<T[]> {
  if (!rows.length) return rows
  const ids = [...new Set(rows.map((r) => r.assigned_to).filter(Boolean))] as string[]
  if (!ids.length) return rows
  const { data } = await supabase.from('profiles').select('id, full_name').in('id', ids)
  const map = new Map((data ?? []).map((p: any) => [p.id, p.full_name]))
  return rows.map((r) => ({ ...r, assigned_to_name: r.assigned_to ? map.get(r.assigned_to) ?? null : null }))
}

export async function resolveWorkOrderLabels(rows: WorkOrder[]): Promise<WorkOrder[]> {
  if (!rows.length) return rows

  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const profiles = new Map(db.profiles.map((p) => [p.id, p.full_name]))
    const vehicles = new Map(db.vehicles.map((v) => [v.id, `${v.plate} · ${v.brand} ${v.model}`]))
    const machines = new Map(db.machines.map((m) => [m.id, `${m.code} · ${m.name}`]))
    return rows.map((r) => ({
      ...r,
      assigned_to_name: r.assigned_to ? profiles.get(r.assigned_to) ?? null : null,
      vehicle_label: r.vehicle_id ? vehicles.get(r.vehicle_id) ?? null : null,
      machine_label: r.machine_id ? machines.get(r.machine_id) ?? null : null,
    }))
  }

  const profileIds = [...new Set(rows.map((r) => r.assigned_to).filter(Boolean))] as string[]
  const vehicleIds = [...new Set(rows.map((r) => r.vehicle_id).filter(Boolean))] as string[]
  const machineIds = [...new Set(rows.map((r) => r.machine_id).filter(Boolean))] as string[]

  const [profileRows, vehicleRows, machineRows] = await Promise.all([
    profileIds.length
      ? supabase.from('profiles').select('id, full_name').in('id', profileIds)
      : Promise.resolve({ data: [] as any[] }),
    vehicleIds.length
      ? supabase.from('vehicles').select('id, plate, brand, model').in('id', vehicleIds)
      : Promise.resolve({ data: [] as any[] }),
    machineIds.length
      ? supabase.from('machines').select('id, code, name').in('id', machineIds)
      : Promise.resolve({ data: [] as any[] }),
  ])

  const profileMap = new Map((profileRows.data ?? []).map((p: any) => [p.id, p.full_name]))
  const vehicleMap = new Map(
    (vehicleRows.data ?? []).map((v: any) => [v.id, `${v.plate} · ${v.brand} ${v.model}`]),
  )
  const machineMap = new Map((machineRows.data ?? []).map((m: any) => [m.id, `${m.code} · ${m.name}`]))

  return rows.map((r) => ({
    ...r,
    assigned_to_name: r.assigned_to ? profileMap.get(r.assigned_to) ?? null : null,
    vehicle_label: r.vehicle_id ? vehicleMap.get(r.vehicle_id) ?? null : null,
    machine_label: r.machine_id ? machineMap.get(r.machine_id) ?? null : null,
  }))
}

async function logActivity(input: Omit<ActivityLog, 'id' | 'created_at'>) {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    db.activity_log.unshift({ ...input, id: uid('act'), created_at: now() })
    db.activity_log = db.activity_log.slice(0, 500)
    saveDemoDB(db)
    return
  }
  await supabase.from('activity_log').insert(input)
}

async function notify(input: Omit<Notification, 'id' | 'created_at'>) {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    if (input.dedupe_key && db.notifications.some((n) => n.dedupe_key === input.dedupe_key)) return
    db.notifications.unshift({ ...input, id: uid('ntf'), created_at: now() })
    db.notifications = db.notifications.slice(0, 200)
    saveDemoDB(db)
    return
  }
  const { error } = await supabase.from('notifications').insert(input)
  if (error && error.code !== '23505') throw error
}

export interface ActivityContext {
  user_id: string | null
  user_name: string
}

/* ----------------------------- Profiles ----------------------------- */

export async function listProfiles(): Promise<Profile[]> {
  if (!isSupabaseConfigured) return loadDemoDB().profiles
  const { data, error } = await supabase.from('profiles').select('*').order('full_name')
  if (error) throw error
  return (data ?? []) as Profile[]
}

export async function updateProfileRole(id: string, role: Profile['role']) {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const p = db.profiles.find((x) => x.id === id)
    if (p) p.role = role
    saveDemoDB(db)
    return
  }
  const { error } = await supabase.from('profiles').update({ role }).eq('id', id)
  if (error) throw error
}

/* ---------------------------- Work orders ---------------------------- */

export interface WorkOrderPayload {
  code?: string
  title: string
  description: string
  work_type?: string | null
  status: WorkOrderStatus
  priority: WorkOrder['priority']
  client: string
  location: string
  assigned_to: string | null
  requested_by: string
  reception_date: string | null
  delivery_date: string | null
  scheduled_date?: string | null
  start_date?: string | null
  vehicle_id?: string | null
  machine_id?: string | null
  observations: string
  reception: WorkOrder['reception']
  items: WorkOrder['items']
  signature_url?: string | null
  progress?: number
}

function legacyStatus(status: string): WorkOrderStatus {
  return normalizeLegacyStatus(status)
}

export async function listWorkOrders(): Promise<WorkOrder[]> {
  if (!isSupabaseConfigured) {
    const rows = [...loadDemoDB().work_orders]
      .map((w) => ({ ...w, status: legacyStatus(w.status) }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
    return resolveWorkOrderLabels(rows)
  }
  const { data, error } = await supabase
    .from('work_orders')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(2000)
  if (error) throw error
  return resolveWorkOrderLabels((data ?? []) as WorkOrder[])
}

export async function getWorkOrder(id: string): Promise<WorkOrder | null> {
  if (!isSupabaseConfigured) {
    const wo = loadDemoDB().work_orders.find((w) => w.id === id)
    if (!wo) return null
    const [resolved] = await resolveWorkOrderLabels([{ ...wo, status: legacyStatus(wo.status) }])
    return resolved
  }
  const { data, error } = await supabase.from('work_orders').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) return null
  const [resolved] = await resolveWorkOrderLabels([data as WorkOrder])
  return resolved
}

export async function nextWorkOrderCode(): Promise<string> {
  const year = new Date().getFullYear()
  if (!isSupabaseConfigured) {
    const prefix = `OT-${year}-`
    const max = loadDemoDB()
      .work_orders.map((w) => w.code)
      .filter((code) => code.startsWith(prefix))
      .reduce((acc, code) => {
        const n = Number.parseInt(code.slice(prefix.length), 10)
        return Number.isFinite(n) ? Math.max(acc, n) : acc
      }, 0)
    return `${prefix}${String(max + 1).padStart(3, '0')}`
  }
  const { data, error } = await supabase.rpc('next_work_order_code')
  if (error) throw error
  return data as string
}

export async function createWorkOrder(payload: WorkOrderPayload, ctx: ActivityContext): Promise<WorkOrder> {
  const status = legacyStatus(payload.status)
  const progress = normalizeProgressForStatus(status, payload.progress ?? 0)
  const stamp = now()

  if (!isSupabaseConfigured) {
    const code = payload.code || (await nextWorkOrderCode())
    const db = loadDemoDB()
    const wo: WorkOrder = {
      ...payload,
      id: uid('wo'),
      code,
      status,
      progress,
      work_type: payload.work_type ?? 'general',
      scheduled_date: payload.scheduled_date ?? payload.delivery_date ?? null,
      start_date: payload.start_date ?? null,
      started_at: status === 'en_ejecucion' ? stamp : null,
      finished_at: ['finalizada', 'cerrada'].includes(status) ? stamp : null,
      signature_url: payload.signature_url ?? null,
      created_by: ctx.user_id,
      created_at: stamp,
      updated_at: stamp,
    } as WorkOrder
    db.work_orders.unshift(wo)
    saveDemoDB(db)
    await logActivity({ entity_type: 'work_order', entity_id: wo.id, action: 'creado', description: `${code} creada`, ...ctx })
    if (wo.assigned_to) {
      await notify({
        user_id: wo.assigned_to,
        title: 'Nueva OT asignada',
        message: `${code} — ${wo.title}`,
        type: 'info',
        read: false,
        link: `/work-orders/${wo.id}`,
        dedupe_key: `wo_assigned:${wo.id}:${wo.assigned_to}`,
      })
    }
    const [resolved] = await resolveWorkOrderLabels([wo])
    return resolved
  }

  const record: Record<string, unknown> = {
    ...payload,
    work_type: payload.work_type ?? 'general',
    scheduled_date: payload.scheduled_date ?? payload.delivery_date ?? null,
    status,
    progress,
    created_by: ctx.user_id,
  }
  delete record.progress_input
  if (!payload.code) delete record.code

  const { data, error } = await supabase.from('work_orders').insert(record).select('*').single()
  if (error) throw error
  const created = data as WorkOrder
  await logActivity({
    entity_type: 'work_order',
    entity_id: created.id,
    action: 'creado',
    description: `${created.code} creada`,
    ...ctx,
  })
  if (created.assigned_to) {
    await notify({
      user_id: created.assigned_to,
      title: 'Nueva OT asignada',
      message: `${created.code} — ${created.title}`,
      type: 'info',
      read: false,
      link: `/work-orders/${created.id}`,
      dedupe_key: `wo_assigned:${created.id}:${created.assigned_to}`,
    })
  }
  const [resolved] = await resolveWorkOrderLabels([created])
  return resolved
}

export interface TransitionOptions {
  observation?: string
  progress?: number
  cancellation_reason?: string
  reopen_reason?: string
  close_notes?: string
  close_result?: string
}

export async function transitionWorkOrder(
  id: string,
  toStatus: WorkOrderStatus,
  opts: TransitionOptions,
  ctx: ActivityContext,
): Promise<WorkOrder> {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const idx = db.work_orders.findIndex((w) => w.id === id)
    if (idx < 0) throw new Error('Orden de trabajo no encontrada')
    const order = db.work_orders[idx]
    const from = legacyStatus(order.status)
    const activeWorkers = db.work_order_workers.filter((w) => w.work_order_id === id && !w.removed_at)
    const hasAssignee = !!order.assigned_to || activeWorkers.length > 0
    const actorRole = db.profiles.find((p) => p.id === ctx.user_id)?.role
    const isStaff = actorRole === 'admin' || actorRole === 'supervisor'
    const canExecute =
      isStaff || order.assigned_to === ctx.user_id || activeWorkers.some((w) => w.user_id === ctx.user_id)
    if (
      ['borrador', 'pendiente_aprobacion', 'aprobada', 'asignada', 'cancelada'].includes(toStatus) &&
      !isStaff
    ) {
      throw new Error('Solo administradores y supervisores pueden aprobar, asignar o cancelar')
    }
    if (
      ['en_ejecucion', 'en_espera', 'finalizada', 'cerrada'].includes(toStatus) &&
      !canExecute
    ) {
      throw new Error('No tienes permisos para ejecutar o cerrar esta orden')
    }
    const check = validateTransition({
      from,
      to: toStatus,
      hasAssignee,
      closeNotes: opts.close_notes,
      cancellationReason: opts.cancellation_reason,
      reopenReason: opts.reopen_reason,
      isAdmin: actorRole === 'admin',
    })
    if (!check.ok) throw new Error(check.error)

    const stamp = now()
    const next: WorkOrder = { ...order, status: toStatus, updated_at: stamp }
    next.progress = normalizeProgressForStatus(toStatus, opts.progress ?? order.progress)

    if (toStatus === 'aprobada') {
      next.approved_at = stamp
      next.approved_by = ctx.user_id
    }
    if (toStatus === 'en_ejecucion') {
      next.started_at = next.started_at ?? stamp
      next.start_date = next.start_date ?? todayISO()
    }
    if (toStatus === 'finalizada' || toStatus === 'cerrada') {
      next.finished_at = next.finished_at ?? stamp
    }
    if (toStatus === 'cancelada') {
      next.cancelled_at = stamp
      next.cancelled_by = ctx.user_id
      next.cancellation_reason = opts.cancellation_reason ?? opts.observation ?? ''
    }
    if (toStatus === 'cerrada') {
      next.closed_at = stamp
      next.closed_by = ctx.user_id
      next.close_notes = opts.close_notes ?? ''
      next.close_result = opts.close_result ?? ''
    }
    if (from === 'cerrada' && toStatus === 'finalizada') {
      next.reopened_at = stamp
      next.reopened_by = ctx.user_id
      next.reopen_reason = opts.reopen_reason ?? ''
      next.closed_at = null
      next.closed_by = null
      next.close_notes = null
      next.close_result = null
    }

    db.work_orders[idx] = next
    const history: WorkOrderStatusHistory = {
      id: uid('wsh'),
      work_order_id: id,
      from_status: from,
      to_status: toStatus,
      changed_by: ctx.user_id,
      changed_by_name: ctx.user_name,
      observation: opts.observation ?? '',
      created_at: stamp,
    }
    db.work_order_status_history.unshift(history)
    db.activity_log.unshift({
      id: uid('act'),
      entity_type: 'work_order',
      entity_id: id,
      action: 'estado',
      description: `${order.code} cambió de ${statusLabel(from)} a ${statusLabel(toStatus)}`,
      user_id: ctx.user_id,
      user_name: ctx.user_name,
      created_at: stamp,
    })
    saveDemoDB(db)

    const recipients = new Set<string>()
    if (next.assigned_to) recipients.add(next.assigned_to)
    activeWorkers.forEach((w) => w.user_id && recipients.add(w.user_id))
    for (const userId of recipients) {
      await notify({
        user_id: userId,
        title: `OT ${next.code}: ${statusLabel(toStatus)}`,
        message: `La orden ${next.code} cambió al estado ${statusLabel(toStatus)}.`,
        type: 'info',
        read: false,
        link: `/work-orders/${id}`,
        dedupe_key: `wo_transition:${history.id}:${userId}`,
      })
    }
    return next
  }

  const payload: Record<string, unknown> = {}
  if (opts.progress !== undefined) payload.progress = opts.progress
  if (opts.close_notes !== undefined) payload.close_notes = opts.close_notes
  if (opts.close_result !== undefined) payload.close_result = opts.close_result
  if (opts.reopen_reason !== undefined) payload.reopen_reason = opts.reopen_reason
  if (opts.cancellation_reason !== undefined) payload.cancellation_reason = opts.cancellation_reason

  const { data, error } = await supabase.rpc('transition_work_order', {
    p_work_order_id: id,
    p_to_status: toStatus,
    p_observation: opts.observation ?? '',
    p_payload: payload,
  })
  if (error) throw new Error(error.message)
  const [resolved] = await resolveWorkOrderLabels([data as WorkOrder])
  return resolved
}

export async function updateWorkOrder(
  id: string,
  payload: Partial<WorkOrderPayload>,
  ctx: ActivityContext,
): Promise<WorkOrder> {
  const { status, ...rest } = payload

  if (!isSupabaseConfigured) {
    const current = loadDemoDB().work_orders.find((w) => w.id === id)
    if (!current) throw new Error('Orden de trabajo no encontrada')
    if (status && status !== legacyStatus(current.status)) {
      await transitionWorkOrder(id, status, { observation: 'Cambio de estado desde edición' }, ctx)
    }
    const db = loadDemoDB()
    const idx = db.work_orders.findIndex((w) => w.id === id)
    const prev = db.work_orders[idx]
    if (Object.keys(rest).length > 0) {
      db.work_orders[idx] = {
        ...prev,
        ...rest,
        progress:
          rest.progress !== undefined
            ? normalizeProgressForStatus(prev.status, rest.progress)
            : prev.progress,
        updated_at: now(),
      } as WorkOrder
      saveDemoDB(db)
      await logActivity({
        entity_type: 'work_order',
        entity_id: id,
        action: 'editado',
        description: `${prev.code} actualizada`,
        ...ctx,
      })
    }
    const [resolved] = await resolveWorkOrderLabels([db.work_orders[idx]])
    return resolved
  }

  if (status) {
    const current = await getWorkOrder(id)
    if (!current) throw new Error('Orden de trabajo no encontrada')
    if (status !== current.status) {
      await transitionWorkOrder(id, status, { observation: 'Cambio de estado desde edición' }, ctx)
    }
  }

  if (Object.keys(rest).length > 0) {
    const { data, error } = await supabase
      .from('work_orders')
      .update({ ...rest, updated_at: now() })
      .eq('id', id)
      .select('*')
      .single()
    if (error) throw error
    await logActivity({
      entity_type: 'work_order',
      entity_id: id,
      action: 'editado',
      description: `${data.code} actualizada`,
      ...ctx,
    })
  }

  const result = await getWorkOrder(id)
  if (!result) throw new Error('Orden de trabajo no encontrada')
  return result
}

export async function deleteWorkOrder(id: string) {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    db.work_orders = db.work_orders.filter((w) => w.id !== id)
    db.work_order_workers = db.work_order_workers.filter((w) => w.work_order_id !== id)
    db.work_order_status_history = db.work_order_status_history.filter((h) => h.work_order_id !== id)
    db.work_order_updates = db.work_order_updates.filter((u) => u.work_order_id !== id)
    db.work_order_materials = db.work_order_materials.filter((m) => m.work_order_id !== id)
    db.work_order_files = db.work_order_files.filter((f) => f.work_order_id !== id)
    saveDemoDB(db)
    return
  }
  const { error } = await supabase.from('work_orders').delete().eq('id', id)
  if (error) throw error
}

/* ------------------------ Work order workers ------------------------ */

export interface WorkerAssignmentInput {
  user_id: string
  user_name: string
  is_lead: boolean
}

export async function listActiveWorkOrderWorkers(): Promise<WorkOrderWorker[]> {
  if (!isSupabaseConfigured) {
    return loadDemoDB().work_order_workers.filter((w) => !w.removed_at)
  }
  const { data, error } = await supabase
    .from('work_order_workers')
    .select('*')
    .is('removed_at', null)
  if (error) throw error
  return (data ?? []) as WorkOrderWorker[]
}

export async function listWorkOrderWorkers(id: string, includeRemoved = false): Promise<WorkOrderWorker[]> {
  if (!isSupabaseConfigured) {
    return loadDemoDB()
      .work_order_workers.filter((w) => w.work_order_id === id && (includeRemoved || !w.removed_at))
      .sort((a, b) => Number(b.is_lead) - Number(a.is_lead) || a.assigned_at.localeCompare(b.assigned_at))
  }
  let query = supabase.from('work_order_workers').select('*').eq('work_order_id', id)
  if (!includeRemoved) query = query.is('removed_at', null)
  const { data, error } = await query.order('assigned_at')
  if (error) throw error
  return (data ?? []) as WorkOrderWorker[]
}

async function removeWorker(workerId: string, ctx: ActivityContext, supabaseReady: boolean) {
  const stamp = now()
  if (!supabaseReady) {
    const db = loadDemoDB()
    const worker = db.work_order_workers.find((w) => w.id === workerId)
    if (worker) {
      worker.removed_at = stamp
      worker.removed_by = ctx.user_id
      worker.removed_by_name = ctx.user_name
    }
    saveDemoDB(db)
    return
  }
  const { error } = await supabase
    .from('work_order_workers')
    .update({ removed_at: stamp, removed_by: ctx.user_id, removed_by_name: ctx.user_name })
    .eq('id', workerId)
  if (error) throw error
}

export async function syncWorkOrderWorkers(
  workOrderId: string,
  workers: WorkerAssignmentInput[],
  ctx: ActivityContext,
): Promise<WorkOrderWorker[]> {
  const unique = new Map<string, WorkerAssignmentInput>()
  workers.forEach((w) => unique.set(w.user_id, w))
  const desired = [...unique.values()]

  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const profileMap = new Map(db.profiles.map((p) => [p.id, p]))
    for (const w of desired) {
      const profile = profileMap.get(w.user_id)
      if (!profile || !profile.active) throw new Error(`El usuario ${w.user_name} no está activo`)
    }

    const existing = db.work_order_workers.filter((w) => w.work_order_id === workOrderId && !w.removed_at)
    const desiredIds = new Set(desired.map((w) => w.user_id))
    for (const row of existing) {
      if (!row.user_id || !desiredIds.has(row.user_id)) {
        row.removed_at = now()
        row.removed_by = ctx.user_id
        row.removed_by_name = ctx.user_name
      }
    }
    for (const w of desired) {
      const existingRow = existing.find((row) => row.user_id === w.user_id)
      const profile = profileMap.get(w.user_id)
      if (existingRow) {
        existingRow.is_lead = w.is_lead
        existingRow.user_name = profile?.full_name ?? w.user_name
      } else {
        db.work_order_workers.push({
          id: uid('wow'),
          work_order_id: workOrderId,
          user_id: w.user_id,
          user_name: profile?.full_name ?? w.user_name,
          is_lead: w.is_lead,
          assigned_by: ctx.user_id,
          assigned_by_name: ctx.user_name,
          assigned_at: now(),
          removed_at: null,
          removed_by: null,
          removed_by_name: '',
        })
      }
    }

    const lead = desired.find((w) => w.is_lead) ?? desired[0]
    const order = db.work_orders.find((w) => w.id === workOrderId)
    if (order) {
      order.assigned_to = lead?.user_id ?? null
      order.assigned_to_name = lead ? profileMap.get(lead.user_id)?.full_name ?? lead.user_name : null
      order.updated_at = now()
    }
    saveDemoDB(db)
    await logActivity({
      entity_type: 'work_order',
      entity_id: workOrderId,
      action: 'asignacion',
      description: `${order?.code ?? ''} asignada a ${desired.map((w) => w.user_name).join(', ') || 'sin personal'}`,
      ...ctx,
    })
    for (const w of desired) {
      await notify({
        user_id: w.user_id,
        title: 'OT asignada',
        message: `Fuiste asignado a la orden ${order?.code ?? ''}.`,
        type: 'info',
        read: false,
        link: `/work-orders/${workOrderId}`,
        dedupe_key: `wo_worker:${workOrderId}:${w.user_id}:${now().slice(0, 10)}`,
      })
    }
    return listWorkOrderWorkers(workOrderId)
  }

  const ids = desired.map((w) => w.user_id)
  const profileMap = new Map<string, Profile>()
  if (ids.length) {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, active')
      .in('id', ids)
    if (error) throw error
    ;(data ?? []).forEach((p: any) => profileMap.set(p.id, p as Profile))
  }
  for (const w of desired) {
    const profile = profileMap.get(w.user_id)
    if (!profile || !profile.active) throw new Error(`El usuario ${w.user_name} no está activo`)
  }

  const existing = await listWorkOrderWorkers(workOrderId)
  const desiredIds = new Set(ids)
  for (const row of existing) {
    if (!row.user_id || !desiredIds.has(row.user_id)) await removeWorker(row.id, ctx, true)
  }

  for (const w of desired) {
    const profile = profileMap.get(w.user_id)
    const existingRow = existing.find((row) => row.user_id === w.user_id)
    if (existingRow) {
      const { error } = await supabase
        .from('work_order_workers')
        .update({ is_lead: w.is_lead, user_name: profile?.full_name ?? w.user_name })
        .eq('id', existingRow.id)
      if (error) throw error
    } else {
      const { error } = await supabase.from('work_order_workers').insert({
        work_order_id: workOrderId,
        user_id: w.user_id,
        user_name: profile?.full_name ?? w.user_name,
        is_lead: w.is_lead,
        assigned_by: ctx.user_id,
        assigned_by_name: ctx.user_name,
      })
      if (error) throw error
    }
  }

  const lead = desired.find((w) => w.is_lead) ?? desired[0]
  const { error: orderError } = await supabase
    .from('work_orders')
    .update({ assigned_to: lead?.user_id ?? null, updated_at: now() })
    .eq('id', workOrderId)
  if (orderError) throw orderError

  await logActivity({
    entity_type: 'work_order',
    entity_id: workOrderId,
    action: 'asignacion',
    description: `Asignación actualizada: ${desired.map((w) => w.user_name).join(', ') || 'sin personal'}`,
    ...ctx,
  })
  for (const w of desired) {
    await notify({
      user_id: w.user_id,
      title: 'OT asignada',
      message: `Fuiste asignado como ${w.is_lead ? 'responsable' : 'trabajador'} de la orden.`,
      type: 'info',
      read: false,
      link: `/work-orders/${workOrderId}`,
      dedupe_key: `wo_worker:${workOrderId}:${w.user_id}:${now().slice(0, 10)}`,
    })
  }
  return listWorkOrderWorkers(workOrderId)
}

/* ------------------------- Progress updates ------------------------- */

export async function listWorkOrderUpdates(id: string): Promise<WorkOrderUpdateEntry[]> {
  if (!isSupabaseConfigured) {
    return loadDemoDB()
      .work_order_updates.filter((u) => u.work_order_id === id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  }
  const { data, error } = await supabase
    .from('work_order_updates')
    .select('*')
    .eq('work_order_id', id)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as WorkOrderUpdateEntry[]
}

export async function addWorkOrderUpdate(
  id: string,
  input: { description: string; observation?: string; progress: number },
  ctx: ActivityContext,
): Promise<WorkOrderUpdateEntry> {
  const order = await getWorkOrder(id)
  if (!order) throw new Error('Orden de trabajo no encontrada')
  if (!isWorkingStatus(order.status)) {
    throw new Error('Solo puedes registrar avances en órdenes en ejecución o en espera')
  }
  const progress = normalizeProgressForStatus(order.status, input.progress)

  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const idx = db.work_orders.findIndex((w) => w.id === id)
    const entry: WorkOrderUpdateEntry = {
      id: uid('wup'),
      work_order_id: id,
      description: input.description,
      observation: input.observation ?? '',
      progress,
      status: order.status,
      user_id: ctx.user_id,
      user_name: ctx.user_name,
      created_at: now(),
    }
    db.work_order_updates.unshift(entry)
    if (idx >= 0) {
      db.work_orders[idx].progress = progress
      db.work_orders[idx].updated_at = now()
    }
    saveDemoDB(db)
    await logActivity({
      entity_type: 'work_order',
      entity_id: id,
      action: 'avance',
      description: `${order.code}: ${input.description} (${progress}%)`,
      ...ctx,
    })
    return entry
  }

  const { data, error } = await supabase
    .from('work_order_updates')
    .insert({
      work_order_id: id,
      description: input.description,
      observation: input.observation ?? '',
      progress,
      status: order.status,
      user_id: ctx.user_id,
      user_name: ctx.user_name,
    })
    .select('*')
    .single()
  if (error) throw error
  await logActivity({
    entity_type: 'work_order',
    entity_id: id,
    action: 'avance',
    description: `${order.code}: ${input.description} (${progress}%)`,
    ...ctx,
  })
  return data as WorkOrderUpdateEntry
}

/* ------------------------------ Materials ------------------------------ */

export async function listWorkOrderMaterials(id: string): Promise<WorkOrderMaterial[]> {
  if (!isSupabaseConfigured) {
    return loadDemoDB()
      .work_order_materials.filter((m) => m.work_order_id === id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  }
  const { data, error } = await supabase
    .from('work_order_materials')
    .select('*')
    .eq('work_order_id', id)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as WorkOrderMaterial[]
}

export async function addWorkOrderMaterial(
  id: string,
  input: {
    name: string
    description?: string
    quantity: number
    unit: string
    observations?: string
  },
  ctx: ActivityContext,
): Promise<WorkOrderMaterial> {
  const order = await getWorkOrder(id)
  if (!order) throw new Error('Orden de trabajo no encontrada')

  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const material: WorkOrderMaterial = {
      id: uid('wom'),
      work_order_id: id,
      name: input.name,
      description: input.description ?? '',
      quantity: input.quantity,
      unit: input.unit,
      observations: input.observations ?? '',
      inventory_item_id: null,
      registered_by: ctx.user_id,
      registered_by_name: ctx.user_name,
      created_at: now(),
    }
    db.work_order_materials.unshift(material)
    saveDemoDB(db)
    await logActivity({
      entity_type: 'work_order',
      entity_id: id,
      action: 'material',
      description: `${order.code}: material ${input.name} (${input.quantity} ${input.unit})`,
      ...ctx,
    })
    return material
  }

  const { data, error } = await supabase
    .from('work_order_materials')
    .insert({
      work_order_id: id,
      name: input.name,
      description: input.description ?? '',
      quantity: input.quantity,
      unit: input.unit,
      observations: input.observations ?? '',
      registered_by: ctx.user_id,
      registered_by_name: ctx.user_name,
    })
    .select('*')
    .single()
  if (error) throw error
  await logActivity({
    entity_type: 'work_order',
    entity_id: id,
    action: 'material',
    description: `${order.code}: material ${input.name} (${input.quantity} ${input.unit})`,
    ...ctx,
  })
  return data as WorkOrderMaterial
}

export async function updateWorkOrderMaterial(
  material: WorkOrderMaterial,
  input: Partial<Pick<WorkOrderMaterial, 'name' | 'description' | 'quantity' | 'unit' | 'observations'>>,
  ctx: ActivityContext,
): Promise<WorkOrderMaterial> {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const idx = db.work_order_materials.findIndex((m) => m.id === material.id)
    if (idx < 0) throw new Error('Material no encontrado')
    db.work_order_materials[idx] = { ...db.work_order_materials[idx], ...input }
    saveDemoDB(db)
    await logActivity({
      entity_type: 'work_order',
      entity_id: material.work_order_id,
      action: 'material_editado',
      description: `Material actualizado: ${db.work_order_materials[idx].name}`,
      ...ctx,
    })
    return db.work_order_materials[idx]
  }
  const { data, error } = await supabase
    .from('work_order_materials')
    .update(input)
    .eq('id', material.id)
    .select('*')
    .single()
  if (error) throw error
  await logActivity({
    entity_type: 'work_order',
    entity_id: material.work_order_id,
    action: 'material_editado',
    description: `Material actualizado: ${data.name}`,
    ...ctx,
  })
  return data as WorkOrderMaterial
}

export async function deleteWorkOrderMaterial(material: WorkOrderMaterial, ctx: ActivityContext) {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    db.work_order_materials = db.work_order_materials.filter((m) => m.id !== material.id)
    saveDemoDB(db)
  } else {
    const { error } = await supabase.from('work_order_materials').delete().eq('id', material.id)
    if (error) throw error
  }
  await logActivity({
    entity_type: 'work_order',
    entity_id: material.work_order_id,
    action: 'material_eliminado',
    description: `Material eliminado: ${material.name}`,
    ...ctx,
  })
}

/* -------------------------------- Files -------------------------------- */

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'))
    reader.readAsDataURL(file)
  })
}

function safeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_')
}

export async function listWorkOrderFiles(id: string): Promise<WorkOrderFile[]> {
  if (!isSupabaseConfigured) {
    return loadDemoDB()
      .work_order_files.filter((f) => f.work_order_id === id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((f) => ({ ...f, signed_url: f.storage_path }))
  }
  const { data, error } = await supabase
    .from('work_order_files')
    .select('*')
    .eq('work_order_id', id)
    .order('created_at', { ascending: false })
  if (error) throw error
  const rows = (data ?? []) as WorkOrderFile[]
  return Promise.all(
    rows.map(async (row) => {
      const { data: signed } = await supabase.storage
        .from(WORK_ORDER_BUCKET)
        .createSignedUrl(row.storage_path, 3600)
      return { ...row, signed_url: signed?.signedUrl ?? null }
    }),
  )
}

export async function uploadWorkOrderFile(
  id: string,
  file: File,
  category: WorkOrderFileCategory,
  ctx: ActivityContext,
): Promise<WorkOrderFile> {
  const validation = validateWorkOrderFile(file)
  if (!validation.ok) throw new Error(validation.error)

  if (!isSupabaseConfigured) {
    const dataUrl = await readFileAsDataUrl(file)
    const db = loadDemoDB()
    const row: WorkOrderFile = {
      id: uid('wof'),
      work_order_id: id,
      file_name: file.name,
      storage_path: dataUrl,
      file_size: file.size,
      mime_type: file.type,
      category,
      uploaded_by: ctx.user_id,
      uploaded_by_name: ctx.user_name,
      created_at: now(),
    }
    db.work_order_files.unshift(row)
    saveDemoDB(db)
    await logActivity({
      entity_type: 'work_order',
      entity_id: id,
      action: 'archivo',
      description: `Archivo adjunto: ${file.name}`,
      ...ctx,
    })
    return { ...row, signed_url: dataUrl }
  }

  const path = `work-orders/${id}/${Date.now()}-${safeFileName(file.name)}`
  const { error: uploadError } = await supabase.storage
    .from(WORK_ORDER_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false })
  if (uploadError) throw uploadError

  const { data, error } = await supabase
    .from('work_order_files')
    .insert({
      work_order_id: id,
      file_name: file.name,
      storage_path: path,
      file_size: file.size,
      mime_type: file.type,
      category,
      uploaded_by: ctx.user_id,
      uploaded_by_name: ctx.user_name,
    })
    .select('*')
    .single()
  if (error) {
    await supabase.storage.from(WORK_ORDER_BUCKET).remove([path])
    throw error
  }
  await logActivity({
    entity_type: 'work_order',
    entity_id: id,
    action: 'archivo',
    description: `Archivo adjunto: ${file.name}`,
    ...ctx,
  })
  const { data: signed } = await supabase.storage.from(WORK_ORDER_BUCKET).createSignedUrl(path, 3600)
  return { ...(data as WorkOrderFile), signed_url: signed?.signedUrl ?? null }
}

export async function deleteWorkOrderFile(file: WorkOrderFile, ctx: ActivityContext) {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    db.work_order_files = db.work_order_files.filter((f) => f.id !== file.id)
    saveDemoDB(db)
    return
  }
  if (!file.storage_path.startsWith('data:')) {
    const { error: storageError } = await supabase.storage
      .from(WORK_ORDER_BUCKET)
      .remove([file.storage_path])
    if (storageError) throw storageError
  }
  const { error } = await supabase.from('work_order_files').delete().eq('id', file.id)
  if (error) throw error
  await logActivity({
    entity_type: 'work_order',
    entity_id: file.work_order_id,
    action: 'archivo_eliminado',
    description: `Archivo eliminado: ${file.file_name}`,
    ...ctx,
  })
}

/* ------------------------------- History ------------------------------- */

export async function listWorkOrderStatusHistory(id: string): Promise<WorkOrderStatusHistory[]> {
  if (!isSupabaseConfigured) {
    return loadDemoDB()
      .work_order_status_history.filter((h) => h.work_order_id === id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  }
  const { data, error } = await supabase
    .from('work_order_status_history')
    .select('*')
    .eq('work_order_id', id)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as WorkOrderStatusHistory[]
}

export async function listWorkOrderActivity(id: string, limit = 100): Promise<ActivityLog[]> {
  if (!isSupabaseConfigured) {
    return loadDemoDB()
      .activity_log.filter((a) => a.entity_type === 'work_order' && a.entity_id === id)
      .slice(0, limit)
  }
  const { data, error } = await supabase
    .from('activity_log')
    .select('*')
    .eq('entity_type', 'work_order')
    .eq('entity_id', id)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []) as ActivityLog[]
}

/* ------------------------------ Vehicles ------------------------------ */

export interface VehiclePayload {
  plate: string
  brand: string
  model: string
  year: number | null
  kms: number
  status: Vehicle['status']
  assigned_to: string | null
}

export async function listVehicles(): Promise<Vehicle[]> {
  if (!isSupabaseConfigured) return [...loadDemoDB().vehicles]
  const { data, error } = await supabase.from('vehicles').select('*').order('plate')
  if (error) throw error
  return resolveNames((data ?? []) as Vehicle[])
}

export async function createVehicle(payload: VehiclePayload): Promise<Vehicle> {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const v: Vehicle = { ...payload, id: uid('veh'), last_checklist_at: null, created_at: now() }
    db.vehicles.push(v)
    saveDemoDB(db)
    return v
  }
  const { data, error } = await supabase.from('vehicles').insert(payload).select('*').single()
  if (error) throw error
  return data as Vehicle
}

export async function updateVehicle(id: string, payload: Partial<VehiclePayload>): Promise<Vehicle> {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const idx = db.vehicles.findIndex((v) => v.id === id)
    if (idx < 0) throw new Error('Vehículo no encontrado')
    db.vehicles[idx] = { ...db.vehicles[idx], ...payload }
    saveDemoDB(db)
    return db.vehicles[idx]
  }
  const { data, error } = await supabase.from('vehicles').update(payload).eq('id', id).select('*').single()
  if (error) throw error
  return data as Vehicle
}

/* ------------------------------ Machines ------------------------------ */

export interface MachinePayload {
  code: string
  name: string
  brand: string | null
  model: string | null
  serial: string | null
  location: string | null
  status: Machine['status']
  assigned_to: string | null
}

export async function listMachines(): Promise<Machine[]> {
  if (!isSupabaseConfigured) return [...loadDemoDB().machines]
  const { data, error } = await supabase.from('machines').select('*').order('code')
  if (error) throw error
  return (data ?? []) as Machine[]
}

export async function createMachine(payload: MachinePayload): Promise<Machine> {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const m: Machine = { ...payload, id: uid('mach'), created_at: now() }
    db.machines.push(m)
    saveDemoDB(db)
    return m
  }
  const { data, error } = await supabase.from('machines').insert(payload).select('*').single()
  if (error) throw error
  return data as Machine
}

export async function updateMachine(id: string, payload: Partial<MachinePayload>): Promise<Machine> {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const idx = db.machines.findIndex((m) => m.id === id)
    if (idx < 0) throw new Error('Máquina no encontrada')
    db.machines[idx] = { ...db.machines[idx], ...payload }
    saveDemoDB(db)
    return db.machines[idx]
  }
  const { data, error } = await supabase.from('machines').update(payload).eq('id', id).select('*').single()
  if (error) throw error
  return data as Machine
}

/* ------------------------- Machine assignments ------------------------- */

export type MachineAssignmentPayload = Omit<MachineAssignment, 'id' | 'created_by' | 'created_at'>

export async function listMachineAssignments(): Promise<MachineAssignment[]> {
  if (!isSupabaseConfigured) {
    return [...loadDemoDB().machine_assignments].sort((a, b) => b.created_at.localeCompare(a.created_at))
  }
  const { data, error } = await supabase
    .from('machine_assignments')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as MachineAssignment[]
}

export async function createMachineAssignment(
  payload: MachineAssignmentPayload,
  ctx: ActivityContext,
): Promise<MachineAssignment> {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const assignment: MachineAssignment = {
      ...payload,
      id: uid('ma'),
      created_by: ctx.user_id,
      created_at: now(),
    }
    db.machine_assignments.unshift(assignment)
    saveDemoDB(db)
    await logActivity({
      entity_type: 'machine_assignment',
      entity_id: assignment.id,
      action: 'creado',
      description: `Entrega de equipos solicitada por ${assignment.requested_by}`,
      ...ctx,
    })
    return assignment
  }
  const { data, error } = await supabase
    .from('machine_assignments')
    .insert({ ...payload, created_by: ctx.user_id })
    .select('*')
    .single()
  if (error) throw error
  await logActivity({
    entity_type: 'machine_assignment',
    entity_id: data.id,
    action: 'creado',
    description: `Entrega de equipos solicitada por ${payload.requested_by}`,
    ...ctx,
  })
  return data as MachineAssignment
}

/* ----------------------------- Checklists ----------------------------- */

export interface ChecklistPayload {
  type: ChecklistType
  title: string
  status: Checklist['status']
  vehicle_id: string | null
  work_order_id: string | null
  result: Checklist['result']
  data: Checklist['data']
  meta: Checklist['meta']
  observations: string
  performed_by: string
  performed_cargo: string
  area: string
  performed_at: string
  signature_url: string | null
}

export async function listChecklists(): Promise<Checklist[]> {
  if (!isSupabaseConfigured) {
    return [...loadDemoDB().checklists].sort((a, b) => b.created_at.localeCompare(a.created_at))
  }
  const { data, error } = await supabase.from('checklists').select('*').order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as Checklist[]
}

export async function getChecklist(id: string): Promise<Checklist | null> {
  if (!isSupabaseConfigured) {
    return loadDemoDB().checklists.find((c) => c.id === id) ?? null
  }
  const { data, error } = await supabase.from('checklists').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return (data as Checklist) ?? null
}

export async function createChecklist(payload: ChecklistPayload, ctx: ActivityContext): Promise<Checklist> {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const c: Checklist = { ...payload, id: uid('chk'), reviewed_by: null, reviewed_at: null, created_by: ctx.user_id, created_at: now() }
    db.checklists.unshift(c)
    if (payload.vehicle_id && payload.type === 'vehiculo') {
      const v = db.vehicles.find((x) => x.id === payload.vehicle_id)
      if (v) v.last_checklist_at = now()
    }
    saveDemoDB(db)
    await logActivity({ entity_type: 'checklist', entity_id: c.id, action: 'creado', description: `${c.title} creado`, ...ctx })
    await notify({ user_id: null, title: 'Checklist creado', message: c.title, type: 'info', read: false, link: `/checklists/${c.id}` })
    return c
  }
  const { data, error } = await supabase
    .from('checklists')
    .insert({ ...payload, created_by: ctx.user_id })
    .select('*')
    .single()
  if (error) throw error
  if (payload.vehicle_id && payload.type === 'vehiculo') {
    await supabase.from('vehicles').update({ last_checklist_at: now() }).eq('id', payload.vehicle_id)
  }
  await logActivity({ entity_type: 'checklist', entity_id: data.id, action: 'creado', description: `${payload.title} creado`, ...ctx })
  await notify({ user_id: null, title: 'Checklist creado', message: payload.title, type: 'info', read: false, link: `/checklists/${data.id}` })
  return data as Checklist
}

export async function reviewChecklist(
  id: string,
  status: Checklist['status'],
  ctx: ActivityContext,
): Promise<void> {
  const patch = { status, reviewed_by: ctx.user_id, reviewed_at: now() }
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const c = db.checklists.find((x) => x.id === id)
    if (!c) throw new Error('Checklist no encontrado')
    Object.assign(c, patch)
    saveDemoDB(db)
    await logActivity({ entity_type: 'checklist', entity_id: id, action: status, description: `${c.title} ${status}`, ...ctx })
    await notify({ user_id: null, title: 'Checklist actualizado', message: `${c.title}: ${status}`, type: status === 'aprobado' ? 'success' : 'warning', read: false, link: `/checklists/${id}` })
    return
  }
  const { error } = await supabase.from('checklists').update(patch).eq('id', id)
  if (error) throw error
  await logActivity({ entity_type: 'checklist', entity_id: id, action: status, description: `Checklist ${status}`, ...ctx })
}

/* --------------------------- Notifications --------------------------- */

export async function listNotifications(): Promise<Notification[]> {
  if (!isSupabaseConfigured) {
    return [...loadDemoDB().notifications].sort((a, b) => b.created_at.localeCompare(a.created_at))
  }
  const { data, error } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50)
  if (error) throw error
  return (data ?? []) as Notification[]
}

export async function markNotificationRead(id: string) {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const n = db.notifications.find((x) => x.id === id)
    if (n) n.read = true
    saveDemoDB(db)
    return
  }
  await supabase.from('notifications').update({ read: true }).eq('id', id)
}

export async function markAllNotificationsRead() {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    db.notifications.forEach((n) => (n.read = true))
    saveDemoDB(db)
    return
  }
  await supabase.from('notifications').update({ read: true }).eq('read', false)
}

export async function listActivity(limit = 20): Promise<ActivityLog[]> {
  if (!isSupabaseConfigured) return loadDemoDB().activity_log.slice(0, limit)
  const { data, error } = await supabase
    .from('activity_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []) as ActivityLog[]
}

/* ------------------------------ Storage ------------------------------- */

export async function uploadSignature(dataUrl: string): Promise<string> {
  if (!isSupabaseConfigured) return dataUrl
  const blob = dataUrlToBlob(dataUrl)
  const path = `${todayISO()}/${uid('firma')}.png`
  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, blob, {
    contentType: 'image/png',
    upsert: false,
  })
  if (error) throw error
  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path)
  return data.publicUrl
}
