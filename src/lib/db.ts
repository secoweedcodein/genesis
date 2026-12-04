import { isSupabaseConfigured, STORAGE_BUCKET, supabase } from './supabase'
import { dataUrlToBlob, todayISO } from './utils'
import { loadDemoDB, saveDemoDB, uid } from './demo'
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
  WorkOrderStatus,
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

async function logActivity(input: Omit<ActivityLog, 'id' | 'created_at'>) {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    db.activity_log.unshift({ ...input, id: uid('act'), created_at: now() })
    db.activity_log = db.activity_log.slice(0, 200)
    saveDemoDB(db)
    return
  }
  await supabase.from('activity_log').insert(input)
}

async function notify(input: Omit<Notification, 'id' | 'created_at'>) {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    db.notifications.unshift({ ...input, id: uid('ntf'), created_at: now() })
    saveDemoDB(db)
    return
  }
  await supabase.from('notifications').insert(input)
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
  status: WorkOrderStatus
  priority: WorkOrder['priority']
  client: string
  location: string
  assigned_to: string | null
  requested_by: string
  reception_date: string
  delivery_date: string
  observations: string
  reception: WorkOrder['reception']
  items: WorkOrder['items']
  signature_url?: string | null
}

export async function listWorkOrders(): Promise<WorkOrder[]> {
  if (!isSupabaseConfigured) {
    return [...loadDemoDB().work_orders].sort((a, b) => b.created_at.localeCompare(a.created_at))
  }
  const { data, error } = await supabase.from('work_orders').select('*').order('created_at', { ascending: false })
  if (error) throw error
  return resolveNames((data ?? []) as WorkOrder[])
}

export async function getWorkOrder(id: string): Promise<WorkOrder | null> {
  if (!isSupabaseConfigured) {
    return loadDemoDB().work_orders.find((w) => w.id === id) ?? null
  }
  const { data, error } = await supabase.from('work_orders').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) return null
  const [resolved] = await resolveNames([data as WorkOrder])
  return resolved
}

export async function nextWorkOrderCode(): Promise<string> {
  const year = new Date().getFullYear()
  const list = await listWorkOrders()
  const count = list.filter((w) => w.code.includes(String(year))).length + 1
  return `OT-${year}-${String(count).padStart(3, '0')}`
}

export async function createWorkOrder(payload: WorkOrderPayload, ctx: ActivityContext): Promise<WorkOrder> {
  const code = payload.code || (await nextWorkOrderCode())
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const wo: WorkOrder = {
      ...payload,
      id: uid('wo'),
      code,
      signature_url: payload.signature_url ?? null,
      created_by: ctx.user_id,
      created_at: now(),
      updated_at: now(),
    }
    db.work_orders.unshift(wo)
    saveDemoDB(db)
    await logActivity({ entity_type: 'work_order', entity_id: wo.id, action: 'creado', description: `${code} creada`, ...ctx })
    await notify({ user_id: null, title: 'Nueva OT creada', message: `${code} — ${wo.title}`, type: 'info', read: false, link: `/work-orders/${wo.id}` })
    return wo
  }
  const { data, error } = await supabase
    .from('work_orders')
    .insert({ ...payload, code, created_by: ctx.user_id })
    .select('*')
    .single()
  if (error) throw error
  await logActivity({ entity_type: 'work_order', entity_id: data.id, action: 'creado', description: `${code} creada`, ...ctx })
  await notify({ user_id: null, title: 'Nueva OT creada', message: `${code} — ${payload.title}`, type: 'info', read: false, link: `/work-orders/${data.id}` })
  return data as WorkOrder
}

export async function updateWorkOrder(id: string, payload: Partial<WorkOrderPayload>, ctx: ActivityContext): Promise<WorkOrder> {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    const idx = db.work_orders.findIndex((w) => w.id === id)
    if (idx < 0) throw new Error('OT no encontrada')
    const prev = db.work_orders[idx]
    db.work_orders[idx] = { ...prev, ...payload, updated_at: now() }
    saveDemoDB(db)
    await logActivity({ entity_type: 'work_order', entity_id: id, action: 'editado', description: `${prev.code} actualizada`, ...ctx })
    if (payload.status && payload.status !== prev.status) {
      await logActivity({ entity_type: 'work_order', entity_id: id, action: 'estado', description: `${prev.code} cambió a ${payload.status}`, ...ctx })
      await notify({ user_id: null, title: 'OT actualizada', message: `${prev.code} cambió de estado a ${payload.status}`, type: 'info', read: false, link: `/work-orders/${id}` })
    }
    return db.work_orders[idx]
  }
  const { data, error } = await supabase
    .from('work_orders')
    .update({ ...payload, updated_at: now() })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  await logActivity({ entity_type: 'work_order', entity_id: id, action: 'editado', description: `${data.code} actualizada`, ...ctx })
  if (payload.status) {
    await logActivity({ entity_type: 'work_order', entity_id: id, action: 'estado', description: `${data.code} cambió a ${payload.status}`, ...ctx })
    await notify({ user_id: null, title: 'OT actualizada', message: `${data.code} cambió de estado a ${payload.status}`, type: 'info', read: false, link: `/work-orders/${id}` })
  }
  return data as WorkOrder
}

export async function deleteWorkOrder(id: string) {
  if (!isSupabaseConfigured) {
    const db = loadDemoDB()
    db.work_orders = db.work_orders.filter((w) => w.id !== id)
    saveDemoDB(db)
    return
  }
  const { error } = await supabase.from('work_orders').delete().eq('id', id)
  if (error) throw error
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
