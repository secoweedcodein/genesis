import type {
  ActivityLog,
  Checklist,
  Machine,
  MachineAssignment,
  Notification,
  Profile,
  Vehicle,
  WorkOrder,
  WorkOrderFile,
  WorkOrderMaterial,
  WorkOrderStatus,
  WorkOrderStatusHistory,
  WorkOrderUpdateEntry,
  WorkOrderWorker,
} from '@/types'

export interface DemoDB {
  profiles: Profile[]
  work_orders: WorkOrder[]
  vehicles: Vehicle[]
  machines: Machine[]
  machine_assignments: MachineAssignment[]
  checklists: Checklist[]
  notifications: Notification[]
  activity_log: ActivityLog[]
  work_order_workers: WorkOrderWorker[]
  work_order_status_history: WorkOrderStatusHistory[]
  work_order_updates: WorkOrderUpdateEntry[]
  work_order_materials: WorkOrderMaterial[]
  work_order_files: WorkOrderFile[]
}

const KEY = 'genesis_demo_db_v1'
export const DEMO_SESSION_KEY = 'genesis_demo_session'
export const DEMO_PASSWORD = 'genesis123'

export const DEMO_ACCOUNTS: Array<Pick<Profile, 'id' | 'email' | 'full_name' | 'role' | 'cargo' | 'area'>> = [
  { id: 'demo-admin', email: 'admin@genesis.cl', full_name: 'Camila Rojas', role: 'admin', cargo: 'Gerente de Operaciones', area: 'Administración' },
  { id: 'demo-supervisor', email: 'supervisor@genesis.cl', full_name: 'Diego Fuentes', role: 'supervisor', cargo: 'Supervisor de Montaje', area: 'Operaciones' },
  { id: 'demo-operador', email: 'operador@genesis.cl', full_name: 'Matías Silva', role: 'operador', cargo: 'Operador de Maquinaria', area: 'Terreno' },
  { id: 'demo-bodega', email: 'bodega@genesis.cl', full_name: 'Valentina Soto', role: 'bodega', cargo: 'Encargada de Bodega', area: 'Bodega' },
]

function iso(daysAgo: number, hour = 9) {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  d.setHours(hour, 0, 0, 0)
  return d.toISOString()
}

function dateOnly(daysFromNow: number) {
  const d = new Date()
  d.setDate(d.getDate() + daysFromNow)
  return d.toISOString().slice(0, 10)
}

function items(list: Array<[string, string, string]>) {
  return list.map(([description, cost_center, reference], i) => ({
    id: `item-${i + 1}`,
    description,
    cost_center,
    reference,
  }))
}

const LEGACY_STATUS_MAP: Record<string, WorkOrderStatus> = {
  pendiente: 'pendiente_aprobacion',
  en_progreso: 'en_ejecucion',
  en_revision: 'en_espera',
  completada: 'finalizada',
  cancelada: 'cancelada',
}

function baseOrder(): Omit<WorkOrder, 'id' | 'code' | 'title' | 'description' | 'status' | 'priority' | 'client' | 'location' | 'requested_by' | 'reception_date' | 'delivery_date' | 'created_by' | 'created_at' | 'updated_at' | 'items' | 'reception'> {
  return {
    work_type: 'general',
    assigned_to: null,
    assigned_to_name: null,
    scheduled_date: null,
    start_date: null,
    started_at: null,
    finished_at: null,
    progress: 0,
    vehicle_id: null,
    machine_id: null,
    observations: '',
    signature_url: null,
    approved_at: null,
    approved_by: null,
    closed_at: null,
    closed_by: null,
    close_notes: null,
    close_result: null,
    reopened_at: null,
    reopened_by: null,
    reopen_reason: null,
    cancelled_at: null,
    cancelled_by: null,
    cancellation_reason: null,
  }
}

