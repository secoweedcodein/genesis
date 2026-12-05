import type { ChecklistType, WorkOrderStatus } from '@/types'

export const ROLE_LABELS: Record<string, string> = {
  admin: 'Administrador',
  supervisor: 'Supervisor',
  operador: 'Operador',
  bodega: 'Bodega',
}

export const WORK_ORDER_STATUS: Record<
  string,
  { label: string; className: string; dot: string }
> = {
  borrador: {
    label: 'Borrador',
    className: 'bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300',
    dot: 'bg-slate-400',
  },
  pendiente_aprobacion: {
    label: 'Pendiente de aprobación',
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400',
    dot: 'bg-amber-500',
  },
  aprobada: {
    label: 'Aprobada',
    className: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-400',
    dot: 'bg-sky-500',
  },
  asignada: {
    label: 'Asignada',
    className: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-400',
    dot: 'bg-indigo-500',
  },
  en_ejecucion: {
    label: 'En ejecución',
    className: 'bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-400',
    dot: 'bg-blue-500',
  },
  en_espera: {
    label: 'En espera',
    className: 'bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-400',
    dot: 'bg-violet-500',
  },
  finalizada: {
    label: 'Finalizada',
    className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-400',
    dot: 'bg-emerald-500',
  },
  cerrada: {
    label: 'Cerrada',
    className: 'bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-400',
    dot: 'bg-teal-500',
  },
  cancelada: {
    label: 'Cancelada',
    className: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-400',
    dot: 'bg-red-500',
  },
}

export const WORK_ORDER_TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  borrador: ['pendiente_aprobacion', 'aprobada', 'cancelada'],
  pendiente_aprobacion: ['aprobada', 'borrador', 'cancelada'],
  aprobada: ['asignada', 'cancelada'],
  asignada: ['en_ejecucion', 'aprobada', 'cancelada'],
  en_ejecucion: ['en_espera', 'finalizada', 'cancelada'],
  en_espera: ['en_ejecucion', 'cancelada'],
  finalizada: ['cerrada', 'en_ejecucion', 'cancelada'],
  cerrada: ['finalizada'],
  cancelada: [],
}

export const WORK_ORDER_ACTIVE_STATUSES: WorkOrderStatus[] = [
  'pendiente_aprobacion',
  'aprobada',
  'asignada',
  'en_ejecucion',
  'en_espera',
]

export const WORK_ORDER_CLOSED_STATUSES: WorkOrderStatus[] = ['finalizada', 'cerrada']

export const WORK_TYPE_OPTIONS = [
  { value: 'general', label: 'Trabajo general' },
  { value: 'mantencion', label: 'Mantención' },
  { value: 'montaje', label: 'Montaje' },
  { value: 'reparacion', label: 'Reparación' },
  { value: 'inspeccion', label: 'Inspección' },
  { value: 'traslado', label: 'Traslado / entrega' },
  { value: 'fabricacion', label: 'Fabricación' },
  { value: 'otro', label: 'Otro' },
]

export const MATERIAL_UNITS = [
  'unidad',
  'kg',
  'ton',
  'm',
  'm2',
  'm3',
  'lt',
  'gal',
  'caja',
  'rollo',
  'saco',
  'hora',
]

export const WORK_ORDER_FILE_CATEGORIES: Record<string, { label: string }> = {
  evidencia: { label: 'Evidencia' },
  documento: { label: 'Documento' },
  informe: { label: 'Informe' },
  otro: { label: 'Otro' },
}

export const WORK_ORDER_FILE_MAX_BYTES = 10 * 1024 * 1024
export const WORK_ORDER_FILE_ACCEPT =
  '.jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.xls,.xlsx'
export const WORK_ORDER_FILE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]

