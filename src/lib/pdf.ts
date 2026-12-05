import type { jsPDF } from 'jspdf'
import type {
  Checklist,
  MachineAssignment,
  Vehicle,
  WorkOrder,
  WorkOrderFile,
  WorkOrderMaterial,
  WorkOrderStatusHistory,
  WorkOrderUpdateEntry,
  WorkOrderWorker,
} from '@/types'
import {
  CHECKLIST_TEMPLATES,
  PDF_HEADER,
  WORK_ORDER_STATUS,
  PRIORITY,
  CHECKLIST_TYPE_LABELS,
  WORK_ORDER_FILE_CATEGORIES,
  WORK_TYPE_OPTIONS,
} from './constants'
import { formatDate } from './utils'

const BRAND: [number, number, number] = [26, 35, 126]
const LIGHT: [number, number, number] = [238, 240, 250]
const GRAY: [number, number, number] = [110, 115, 130]
const BLACK: [number, number, number] = [30, 32, 40]

const PAGE_W = 210
const PAGE_H = 297
const M = 14
const CONTENT_W = PAGE_W - M * 2

async function toDataUrl(src: string): Promise<string | null> {
  if (!src) return null
  if (src.startsWith('data:')) return src
  try {
    const res = await fetch(src)
    const blob = await res.blob()
    return await new Promise((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(reader.result as string)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

interface Cursor {
  y: number
  page: number
}

function newPage(doc: jsPDF, cursor: Cursor) {
  doc.addPage()
  cursor.page += 1
  cursor.y = M
  drawHeader(doc, cursor)
}

function ensureSpace(doc: jsPDF, cursor: Cursor, needed: number) {
  if (cursor.y + needed > PAGE_H - 18) newPage(doc, cursor)
}

function drawHeader(doc: jsPDF, cursor: Cursor, title?: string) {
  doc.setFillColor(...BRAND)
  doc.rect(0, 0, PAGE_W, 26, 'F')
  doc.setFillColor(255, 213, 79)
  doc.circle(19, 13, 4, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.text('GENESIS', 27, 12)
  doc.setFontSize(7)
  doc.setFont('helvetica', 'normal')
  doc.text('MONTAJE INDUSTRIAL', 27, 17)
  doc.setFontSize(8)
  doc.text(PDF_HEADER.version, PAGE_W - M, 10, { align: 'right' })
  doc.text(PDF_HEADER.area, PAGE_W - M, 14, { align: 'right' })
  if (title) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.text(title, PAGE_W - M, 19, { align: 'right' })
  }
  cursor.y = 34
}

function sectionTitle(doc: jsPDF, cursor: Cursor, text: string) {
  ensureSpace(doc, cursor, 12)
  doc.setFillColor(...LIGHT)
  doc.rect(M, cursor.y, CONTENT_W, 7, 'F')
  doc.setTextColor(...BRAND)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.text(text.toUpperCase(), M + 2, cursor.y + 4.8)
  cursor.y += 10
}

function drawFooter(doc: jsPDF) {
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setDrawColor(...LIGHT)
    doc.setLineWidth(0.4)
    doc.line(M, PAGE_H - 14, PAGE_W - M, PAGE_H - 14)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(...GRAY)
    doc.text('Genesis Montaje Industrial — Documento generado automáticamente', M, PAGE_H - 10)
    doc.text(`Página ${i} de ${pages}`, PAGE_W - M, PAGE_H - 10, { align: 'right' })
  }
}

function infoGrid(doc: jsPDF, cursor: Cursor, rows: Array<[string, string]>) {
  const colW = CONTENT_W / 2
  doc.setFontSize(8)
  rows.forEach(([label, value], idx) => {
    const col = idx % 2
    const x = M + col * colW
    if (col === 0 && idx > 0) cursor.y += 8
    ensureSpace(doc, cursor, 10)
    doc.setTextColor(...GRAY)
    doc.setFont('helvetica', 'normal')
    doc.text(label, x, cursor.y)
    doc.setTextColor(...BLACK)
    doc.setFont('helvetica', 'bold')
    const lines = doc.splitTextToSize(value || '—', colW - 6)
    doc.text(lines[0], x, cursor.y + 4)
  })
  cursor.y += 12
}

/* ------------------------------ Work order ------------------------------ */

export interface WorkOrderPdfExtras {
  workers?: WorkOrderWorker[]
  updates?: WorkOrderUpdateEntry[]
  materials?: WorkOrderMaterial[]
  files?: WorkOrderFile[]
  history?: WorkOrderStatusHistory[]
}

export async function generateWorkOrderPdf(
  order: WorkOrder,
  items?: WorkOrder['items'],
  extras: WorkOrderPdfExtras = {},
) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const cursor: Cursor = { y: M, page: 1 }
  drawHeader(doc, cursor, 'ORDEN DE TRABAJO')
  doc.setTextColor(...BLACK)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text(order.code, M, cursor.y)
  doc.setFontSize(11)
  doc.setFont('helvetica', 'normal')
  doc.text(order.title, M, cursor.y + 6)
  const status = WORK_ORDER_STATUS[order.status]?.label ?? order.status
  const priority = PRIORITY[order.priority]?.label ?? order.priority
  doc.setFontSize(8)
  doc.setTextColor(...GRAY)
  doc.text(`Estado: ${status}    Prioridad: ${priority}`, PAGE_W - M, cursor.y, { align: 'right' })
  cursor.y += 14

  const workType = WORK_TYPE_OPTIONS.find((t) => t.value === order.work_type)?.label ?? order.work_type ?? '—'
  sectionTitle(doc, cursor, 'Información general')
  infoGrid(doc, cursor, [
    ['Solicitado por', order.requested_by],
    ['Cliente', order.client],
    ['Fecha recepción', formatDate(order.reception_date)],
    ['Fecha entrega', formatDate(order.delivery_date)],
    ['Fecha programada', formatDate(order.scheduled_date)],
    ['Fecha inicio', formatDate(order.start_date)],
    ['Tipo de trabajo', workType],
    ['Progreso', `${order.progress}%`],
    ['Ubicación', order.location],
    ['Responsable asignado', order.assigned_to_name || 'Sin asignar'],
    ['Vehículo', order.vehicle_label || '—'],
    ['Maquinaria', order.machine_label || '—'],
  ])

  if (order.description) {
    sectionTitle(doc, cursor, 'Descripción')
    doc.setFontSize(8.5)
    doc.setTextColor(...BLACK)
    doc.setFont('helvetica', 'normal')
    const lines = doc.splitTextToSize(order.description, CONTENT_W)
    ensureSpace(doc, cursor, lines.length * 4 + 4)
    doc.text(lines, M, cursor.y)
    cursor.y += lines.length * 4 + 4
  }

  sectionTitle(doc, cursor, 'Descripción de equipos')
  const tableRows = (items ?? order.items).filter((i) => i.description || i.cost_center || i.reference)
  const rows = tableRows.length ? tableRows : order.items.slice(0, 1)
  const cols = [
    { label: '#', w: 9 },
    { label: 'Descripción', w: CONTENT_W - 9 - 28 - 30 },
    { label: 'C. Costo', w: 28 },
    { label: 'Referencia', w: 30 },
  ]
  const drawHead = () => {
    doc.setFillColor(...BRAND)
    doc.rect(M, cursor.y, CONTENT_W, 7, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    let x = M
    cols.forEach((c) => {
      doc.text(c.label, x + 1.5, cursor.y + 4.6)
      x += c.w
    })
    cursor.y += 7
  }
  drawHead()
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  rows.forEach((item, idx) => {
    const descLines = doc.splitTextToSize(item.description || '—', cols[1].w - 3)
    const h = Math.max(7, descLines.length * 3.6 + 3)
    if (cursor.y + h > PAGE_H - 18) {
      newPage(doc, cursor)
      drawHead()
    }
    if (idx % 2 === 0) {
      doc.setFillColor(248, 249, 252)
      doc.rect(M, cursor.y, CONTENT_W, h, 'F')
    }
    doc.setDrawColor(225, 227, 235)
    doc.rect(M, cursor.y, CONTENT_W, h)
    doc.setTextColor(...BLACK)
    let x = M
    doc.text(String(idx + 1), x + 2, cursor.y + 4.5)
    x += cols[0].w
    doc.text(descLines, x + 1.5, cursor.y + 4.5)
    x += cols[1].w
    doc.text(item.cost_center || '—', x + 1.5, cursor.y + 4.5)
    x += cols[2].w
    doc.text(item.reference || '—', x + 1.5, cursor.y + 4.5)
    cursor.y += h
  })
  cursor.y += 6

  sectionTitle(doc, cursor, 'Datos de recepción')
  infoGrid(doc, cursor, [
    ['Recepcionado por', order.reception?.received_by || '—'],
    ['N° de guía', order.reception?.guide_number || '—'],
    ['Fecha', formatDate(order.reception?.date)],
    ['', ''],
  ])

  if (order.observations) {
    sectionTitle(doc, cursor, 'Observaciones')
    doc.setFontSize(8.5)
    doc.setTextColor(...BLACK)
    const lines = doc.splitTextToSize(order.observations, CONTENT_W)
    ensureSpace(doc, cursor, lines.length * 4 + 4)
    doc.text(lines, M, cursor.y)
    cursor.y += lines.length * 4 + 4
  }

  const listRow = (left: string, right: string, note?: string) => {
    const leftLines = doc.splitTextToSize(left, CONTENT_W - 52)
    const noteLines = note ? doc.splitTextToSize(note, CONTENT_W - 4) : []
    const height = Math.max(5, leftLines.length * 3.8 + noteLines.length * 3.6 + 1.5)
    ensureSpace(doc, cursor, height + 2)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...BLACK)
    doc.text(leftLines, M + 1, cursor.y)
    doc.setTextColor(...GRAY)
    doc.text(right, PAGE_W - M - 1, cursor.y, { align: 'right' })
    if (noteLines.length) {
      doc.setTextColor(...GRAY)
      doc.setFontSize(7.5)
      doc.text(noteLines, M + 3, cursor.y + leftLines.length * 3.8)
    }
    doc.setDrawColor(235, 236, 242)
    doc.line(M, cursor.y + height - 1, PAGE_W - M, cursor.y + height - 1)
    cursor.y += height
  }

  const workers = extras.workers ?? []
  if (workers.length) {
    sectionTitle(doc, cursor, 'Personal asignado')
    workers.forEach((w) => listRow(w.user_name, w.is_lead ? 'Responsable' : 'Trabajador'))
    cursor.y += 3
  }

  const updates = extras.updates ?? []
  if (updates.length) {
    sectionTitle(doc, cursor, 'Avances registrados')
    updates.forEach((u) =>
      listRow(
        `${u.description} (${u.progress}%)`,
        formatDate(u.created_at, true),
        `${u.user_name}${u.observation ? ` · ${u.observation}` : ''}`,
      ),
    )
    cursor.y += 3
  }

  const materials = extras.materials ?? []
  if (materials.length) {
    sectionTitle(doc, cursor, 'Materiales utilizados')
    materials.forEach((m) =>
      listRow(
        `${m.name} — ${m.quantity} ${m.unit}`,
        formatDate(m.created_at),
        [m.description, m.observations].filter(Boolean).join(' · ') || undefined,
      ),
    )
    cursor.y += 3
  }

  const files = extras.files ?? []
  if (files.length) {
    sectionTitle(doc, cursor, 'Evidencias y documentos')
    files.forEach((f) =>
      listRow(
        f.file_name,
        WORK_ORDER_FILE_CATEGORIES[f.category]?.label ?? f.category,
        `${f.uploaded_by_name} · ${formatDate(f.created_at)}`,
      ),
    )
    cursor.y += 3
  }

  const history = extras.history ?? []
  if (history.length) {
    sectionTitle(doc, cursor, 'Historial de estados')
    history.forEach((h) => {
      const from = h.from_status ? WORK_ORDER_STATUS[h.from_status]?.label ?? h.from_status : '—'
      const to = WORK_ORDER_STATUS[h.to_status]?.label ?? h.to_status
      listRow(
        `${from} → ${to}`,
        formatDate(h.created_at, true),
        `${h.changed_by_name}${h.observation ? ` · ${h.observation}` : ''}`,
      )
    })
    cursor.y += 3
  }

  if (order.close_notes || order.close_result || order.cancellation_reason) {
    sectionTitle(doc, cursor, 'Cierre / cancelación')
    if (order.close_notes) infoGrid(doc, cursor, [['Trabajo realizado', order.close_notes]])
    if (order.close_result) infoGrid(doc, cursor, [['Resultado', order.close_result]])
    if (order.cancellation_reason) infoGrid(doc, cursor, [['Motivo de cancelación', order.cancellation_reason]])
  }

  ensureSpace(doc, cursor, 40)
  const sig = await toDataUrl(order.signature_url || '')
  if (sig) {
    try {
      doc.addImage(sig, 'PNG', M, cursor.y, 60, 25)
      cursor.y += 27
    } catch {
      /* ignore invalid image */
    }
  }
  doc.setDrawColor(...BLACK)
  doc.line(M, cursor.y, M + 60, cursor.y)
  doc.setFontSize(8)
  doc.setTextColor(...GRAY)
  doc.text('Firma responsable', M, cursor.y + 4)

  drawFooter(doc)
  doc.save(`${order.code}-orden-de-trabajo.pdf`)
}

/* --------------------------- Work order report --------------------------- */

export async function generateWorkOrdersReportPdf(
  orders: WorkOrder[],
  meta: {
    from: string
    to: string
    avgDurationDays: number
    indicators: {
      total: number
      pending: number
      inProgress: number
      paused: number
      finished: number
      closed: number
      cancelled: number
      overdue: number
    }
  },
) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const cursor: Cursor = { y: M, page: 1 }
  drawHeader(doc, cursor, 'REPORTE DE ÓRDENES DE TRABAJO')

  doc.setTextColor(...BLACK)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text('Reporte general de órdenes de trabajo', M, cursor.y)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(...GRAY)
  doc.text(`Período: ${formatDate(meta.from)} al ${formatDate(meta.to)}`, M, cursor.y + 6)
  cursor.y += 14

  sectionTitle(doc, cursor, 'Resumen')
  infoGrid(doc, cursor, [
    ['Total de órdenes', String(meta.indicators.total)],
    ['Pendientes', String(meta.indicators.pending)],
    ['En ejecución', String(meta.indicators.inProgress)],
    ['En espera', String(meta.indicators.paused)],
    ['Finalizadas', String(meta.indicators.finished)],
    ['Cerradas', String(meta.indicators.closed)],
    ['Canceladas', String(meta.indicators.cancelled)],
    ['Vencidas', String(meta.indicators.overdue)],
    ['Duración media', `${meta.avgDurationDays} días`],
  ])

  sectionTitle(doc, cursor, 'Detalle de órdenes')
  const cols = [
    { label: 'Código', w: 24 },
    { label: 'Título', w: CONTENT_W - 24 - 28 - 34 - 18 },
    { label: 'Estado', w: 28 },
    { label: 'Responsable', w: 34 },
    { label: 'Creada', w: 18 },
  ]
  const drawHead = () => {
    doc.setFillColor(...BRAND)
    doc.rect(M, cursor.y, CONTENT_W, 7, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    let x = M
    cols.forEach((c) => {
      doc.text(c.label, x + 1.5, cursor.y + 4.6)
      x += c.w
    })
    cursor.y += 7
  }
  drawHead()
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.2)
  orders.forEach((o) => {
    const titleLines = doc.splitTextToSize(o.title, cols[1].w - 3)
    const rowH = Math.max(7, titleLines.length * 3.4 + 3)
    if (cursor.y + rowH > PAGE_H - 18) {
      newPage(doc, cursor)
      drawHead()
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.2)
    }
    if (orders.indexOf(o) % 2 === 0) {
      doc.setFillColor(248, 249, 252)
      doc.rect(M, cursor.y, CONTENT_W, rowH, 'F')
    }
    doc.setDrawColor(225, 227, 235)
    doc.rect(M, cursor.y, CONTENT_W, rowH)
    doc.setTextColor(...BLACK)
    let x = M
    doc.text(o.code, x + 1.5, cursor.y + 4.5)
    x += cols[0].w
    doc.text(titleLines, x + 1.5, cursor.y + 4.5)
    x += cols[1].w
    doc.text(WORK_ORDER_STATUS[o.status]?.label ?? o.status, x + 1.5, cursor.y + 4.5)
    x += cols[2].w
    doc.text(o.assigned_to_name || '—', x + 1.5, cursor.y + 4.5)
    x += cols[3].w
    doc.text(formatDate(o.created_at), x + 1.5, cursor.y + 4.5)
    cursor.y += rowH
  })

  drawFooter(doc)
  doc.save(`reporte-ot-${meta.from}-${meta.to}.pdf`)
}