function seed(): DemoDB {
  const profiles: Profile[] = DEMO_ACCOUNTS.map((a) => ({
    ...a,
    phone: '+56 9 1234 5678',
    active: true,
    created_at: iso(120),
  }))

  const work_orders: WorkOrder[] = [
    {
      ...baseOrder(),
      id: 'wo-1',
      code: 'OT-2026-001',
      title: 'Montaje estructural nave 3',
      description: 'Montaje de pilares y vigas de acero para ampliación de nave industrial.',
      work_type: 'montaje',
      status: 'en_ejecucion',
      priority: 'alta',
      client: 'Minera Los Andes',
      location: 'Sector Norte, Planta 3',
      assigned_to: 'demo-supervisor',
      assigned_to_name: 'Diego Fuentes',
      requested_by: 'Camila Rojas',
      reception_date: dateOnly(-6),
      delivery_date: dateOnly(4),
      scheduled_date: dateOnly(4),
      start_date: dateOnly(-5),
      started_at: iso(5),
      progress: 45,
      observations: 'Coordinar izaje con grúa de 50 toneladas. Uso obligatorio de arnés.',
      reception: { received_by: 'Diego Fuentes', guide_number: 'G-2026-0091', date: dateOnly(-6) },
      items: items([
        ['Pilares HEB 300 x 6m', 'CC-100', 'REF-001'],
        ['Vigas IPE 240 x 8m', 'CC-100', 'REF-002'],
        ['Placas base 400x400', 'CC-101', 'REF-003'],
        ['Pernos de anclaje M24', 'CC-101', 'REF-004'],
        ['Cartelas de refuerzo', 'CC-100', 'REF-005'],
      ]),
      created_by: 'demo-admin',
      created_at: iso(6),
      updated_at: iso(1),
    },
    {
      ...baseOrder(),
      id: 'wo-2',
      code: 'OT-2026-002',
      title: 'Mantención preventiva grúa horquilla',
      description: 'Revisión completa y cambio de aceites de grúa horquilla Toyota.',
      work_type: 'mantencion',
      status: 'pendiente_aprobacion',
      priority: 'media',
      client: 'Logística Central',
      location: 'Bodega A',
      assigned_to: 'demo-operador',
      assigned_to_name: 'Matías Silva',
      requested_by: 'Valentina Soto',
      reception_date: dateOnly(-2),
      delivery_date: dateOnly(6),
      scheduled_date: dateOnly(6),
      observations: '',
      reception: { received_by: 'Valentina Soto', guide_number: 'G-2026-0104', date: dateOnly(-2) },
      items: items([
        ['Filtro de aceite', 'CC-200', 'REF-010'],
        ['Aceite hidráulico 20L', 'CC-200', 'REF-011'],
        ['Filtro de aire', 'CC-200', 'REF-012'],
      ]),
      created_by: 'demo-supervisor',
      created_at: iso(2),
      updated_at: iso(2),
    },
    {
      ...baseOrder(),
      id: 'wo-3',
      code: 'OT-2026-003',
      title: 'Instalación eléctrica tablero principal',
      description: 'Cableado y conexión de tablero eléctrico de fuerza.',
      work_type: 'montaje',
      status: 'en_espera',
      priority: 'urgente',
      client: 'Agroindustrial Sur',
      location: 'Planta de proceso',
      assigned_to: 'demo-supervisor',
      assigned_to_name: 'Diego Fuentes',
      requested_by: 'Camila Rojas',
      reception_date: dateOnly(-12),
      delivery_date: dateOnly(-1),
      scheduled_date: dateOnly(-2),
      start_date: dateOnly(-10),
      started_at: iso(10),
      progress: 60,
      observations: 'Pendiente certificación SEC.',
      reception: { received_by: 'Diego Fuentes', guide_number: 'G-2026-0077', date: dateOnly(-12) },
      items: items([
        ['Tablero eléctrico 24 polos', 'CC-300', 'REF-020'],
        ['Cable 3x16 AWG', 'CC-300', 'REF-021'],
        ['Interruptor diferencial', 'CC-301', 'REF-022'],
      ]),
      created_by: 'demo-admin',
      created_at: iso(12),
      updated_at: iso(1),
    },
    {
      ...baseOrder(),
      id: 'wo-4',
      code: 'OT-2026-004',
      title: 'Reparación de pasarela peatonal',
      description: 'Reemplazo de barandas y pintura de pasarela.',
      work_type: 'reparacion',
      status: 'finalizada',
      priority: 'baja',
      client: 'Minera Los Andes',
      location: 'Sector Norte',
      assigned_to: 'demo-operador',
      assigned_to_name: 'Matías Silva',
      requested_by: 'Camila Rojas',
      reception_date: dateOnly(-20),
      delivery_date: dateOnly(-10),
      scheduled_date: dateOnly(-10),
      start_date: dateOnly(-18),
      started_at: iso(18),
      finished_at: iso(10),
      progress: 100,
      close_notes: 'Se reemplazaron barandas y se aplicó pintura anticorrosiva.',
      close_result: 'Trabajo conforme, sin observaciones.',
      observations: 'Trabajo entregado conforme.',
      reception: { received_by: 'Matías Silva', guide_number: 'G-2026-0054', date: dateOnly(-20) },
      items: items([
        ['Baranda metálica 6m', 'CC-100', 'REF-030'],
        ['Pintura anticorrosiva', 'CC-102', 'REF-031'],
      ]),
      created_by: 'demo-supervisor',
      created_at: iso(20),
      updated_at: iso(10),
    },
    {
      ...baseOrder(),
      id: 'wo-5',
      code: 'OT-2026-005',
      title: 'Fabricación de plataforma de carga',
      description: 'Construcción de plataforma metálica para carga pesada.',
      work_type: 'fabricacion',
      status: 'borrador',
      priority: 'alta',
      client: 'Transportes Vega',
      location: 'Taller central',
      requested_by: 'Valentina Soto',
      reception_date: dateOnly(0),
      delivery_date: dateOnly(12),
      scheduled_date: dateOnly(12),
      observations: '',
      reception: { received_by: 'Valentina Soto', guide_number: 'G-2026-0110', date: dateOnly(0) },
      items: items([
        ['Plancha de acero 6mm', 'CC-400', 'REF-040'],
        ['Perfil cuadrado 50x50', 'CC-400', 'REF-041'],
      ]),
      created_by: 'demo-admin',
      created_at: iso(0),
      updated_at: iso(0),
    },
  ]

  const vehicles: Vehicle[] = [
    {
      id: 'veh-1',
      plate: 'BCD-421',
      brand: 'Toyota',
      model: 'Hilux',
      year: 2022,
      kms: 48920,
      status: 'operativo',
      assigned_to: 'demo-operador',
      assigned_to_name: 'Matías Silva',
      last_checklist_at: iso(3),
      created_at: iso(300),
    },
    {
      id: 'veh-2',
      plate: 'KLJ-882',
      brand: 'Nissan',
      model: 'Navara',
      year: 2020,
      kms: 91230,
      status: 'en_chequeo',
      assigned_to: 'demo-supervisor',
      assigned_to_name: 'Diego Fuentes',
      last_checklist_at: iso(1),
      created_at: iso(400),
    },
    {
      id: 'veh-3',
      plate: 'FTR-119',
      brand: 'Chevrolet',
      model: 'D-Max',
      year: 2023,
      kms: 22150,
      status: 'en_mantencion',
      assigned_to: null,
      assigned_to_name: null,
      last_checklist_at: iso(8),
      created_at: iso(200),
    },
    {
      id: 'veh-4',
      plate: 'PQS-707',
      brand: 'Mitsubishi',
      model: 'L200',
      year: 2018,
      kms: 145800,
      status: 'fuera_servicio',
      assigned_to: null,
      assigned_to_name: null,
      last_checklist_at: iso(30),
      created_at: iso(700),
    },
  ]

  const machines: Machine[] = [
    { id: 'mach-1', code: 'MQ-001', name: 'Grúa horquilla', brand: 'Toyota', model: '8FG25', serial: 'TY-88213', location: 'Bodega A', status: 'en_cargo', assigned_to: 'demo-bodega', created_at: iso(250) },
    { id: 'mach-2', code: 'MQ-002', name: 'Generador eléctrico', brand: 'Cummins', model: 'C150', serial: 'CM-55120', location: 'Planta 2', status: 'operativa', assigned_to: 'demo-supervisor', created_at: iso(320) },
    { id: 'mach-3', code: 'MQ-003', name: 'Compresor de aire', brand: 'Atlas Copco', model: 'XAHS', serial: 'AC-77192', location: 'Taller', status: 'en_mantencion', assigned_to: 'demo-operador', created_at: iso(410) },
    { id: 'mach-4', code: 'MQ-004', name: 'Soldadora MIG', brand: 'Lincoln', model: 'PowerMIG', serial: 'LN-33108', location: 'Taller central', status: 'en_cargo', assigned_to: 'demo-operador', created_at: iso(150) },
  ]

  const checklists: Checklist[] = [
    {
      id: 'chk-1',
      type: 'vehiculo',
      title: 'Checklist Vehículo BCD-421',
      status: 'completado',
      vehicle_id: 'veh-1',
      work_order_id: null,
      result: null,
      data: {
        motor_frenos: [
          { itemId: 'nivel_agua', value: 'OK' },
          { itemId: 'nivel_aceite', value: 'OK' },
          { itemId: 'frenos', value: 'OK' },
          { itemId: 'nivel_hidraulico', value: 'OK' },
          { itemId: 'freno_mano', value: 'OK' },
          { itemId: 'bateria', value: 'OK' },
          { itemId: 'correas', value: 'OK' },
        ],
      },
      meta: {},
      observations: 'Vehículo en buen estado general.',
      performed_by: 'Matías Silva',
      performed_cargo: 'Operador',
      area: 'Terreno',
      performed_at: iso(3),
      signature_url: null,
      reviewed_by: null,
      reviewed_at: null,
      created_by: 'demo-operador',
      created_at: iso(3),
    },
    {
      id: 'chk-2',
      type: 'bodega',
      title: 'Checklist de Bodega',
      status: 'pendiente',
      vehicle_id: null,
      work_order_id: null,
      result: null,
      data: {},
      meta: {},
      observations: '',
      performed_by: 'Valentina Soto',
      performed_cargo: 'Encargada de Bodega',
      area: 'Bodega',
      performed_at: iso(1),
      signature_url: null,
      reviewed_by: null,
      reviewed_at: null,
      created_by: 'demo-bodega',
      created_at: iso(1),
    },
    {
      id: 'chk-3',
      type: 'epp',
      title: 'Checklist EPP - Cuadrilla Norte',
      status: 'aprobado',
      vehicle_id: null,
      work_order_id: 'wo-1',
      result: 'si',
      data: {
        epp: [
          { itemId: 'casco', value: 'SI' },
          { itemId: 'guantes', value: 'SI' },
          { itemId: 'antiparras', value: 'SI' },
          { itemId: 'chaleco', value: 'SI' },
          { itemId: 'zapatos', value: 'SI' },
        ],
      },
      meta: {},
      observations: 'Todo el personal cuenta con EPP completo.',
      performed_by: 'Diego Fuentes',
      performed_cargo: 'Supervisor de Montaje',
      area: 'Operaciones',
      performed_at: iso(2),
      signature_url: null,
      reviewed_by: 'demo-admin',
      reviewed_at: iso(2),
      created_by: 'demo-supervisor',
      created_at: iso(2),
    },
    {
      id: 'chk-4',
      type: 'conductor',
      title: 'Checklist Conductor KLJ-882',
      status: 'pendiente',
      vehicle_id: 'veh-2',
      work_order_id: null,
      result: null,
      data: {},
      meta: {},
      observations: '',
      performed_by: 'Diego Fuentes',
      performed_cargo: 'Supervisor de Montaje',
      area: 'Operaciones',
      performed_at: iso(1),
      signature_url: null,
      reviewed_by: null,
      reviewed_at: null,
      created_by: 'demo-supervisor',
      created_at: iso(1),
    },
    {
      id: 'chk-5',
      type: 'revision_tecnica',
      title: 'Revisión Técnica FTR-119',
      status: 'completado',
      vehicle_id: 'veh-3',
      work_order_id: null,
      result: 'si',
      data: {},
      meta: {},
      observations: 'Aprobada sin observaciones.',
      performed_by: 'Matías Silva',
      performed_cargo: 'Operador',
      area: 'Terreno',
      performed_at: iso(8),
      signature_url: null,
      reviewed_by: null,
      reviewed_at: null,
      created_by: 'demo-operador',
      created_at: iso(8),
    },
  ]

  const work_order_workers: WorkOrderWorker[] = [
    {
      id: 'wow-1', work_order_id: 'wo-1', user_id: 'demo-supervisor', user_name: 'Diego Fuentes',
      is_lead: true, assigned_by: 'demo-admin', assigned_by_name: 'Camila Rojas',
      assigned_at: iso(5), removed_at: null, removed_by: null, removed_by_name: '',
    },
    {
      id: 'wow-2', work_order_id: 'wo-1', user_id: 'demo-operador', user_name: 'Matías Silva',
      is_lead: false, assigned_by: 'demo-admin', assigned_by_name: 'Camila Rojas',
      assigned_at: iso(5), removed_at: null, removed_by: null, removed_by_name: '',
    },
    {
      id: 'wow-3', work_order_id: 'wo-2', user_id: 'demo-operador', user_name: 'Matías Silva',
      is_lead: true, assigned_by: 'demo-supervisor', assigned_by_name: 'Diego Fuentes',
      assigned_at: iso(2), removed_at: null, removed_by: null, removed_by_name: '',
    },
    {
      id: 'wow-4', work_order_id: 'wo-3', user_id: 'demo-supervisor', user_name: 'Diego Fuentes',
      is_lead: true, assigned_by: 'demo-admin', assigned_by_name: 'Camila Rojas',
      assigned_at: iso(10), removed_at: null, removed_by: null, removed_by_name: '',
    },
    {
      id: 'wow-5', work_order_id: 'wo-4', user_id: 'demo-operador', user_name: 'Matías Silva',
      is_lead: true, assigned_by: 'demo-supervisor', assigned_by_name: 'Diego Fuentes',
      assigned_at: iso(18), removed_at: null, removed_by: null, removed_by_name: '',
    },
  ]

  const work_order_status_history: WorkOrderStatusHistory[] = [
    { id: 'wsh-1', work_order_id: 'wo-1', from_status: 'borrador', to_status: 'pendiente_aprobacion', changed_by: 'demo-admin', changed_by_name: 'Camila Rojas', observation: 'Solicitud registrada', created_at: iso(6) },
    { id: 'wsh-2', work_order_id: 'wo-1', from_status: 'pendiente_aprobacion', to_status: 'aprobada', changed_by: 'demo-admin', changed_by_name: 'Camila Rojas', observation: 'Aprobada por jefatura', created_at: iso(6, 11) },
    { id: 'wsh-3', work_order_id: 'wo-1', from_status: 'aprobada', to_status: 'asignada', changed_by: 'demo-admin', changed_by_name: 'Camila Rojas', observation: 'Asignada a cuadrilla norte', created_at: iso(5) },
    { id: 'wsh-4', work_order_id: 'wo-1', from_status: 'asignada', to_status: 'en_ejecucion', changed_by: 'demo-supervisor', changed_by_name: 'Diego Fuentes', observation: 'Inicio de trabajos en terreno', created_at: iso(5, 10) },
    { id: 'wsh-5', work_order_id: 'wo-2', from_status: 'borrador', to_status: 'pendiente_aprobacion', changed_by: 'demo-supervisor', changed_by_name: 'Diego Fuentes', observation: '', created_at: iso(2) },
    { id: 'wsh-6', work_order_id: 'wo-3', from_status: 'en_ejecucion', to_status: 'en_espera', changed_by: 'demo-supervisor', changed_by_name: 'Diego Fuentes', observation: 'En espera de certificación SEC', created_at: iso(1) },
    { id: 'wsh-7', work_order_id: 'wo-4', from_status: 'en_ejecucion', to_status: 'finalizada', changed_by: 'demo-operador', changed_by_name: 'Matías Silva', observation: 'Trabajo terminado', created_at: iso(10) },
  ]

  const work_order_updates: WorkOrderUpdateEntry[] = [
    { id: 'wup-1', work_order_id: 'wo-1', description: 'Montaje de pilares completado en eje 1-2', observation: 'Sin novedades', progress: 30, status: 'en_ejecucion', user_id: 'demo-supervisor', user_name: 'Diego Fuentes', created_at: iso(3) },
    { id: 'wup-2', work_order_id: 'wo-1', description: 'Instalación de vigas y placas base', observation: 'Se solicita grúa para próxima jornada', progress: 45, status: 'en_ejecucion', user_id: 'demo-supervisor', user_name: 'Diego Fuentes', created_at: iso(1) },
    { id: 'wup-3', work_order_id: 'wo-3', description: 'Cableado de tablero al 60%', observation: 'Pendiente inspección SEC', progress: 60, status: 'en_espera', user_id: 'demo-supervisor', user_name: 'Diego Fuentes', created_at: iso(2) },
  ]

  const work_order_materials: WorkOrderMaterial[] = [
    { id: 'wom-1', work_order_id: 'wo-1', name: 'Pernos de anclaje M24', description: 'Pernos de alta resistencia', quantity: 32, unit: 'unidad', observations: '', inventory_item_id: null, registered_by: 'demo-supervisor', registered_by_name: 'Diego Fuentes', created_at: iso(2) },
    { id: 'wom-2', work_order_id: 'wo-1', name: 'Electrodos 6013', description: 'Electrodos para soldadura', quantity: 5, unit: 'kg', observations: 'Consumo de soldadura estructural', inventory_item_id: null, registered_by: 'demo-operador', registered_by_name: 'Matías Silva', created_at: iso(1) },
  ]

  const work_order_files: WorkOrderFile[] = []

  const notifications: Notification[] = [
    {
      id: 'ntf-1',
      user_id: null,
      title: 'OT en espera',
      message: 'La OT-2026-003 se encuentra en espera de certificación.',
      type: 'warning',
      read: false,
      link: '/work-orders/wo-3',
      created_at: iso(1, 10),
    },
    {
      id: 'ntf-2',
      user_id: null,
      title: 'Checklist pendiente',
      message: 'Checklist de bodega pendiente de completar.',
      type: 'info',
      read: false,
      link: '/checklists',
      created_at: iso(1, 8),
    },
    {
      id: 'ntf-3',
      user_id: null,
      title: 'OT finalizada',
      message: 'La OT-2026-004 fue finalizada correctamente.',
      type: 'success',
      read: true,
      link: '/work-orders/wo-4',
      created_at: iso(10, 16),
    },
  ]

  const activity_log: ActivityLog[] = [
    { id: 'act-1', entity_type: 'work_order', entity_id: 'wo-3', action: 'estado', description: 'OT-2026-003 cambió a en_espera', user_id: 'demo-supervisor', user_name: 'Diego Fuentes', created_at: iso(1, 11) },
    { id: 'act-2', entity_type: 'checklist', entity_id: 'chk-3', action: 'aprobado', description: 'Checklist EPP aprobado', user_id: 'demo-admin', user_name: 'Camila Rojas', created_at: iso(2, 15) },
    { id: 'act-3', entity_type: 'work_order', entity_id: 'wo-4', action: 'estado', description: 'OT-2026-004 marcada como finalizada', user_id: 'demo-supervisor', user_name: 'Diego Fuentes', created_at: iso(10, 16) },
    { id: 'act-4', entity_type: 'checklist', entity_id: 'chk-1', action: 'creado', description: 'Checklist Vehículo BCD-421 completado', user_id: 'demo-operador', user_name: 'Matías Silva', created_at: iso(3, 9) },
  ]

  return {
    profiles,
    work_orders,
    vehicles,
    machines,
    machine_assignments: [],
    checklists,
    notifications,
    activity_log,
    work_order_workers,
    work_order_status_history,
    work_order_updates,
    work_order_materials,
    work_order_files,
  }
}