export const PRIORITY: Record<string, { label: string; className: string }> = {
  baja: { label: 'Baja', className: 'bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300' },
  media: { label: 'Media', className: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-400' },
  alta: { label: 'Alta', className: 'bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-400' },
  urgente: { label: 'Urgente', className: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-400' },
}

export const VEHICLE_STATUS: Record<string, { label: string; className: string; dot: string }> = {
  operativo: {
    label: 'Operativo',
    className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-400',
    dot: 'bg-emerald-500',
  },
  en_chequeo: {
    label: 'En chequeo',
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400',
    dot: 'bg-amber-500',
  },
  en_mantencion: {
    label: 'En mantención',
    className: 'bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-400',
    dot: 'bg-blue-500',
  },
  fuera_servicio: {
    label: 'Fuera de servicio',
    className: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-400',
    dot: 'bg-red-500',
  },
}

export const MACHINE_STATUS: Record<string, { label: string; className: string }> = {
  en_cargo: { label: 'En cargo', className: 'bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-400' },
  operativa: { label: 'Operativa', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-400' },
  en_mantencion: { label: 'En mantención', className: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400' },
  fuera_servicio: { label: 'Fuera de servicio', className: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-400' },
}

export const CHECKLIST_STATUS: Record<string, { label: string; className: string }> = {
  pendiente: { label: 'Pendiente', className: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400' },
  completado: { label: 'Completado', className: 'bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-400' },
  aprobado: { label: 'Aprobado', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-400' },
  rechazado: { label: 'Rechazado', className: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-400' },
}

export const CHECKLIST_TYPE_LABELS: Record<ChecklistType, string> = {
  vehiculo: 'Checklist de Vehículo',
  bodega: 'Checklist de Bodega (GENESIS C-005)',
  conductor: 'Checklist de Conductor',
  epp: 'Checklist de EPP',
  revision_tecnica: 'Revisión Técnica',
  grua_horquilla: 'Checklist de Grúa Horquilla (GENESIS C-013)',
}

export interface ChecklistOption {
  value: string
  label: string
  tone: 'ok' | 'bad' | 'neutral'
}

export interface ChecklistTemplateItem {
  id: string
  label: string
}

export interface ChecklistTemplateSection {
  id: string
  title: string
  items: ChecklistTemplateItem[]
  withDate?: boolean
}

export interface ChecklistTemplateField {
  id: string
  label: string
  type: 'text' | 'date' | 'textarea'
  placeholder?: string
}

export interface ChecklistTemplate {
  type: ChecklistType
  title: string
  description: string
  icon: string
  options: ChecklistOption[]
  sections: ChecklistTemplateSection[]
  fields: ChecklistTemplateField[]
  needsVehicle: boolean
  showResult: boolean
  generalItems?: string[]
}

const OK_OPTIONS: ChecklistOption[] = [
  { value: 'OK', label: 'OK', tone: 'ok' },
  { value: 'M', label: 'M', tone: 'bad' },
  { value: 'N/A', label: 'N/A', tone: 'neutral' },
]

const SI_NO = (na = false): ChecklistOption[] => [
  { value: 'SI', label: 'Sí', tone: 'ok' },
  { value: 'NO', label: 'No', tone: 'bad' },
  ...(na ? [{ value: 'N/A', label: 'N/A', tone: 'neutral' as const }] : []),
]

export const CHECKLIST_TEMPLATES: Record<ChecklistType, ChecklistTemplate> = {
  vehiculo: {
    type: 'vehiculo',
    title: 'Chequeo Semanal de Vehículo',
    description: 'Inspección integral del estado mecánico, eléctrico y de seguridad del vehículo.',
    icon: 'Car',
    options: OK_OPTIONS,
    needsVehicle: true,
    showResult: false,
    sections: [
      {
        id: 'motor_frenos',
        title: 'Estado Motor y Frenos',
        items: [
          { id: 'nivel_agua', label: 'Nivel de agua' },
          { id: 'nivel_aceite', label: 'Nivel de aceite' },
          { id: 'frenos', label: 'Frenos' },
          { id: 'nivel_hidraulico', label: 'Nivel hidráulico' },
          { id: 'freno_mano', label: 'Freno de mano' },
          { id: 'bateria', label: 'Batería' },
          { id: 'correas', label: 'Correas' },
        ],
      },
      {
        id: 'luces',
        title: 'Luces / Accesorios Eléctricos',
        items: [
          { id: 'luz_baja_alta', label: 'Luz baja / alta' },
          { id: 'bocina', label: 'Bocina' },
          { id: 'intermitentes', label: 'Intermitentes' },
          { id: 'marcha_atras', label: 'Marcha atrás' },
          { id: 'luz_patente', label: 'Luz de patente' },
          { id: 'antena', label: 'Antena' },
          { id: 'radio', label: 'Radio' },
          { id: 'luz_freno', label: 'Luz de freno' },
          { id: 'tercera_luz', label: 'Tercera luz' },
          { id: 'calefaccion', label: 'Calefacción' },
          { id: 'aire_acondicionado', label: 'Aire acondicionado' },
        ],
      },
      {
        id: 'aceites',
        title: 'Revisiones y Cambio de Aceites',
        withDate: true,
        items: [
          { id: 'cambio_aceite_motor', label: 'Cambio aceite motor' },
          { id: 'cambio_filtro_aceite', label: 'Cambio filtro de aceite' },
          { id: 'cambio_filtro_aire', label: 'Cambio filtro de aire' },
          { id: 'cambio_filtro_combustible', label: 'Cambio filtro de combustible' },
          { id: 'revision_frenos', label: 'Revisión de frenos' },
        ],
      },
      {
        id: 'documentos',
        title: 'Documentos y Accesorios',
        items: [
          { id: 'permiso_circulacion', label: 'Permiso de circulación' },
          { id: 'revision_tecnica', label: 'Revisión técnica' },
          { id: 'analisis_gases', label: 'Análisis de gases' },
          { id: 'seguro', label: 'Seguro' },
          { id: 'numero_seguro', label: 'Número de seguro' },
          { id: 'emergencia_genesis', label: 'Emergencia Genesis' },
          { id: 'gata_barrote', label: 'Gata con barrote' },
          { id: 'botiquin', label: 'Botiquín' },
          { id: 'extintor', label: 'Extintor' },
          { id: 'llave_rueda', label: 'Llave de rueda' },
          { id: 'triangulos', label: 'Triángulos' },
        ],
      },
      {
        id: 'neumaticos',
        title: 'Neumáticos / Llantas',
        items: [
          { id: 'delanteros', label: 'Delanteros' },
          { id: 'traseros', label: 'Traseros' },
          { id: 'repuestos', label: 'Repuestos' },
          { id: 'apriete_ruedas', label: 'Apriete de ruedas' },
          { id: 'llantas', label: 'Llantas' },
        ],
      },
      {
        id: 'inspeccion_general',
        title: 'Inspección General',
        items: [
          { id: 'cinturon', label: 'Cinturón' },
          { id: 'chapas_manillas', label: 'Chapas / manillas' },
          { id: 'alzavidrios', label: 'Alzavidrios' },
          { id: 'asientos', label: 'Asientos' },
          { id: 'pedales', label: 'Pedales' },
          { id: 'direccion', label: 'Dirección' },
          { id: 'aseo_general', label: 'Aseo general' },
          { id: 'espejos', label: 'Espejos' },
          { id: 'alarma', label: 'Alarma' },
          { id: 'cierre_centralizado', label: 'Cierre centralizado' },
          { id: 'logo_genesis', label: 'Logo Genesis' },
          { id: 'carroceria', label: 'Carrocería' },
          { id: 'parabrisas', label: 'Parabrisas' },
          { id: 'micas', label: 'Micas traseras / delanteras' },
          { id: 'suspension', label: 'Suspensión trasera / delantera' },
        ],
      },
    ],
    fields: [
      { id: 'realizado_por', label: 'Realizado por', type: 'text' },
      { id: 'cargo', label: 'Cargo', type: 'text' },
    ],
  },
  bodega: {
    type: 'bodega',
    title: 'Checklist de Bodega (GENESIS C-005)',
    description: 'Verificación general de las condiciones de la bodega y sus instalaciones.',
    icon: 'Package',
    options: SI_NO(true),
    needsVehicle: false,
    showResult: false,
    sections: [
      {
        id: 'verificacion_general',
        title: 'Verificación General',
        items: [
          { id: 'orden_aseo', label: 'Orden y aseo general' },
          { id: 'iluminacion', label: 'Iluminación adecuada' },
          { id: 'extintores', label: 'Extintores vigentes' },
          { id: 'senaletica', label: 'Señalética de seguridad' },
          { id: 'rutas_evacuacion', label: 'Rutas de evacuación despejadas' },
          { id: 'estanterias', label: 'Estanterías en buen estado' },
          { id: 'apilamiento', label: 'Apilamiento seguro' },
          { id: 'equipos_electricos', label: 'Equipos eléctricos en buen estado' },
          { id: 'ventilacion', label: 'Ventilación adecuada' },
          { id: 'botiquin', label: 'Botiquín completo' },
          { id: 'epp_disponible', label: 'EPP disponible para el personal' },
        ],
      },
    ],
    fields: [
      { id: 'version', label: 'Versión del documento', type: 'text' },
      { id: 'document_area', label: 'Área del documento', type: 'text' },
      { id: 'preparado_por', label: 'Preparado por', type: 'text' },
      { id: 'revisado_por', label: 'Revisado por', type: 'text' },
      { id: 'aprobado_por', label: 'Aprobado por', type: 'text' },
      { id: 'fecha_revision', label: 'Fecha de revisión', type: 'date' },
      { id: 'fecha_aprobacion', label: 'Fecha de aprobación', type: 'date' },
      { id: 'responsable_bodega', label: 'Persona responsable de la bodega', type: 'text' },
      { id: 'realizado_por', label: 'Realizó (nombre)', type: 'text' },
      { id: 'cargo', label: 'Cargo', type: 'text' },
      { id: 'area', label: 'Área', type: 'text' },
    ],
  },
  conductor: {
    type: 'conductor',
    title: 'Checklist de Conductor',
    description: 'Verificación de documentación, estado del móvil y elementos de protección del conductor.',
    icon: 'UserCheck',
    options: SI_NO(),
    needsVehicle: true,
    showResult: false,
    sections: [
      {
        id: 'datos_conductor',
        title: 'Datos del Conductor',
        items: [
          { id: 'licencia', label: 'Licencia de conducir' },
          { id: 'contrato', label: 'Contrato de trabajo' },
          { id: 'reglamento', label: 'Reglamento interno' },
          { id: 'epp', label: 'E.P.P.' },
          { id: 'derecho_saber', label: 'Derecho a saber' },
          { id: 'induccion_seguridad', label: 'Inducción de seguridad' },
          { id: 'patente', label: 'Patente del vehículo' },
          { id: 'nombre', label: 'Nombre del conductor' },
        ],
      },
      {
        id: 'general',
        title: 'General',
        items: [
          { id: 'espejos', label: 'Espejos' },
          { id: 'luces', label: 'Luces' },
          { id: 'baliza', label: 'Baliza' },
          { id: 'bocina', label: 'Bocina' },
          { id: 'extintor', label: 'Extintor' },
          { id: 'frenos', label: 'Frenos' },
          { id: 'cilindros', label: 'Cilindros' },
          { id: 'neumaticos', label: 'Neumáticos' },
          { id: 'direccion', label: 'Dirección' },
          { id: 'filtracion_aceite', label: 'Filtración de aceite' },
          { id: 'cinturon', label: 'Cinturón de seguridad' },
          { id: 'botiquin', label: 'Botiquín' },
          { id: 'triangulos', label: 'Triángulos' },
          { id: 'gata', label: 'Gata y llave de rueda' },
          { id: 'documentos', label: 'Documentos del vehículo' },
        ],
      },
      {
        id: 'epp_conductor',
        title: 'Elementos de Protección Personal',
        items: [
          { id: 'casco', label: 'Casco' },
          { id: 'guantes', label: 'Guantes' },
          { id: 'antiparras', label: 'Antiparras' },
          { id: 'chaleco', label: 'Chaleco reflectante' },
          { id: 'zapatos', label: 'Zapatos de seguridad' },
        ],
      },
    ],
    fields: [
      { id: 'realizado_por', label: 'Realizó (nombre)', type: 'text' },
      { id: 'cargo', label: 'Cargo', type: 'text' },
      { id: 'area', label: 'Área', type: 'text' },
    ],
  },
  epp: {
    type: 'epp',
    title: 'Checklist de EPP',
    description: 'Control de elementos de protección personal por trabajador.',
    icon: 'HardHat',
    options: SI_NO(),
    needsVehicle: false,
    showResult: true,
    sections: [
      {
        id: 'epp',
        title: 'Elementos de Protección Personal',
        items: [
          { id: 'casco', label: 'Casco' },
          { id: 'guantes', label: 'Guantes' },
          { id: 'antiparras', label: 'Antiparras' },
          { id: 'chaleco', label: 'Chaleco reflectante' },
          { id: 'zapatos', label: 'Zapatos de seguridad' },
        ],
      },
    ],
    fields: [
      { id: 'trabajador', label: 'Trabajador evaluado', type: 'text' },
      { id: 'realizado_por', label: 'Realizó (nombre)', type: 'text' },
      { id: 'cargo', label: 'Cargo', type: 'text' },
      { id: 'area', label: 'Área', type: 'text' },
    ],
  },
  revision_tecnica: {
    type: 'revision_tecnica',
    title: 'Revisión Técnica',
    description: 'Registro del resultado de la revisión técnica del vehículo.',
    icon: 'ClipboardCheck',
    options: SI_NO(),
    needsVehicle: true,
    showResult: true,
    sections: [],
    fields: [
      { id: 'fecha_ultima_revision', label: 'Fecha última revisión técnica', type: 'date' },
      { id: 'realizado_por', label: 'Realizó (nombre)', type: 'text' },
      { id: 'cargo', label: 'Cargo', type: 'text' },
      { id: 'area', label: 'Área', type: 'text' },
    ],
  },
  grua_horquilla: {
    type: 'grua_horquilla',
    title: 'Checklist de Grúa Horquilla',
    description: 'Inspección GENESIS C-013 del conductor, equipo y elementos de protección personal.',
    icon: 'Cog',
    options: SI_NO(true),
    needsVehicle: false,
    showResult: false,
    sections: [
      {
        id: 'general',
        title: 'Revisión general de grúa horquilla',
        items: [
          { id: 'espejos', label: 'Espejos' },
          { id: 'luces', label: 'Luces' },
          { id: 'baliza', label: 'Baliza' },
          { id: 'bocina', label: 'Bocina' },
          { id: 'extintor', label: 'Extintor' },
          { id: 'frenos', label: 'Frenos' },
          { id: 'cilindros', label: 'Cilindros' },
          { id: 'neumaticos', label: 'Neumáticos' },
          { id: 'direccion', label: 'Dirección' },
          { id: 'filtracion_aceite', label: 'Filtración de aceite' },
        ],
      },
      {
        id: 'epp',
        title: 'Elementos de Protección Personal',
        items: [
          { id: 'casco', label: 'Casco' },
          { id: 'guantes', label: 'Guantes' },
          { id: 'antiparras', label: 'Antiparras' },
          { id: 'chaleco_reflectante', label: 'Chaleco reflectante' },
          { id: 'zapatos_seguridad', label: 'Zapatos de seguridad' },
        ],
      },
    ],
    fields: [
      { id: 'licencia', label: 'Licencia', type: 'text' },
      { id: 'contrato', label: 'Contrato', type: 'text' },
      { id: 'reglamento', label: 'Reglamento', type: 'text' },
      { id: 'epp_conductor', label: 'E.P.P. del conductor', type: 'text' },
      { id: 'derecho_saber', label: 'Derecho a saber', type: 'text' },
      { id: 'induccion_seguridad', label: 'Inducción de seguridad', type: 'text' },
      { id: 'patente', label: 'Patente', type: 'text' },
      { id: 'realizado_por', label: 'Nombre del conductor', type: 'text' },
      { id: 'cargo', label: 'Cargo', type: 'text' },
      { id: 'area', label: 'Área', type: 'text' },
    ],
  },
}

export const PDF_HEADER = {
  empresa: 'GENESIS MONTAJE INDUSTRIAL',
  version: 'VERSIÓN 01',
  area: 'ÁREA DE OPERACIONES',
  preparado_por: 'Jefatura de Operaciones',
  revisado_por: 'Prevención de Riesgos',
  aprobado_por: 'Gerencia General',
  revision_date: '2026-01-15',
  approval_date: '2026-01-20',
}

export const WORK_ORDER_ITEM_COUNT = 15

export function blankWorkOrderItems() {
  return Array.from({ length: WORK_ORDER_ITEM_COUNT }, (_, i) => ({
    id: `item-${i + 1}`,
    description: '',
    cost_center: '',
    reference: '',
  }))
}