/* ------------------------- Machine assignment ------------------------- */

export async function generateMachineAssignmentPdf(assignment: MachineAssignment, machineName = '') {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const cursor: Cursor = { y: M, page: 1 }
  drawHeader(doc, cursor, 'ENTREGA DE MÁQUINAS Y EQUIPOS')
  doc.setTextColor(...BLACK)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text('Formulario de entrega y recepción', M, cursor.y)
  cursor.y += 10

  sectionTitle(doc, cursor, 'Datos de entrega')
  infoGrid(doc, cursor, [
    ['Solicitado por', assignment.requested_by],
    ['Fecha entrega', formatDate(assignment.delivery_date)],
    ['Equipo asociado', machineName || 'Sin equipo asociado'],
  ])

  sectionTitle(doc, cursor, 'Detalle de equipos')
  const cols = [
    { label: '#', x: M, w: 9 },
    { label: 'Descripción', x: M + 9, w: CONTENT_W - 67 },
    { label: 'C. Costo', x: M + CONTENT_W - 58, w: 28 },
    { label: 'Referencia', x: M + CONTENT_W - 30, w: 30 },
  ]
  const drawTableHeader = () => {
    doc.setFillColor(...BRAND)
    doc.rect(M, cursor.y, CONTENT_W, 7, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    cols.forEach((col) => doc.text(col.label, col.x + 1.5, cursor.y + 4.6))
    cursor.y += 7
  }
  drawTableHeader()
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.5)
  assignment.items.slice(0, 15).forEach((item, index) => {
    const description = doc.splitTextToSize(item.description || '—', cols[1].w - 3)
    const rowHeight = Math.max(7, description.length * 3.6 + 3)
    if (cursor.y + rowHeight > PAGE_H - 18) {
      newPage(doc, cursor)
      drawTableHeader()
    }
    if (index % 2 === 0) {
      doc.setFillColor(248, 249, 252)
      doc.rect(M, cursor.y, CONTENT_W, rowHeight, 'F')
    }
    doc.setDrawColor(225, 227, 235)
    doc.rect(M, cursor.y, CONTENT_W, rowHeight)
    doc.setTextColor(...BLACK)
    doc.text(String(index + 1), cols[0].x + 2, cursor.y + 4.5)
    doc.text(description, cols[1].x + 1.5, cursor.y + 4.5)
    doc.text(item.cost_center || '—', cols[2].x + 1.5, cursor.y + 4.5)
    doc.text(item.reference || '—', cols[3].x + 1.5, cursor.y + 4.5)
    cursor.y += rowHeight
  })
  cursor.y += 6

  sectionTitle(doc, cursor, 'Observaciones')
  doc.setFontSize(8.5)
  doc.setTextColor(...BLACK)
  const observations = doc.splitTextToSize(assignment.observations || 'Sin observaciones.', CONTENT_W)
  ensureSpace(doc, cursor, observations.length * 4 + 5)
  doc.text(observations, M, cursor.y)
  cursor.y += observations.length * 4 + 6

  sectionTitle(doc, cursor, 'Datos de recepción')
  infoGrid(doc, cursor, [
    ['Recepcionado por', assignment.reception?.received_by || '—'],
    ['N° de guía', assignment.reception?.guide_number || '—'],
    ['Fecha', formatDate(assignment.reception?.date)],
    ['', ''],
  ])

  ensureSpace(doc, cursor, 40)
  const signature = await toDataUrl(assignment.signature_url || '')
  if (signature) {
    try {
      doc.addImage(signature, 'PNG', M, cursor.y, 60, 25)
      cursor.y += 27
    } catch {
      /* Ignore invalid signature images so the form can still be exported. */
    }
  }
  doc.setDrawColor(...BLACK)
  doc.line(M, cursor.y, M + 60, cursor.y)
  doc.setFontSize(8)
  doc.setTextColor(...GRAY)
  doc.text('Firma de recepción', M, cursor.y + 4)

  drawFooter(doc)
  doc.save(`entrega-equipos-${assignment.id.slice(0, 8)}.pdf`)
}