function upgradeWorkOrder(order: WorkOrder): WorkOrder {
  const status = LEGACY_STATUS_MAP[order.status as string] ?? order.status
  return {
    ...baseOrder(),
    ...order,
    status,
    work_type: order.work_type ?? 'general',
    progress: typeof order.progress === 'number' ? order.progress : status === 'finalizada' ? 100 : 0,
    scheduled_date: order.scheduled_date ?? order.delivery_date ?? null,
  }
}

function upgradeDB(stored: Partial<DemoDB>): DemoDB {
  const seedDB = seed()
  const work_orders = (stored.work_orders ?? seedDB.work_orders).map(upgradeWorkOrder)
  return {
    profiles: stored.profiles ?? seedDB.profiles,
    work_orders,
    vehicles: stored.vehicles ?? seedDB.vehicles,
    machines: stored.machines ?? seedDB.machines,
    machine_assignments: stored.machine_assignments ?? [],
    checklists: stored.checklists ?? seedDB.checklists,
    notifications: stored.notifications ?? seedDB.notifications,
    activity_log: stored.activity_log ?? seedDB.activity_log,
    work_order_workers: stored.work_order_workers ?? seedDB.work_order_workers,
    work_order_status_history: stored.work_order_status_history ?? seedDB.work_order_status_history,
    work_order_updates: stored.work_order_updates ?? seedDB.work_order_updates,
    work_order_materials: stored.work_order_materials ?? seedDB.work_order_materials,
    work_order_files: stored.work_order_files ?? [],
  }
}

export function loadDemoDB(): DemoDB {
  if (typeof window === 'undefined') return seed()
  const raw = window.localStorage.getItem(KEY)
  if (!raw) {
    const db = seed()
    window.localStorage.setItem(KEY, JSON.stringify(db))
    return db
  }
  try {
    const db = upgradeDB(JSON.parse(raw) as Partial<DemoDB>)
    window.localStorage.setItem(KEY, JSON.stringify(db))
    return db
  } catch {
    const db = seed()
    window.localStorage.setItem(KEY, JSON.stringify(db))
    return db
  }
}

export function saveDemoDB(db: DemoDB) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(KEY, JSON.stringify(db))
}

export function resetDemoDB() {
  const db = seed()
  saveDemoDB(db)
  return db
}

export function uid(prefix = 'id') {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`
}