/* ------------------------------- Checklist ------------------------------- */

export async function generateChecklistPdf(checklist: Checklist, vehicle?: Vehicle | null, extra?: Record<string, string>) {
  const { jsPDF } = await import('jspdf')
  const template = CHECKLIST_TEMPLATES[checklist.type]
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const cursor: Cursor = { y: M, page: 1 }
  drawHeader(doc, cursor, CHECKLIST_TYPE_LABELS[checklist.type].toUpperCase())

  doc.setTextColor(...BLACK)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text(template.title, M, cursor.y)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...GRAY)
  doc.text(checklist.title, M, cursor.y + 6)
  cursor.y += 12

  sectionTitle(doc, cursor, 'Control del documento')
  const controlRows: Array<[string, string]> = [
    ['Preparado por', checklist.meta?.preparado_por || PDF_HEADER.preparado_por],
    ['Revisado por', checklist.meta?.revisado_por || PDF_HEADER.revisado_por],
    ['Aprobado por', checklist.meta?.aprobado_por || PDF_HEADER.aprobado_por],
    ['Versión', checklist.meta?.version || PDF_HEADER.version],
    ['Área', checklist.meta?.document_area || PDF_HEADER.area],
    ['Estado', checklist.status],
    ['Fecha revisión', formatDate(checklist.meta?.fecha_revision || PDF_HEADER.revision_date)],
    ['Fecha aprobación', formatDate(checklist.meta?.fecha_aprobacion || PDF_HEADER.approval_date)],
  ]
  infoGrid(doc, cursor, controlRows)

  if (vehicle) {
    sectionTitle(doc, cursor, 'Datos del vehículo')
    infoGrid(doc, cursor, [
      ['Marca', vehicle.brand],
      ['Modelo', vehicle.model],
      ['Patente', vehicle.plate],
      ['Kms', vehicle.kms?.toLocaleString('es-CL') ?? '—'],
      ['Fecha', formatDate(checklist.performed_at)],
      ['Hora', new Date(checklist.performed_at).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })],
    ])
  }

  const optionLabel = (value: unknown) => {
    if (value === null || value === undefined || value === '') return '—'
    return String(value)
  }

  for (const section of template.sections) {
    const answers = checklist.data[section.id] ?? []
    sectionTitle(doc, cursor, section.title)
    doc.setFontSize(8)
    for (const item of section.items) {
      const answer = answers.find((a) => a.itemId === item.id)
      ensureSpace(doc, cursor, 6)
      doc.setTextColor(...BLACK)
      doc.setFont('helvetica', 'normal')
      doc.text(item.label, M + 2, cursor.y)
      if (section.withDate) {
        doc.setTextColor(...GRAY)
        doc.text(formatDate((answer?.note as string) || null), M + CONTENT_W - 42, cursor.y)
      }
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(...BRAND)
      doc.text(optionLabel(answer?.value), PAGE_W - M - 2, cursor.y, { align: 'right' })
      doc.setDrawColor(235, 236, 242)
      doc.line(M, cursor.y + 1.6, PAGE_W - M, cursor.y + 1.6)
      cursor.y += 5.5
    }
    cursor.y += 3
  }

  const mergedExtra = { ...(checklist.meta ?? {}), ...(extra ?? {}) }
  const extraEntries = Object.entries(mergedExtra).filter(([k, v]) => k && v)
  if (extraEntries.length) {
    sectionTitle(doc, cursor, 'Datos adicionales')
    infoGrid(doc, cursor, extraEntries as Array<[string, string]>)
  }

  sectionTitle(doc, cursor, 'Observaciones')
  doc.setFontSize(8.5)
  doc.setTextColor(...BLACK)
  const obs = doc.splitTextToSize(checklist.observations || 'Sin observaciones.', CONTENT_W)
  ensureSpace(doc, cursor, obs.length * 4 + 4)
  doc.text(obs, M, cursor.y)
  cursor.y += obs.length * 4 + 6

  sectionTitle(doc, cursor, 'Realizó')
  infoGrid(doc, cursor, [
    ['Nombre', checklist.performed_by || '—'],
    ['Cargo', checklist.performed_cargo || '—'],
    ['Área', checklist.area || '—'],
    ['Fecha', formatDate(checklist.performed_at, true)],
  ])

  ensureSpace(doc, cursor, 40)
  const sig = await toDataUrl(checklist.signature_url || '')
  if (sig) {
    try {
      doc.addImage(sig, 'PNG', M, cursor.y, 60, 25)
      cursor.y += 27
    } catch {
      /* ignore */
    }
  }
  doc.setDrawColor(...BLACK)
  doc.line(M, cursor.y, M + 60, cursor.y)
  doc.setFontSize(8)
  doc.setTextColor(...GRAY)
  doc.text('Firma', M, cursor.y + 4)

  drawFooter(doc)
  doc.save(`${checklist.type}-${checklist.id.slice(0, 8)}.pdf`)
}
