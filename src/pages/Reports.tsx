import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Download, FileSpreadsheet, FileText, ShieldAlert } from 'lucide-react'
import { listWorkOrders } from '@/features/work-orders/services/workOrders.service'
import { useAuth } from '@/hooks/useAuth'
import { PageHeader } from '@/components/PageHeader'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/StatusBadge'
import { WORK_ORDER_STATUS } from '@/lib/constants'
import { computeWorkOrderIndicators, isClosedStatus } from '@/lib/work-orders'
import { formatDate } from '@/lib/utils'
import { generateWorkOrdersReportPdf } from '@/lib/pdf'
import type { WorkOrder } from '@/types'

const STATUS_COLORS: Record<string, string> = {
  borrador: '#94a3b8',
  pendiente_aprobacion: '#f59e0b',
  aprobada: '#0ea5e9',
  asignada: '#6366f1',
  en_ejecucion: '#3b82f6',
  en_espera: '#8b5cf6',
  finalizada: '#10b981',
  cerrada: '#14b8a6',
  cancelada: '#ef4444',
}

function defaultRange() {
  const today = new Date()
  const from = new Date(today.getFullYear(), 0, 1)
  return { from: from.toISOString().slice(0, 10), to: today.toISOString().slice(0, 10) }
}

export function ReportsPage() {
  const { can } = useAuth()
  const range = defaultRange()
  const [from, setFrom] = useState(range.from)
  const [to, setTo] = useState(range.to)
  const [generating, setGenerating] = useState(false)
  const workOrders = useQuery({ queryKey: ['work-orders'], queryFn: listWorkOrders })

  const filtered = useMemo(() => {
    const data = workOrders.data ?? []
    return data.filter((o) => {
      const created = o.created_at.slice(0, 10)
      return (!from || created >= from) && (!to || created <= to)
    })
  }, [workOrders.data, from, to])

  const indicators = useMemo(() => computeWorkOrderIndicators(filtered), [filtered])

  const byStatus = useMemo(
    () =>
      Object.keys(WORK_ORDER_STATUS)
        .map((key) => ({ key, name: WORK_ORDER_STATUS[key].label, value: filtered.filter((o) => o.status === key).length }))
        .filter((x) => x.value > 0),
    [filtered],
  )

  const byPriority = useMemo(
    () =>
      ['baja', 'media', 'alta', 'urgente']
        .map((key) => ({ key, name: key, value: filtered.filter((o) => o.priority === key).length }))
        .filter((x) => x.value > 0),
    [filtered],
  )

  const byResponsible = useMemo(() => {
    const map = new Map<string, number>()
    filtered.forEach((o) => {
      const name = o.assigned_to_name || 'Sin asignar'
      map.set(name, (map.get(name) ?? 0) + 1)
    })
    return [...map.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8)
  }, [filtered])

  const byMonth = useMemo(() => {
    const map = new Map<string, number>()
    filtered.forEach((o) => {
      const key = o.created_at.slice(0, 7)
      map.set(key, (map.get(key) ?? 0) + 1)
    })
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => ({ key, value }))
  }, [filtered])

  const avgDurationDays = useMemo(() => {
    const durations = filtered
      .filter((o) => o.started_at && o.finished_at)
      .map((o) => (new Date(o.finished_at!).getTime() - new Date(o.started_at!).getTime()) / 86400000)
    if (!durations.length) return 0
    return Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10
  }, [filtered])

  function exportCsv() {
    const header = ['Código', 'Título', 'Cliente', 'Estado', 'Prioridad', 'Responsable', 'Progreso', 'Creada', 'Finalizada']
    const rows = filtered.map((o) => [
      o.code,
      o.title,
      o.client,
      WORK_ORDER_STATUS[o.status]?.label ?? o.status,
      o.priority,
      o.assigned_to_name ?? '',
      `${o.progress}%`,
      formatDate(o.created_at),
      o.finished_at ? formatDate(o.finished_at) : '',
    ])
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`
    const csv = [header, ...rows].map((r) => r.map(escape).join(';')).join('\r\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `reporte-ot-${from}-${to}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function exportPdf() {
    setGenerating(true)
    try {
      await generateWorkOrdersReportPdf(filtered, { from, to, indicators, avgDurationDays })
    } finally {
      setGenerating(false)
    }
  }

  if (!can('view_reports')) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24">
        <ShieldAlert className="h-10 w-10 text-muted-foreground" />
        <p className="font-medium">No tienes permiso para ver reportes</p>
        <Button variant="outline" asChild>
          <Link to="/">Volver al dashboard</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Reportes"
        subtitle="Análisis de órdenes de trabajo por período, estado, prioridad y responsable."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv} disabled={!filtered.length}>
              <FileSpreadsheet /> CSV
            </Button>
            <Button onClick={exportPdf} loading={generating} disabled={!filtered.length}>
              <FileText /> PDF
            </Button>
          </>
        }
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <Label>Desde</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Hasta</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <p className="pb-2 text-sm text-muted-foreground">
            {filtered.length} órdenes en el período seleccionado.
          </p>
        </div>
      </Card>

      {workOrders.isLoading ? (
        <Skeleton className="h-72" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Stat label="Total OT" value={indicators.total} />
            <Stat label="Pendientes" value={indicators.pending} tone="text-amber-600" />
            <Stat label="En ejecución" value={indicators.inProgress} tone="text-blue-600" />
            <Stat label="Finalizadas / cerradas" value={indicators.finished + indicators.closed} tone="text-emerald-600" />
            <Stat label="Duración media" value={avgDurationDays} suffix="días" />
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Órdenes por estado</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie data={byStatus} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
                      {byStatus.map((entry) => (
                        <Cell key={entry.key} fill={STATUS_COLORS[entry.key] ?? '#94a3b8'} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Órdenes por prioridad</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={byPriority}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" fontSize={12} />
                    <YAxis allowDecimals={false} fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Carga por responsable</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={byResponsible} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} fontSize={12} />
                    <YAxis type="category" dataKey="name" width={140} fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#6366f1" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Tendencia mensual</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={byMonth}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="key" fontSize={12} />
                    <YAxis allowDecimals={false} fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Detalle de órdenes</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="max-h-[480px] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-muted/80 backdrop-blur">
                    <tr className="text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-2 text-left font-semibold">Código</th>
                      <th className="px-4 py-2 text-left font-semibold">Título</th>
                      <th className="px-4 py-2 text-left font-semibold">Estado</th>
                      <th className="px-4 py-2 text-left font-semibold">Responsable</th>
                      <th className="px-4 py-2 text-left font-semibold">Creada</th>
                      <th className="px-4 py-2 text-left font-semibold">Progreso</th>
                    </tr>
                  </thead>
                  <tbody className="table-zebra">
                    {filtered.map((o) => (
                      <tr key={o.id} className="border-b last:border-0">
                        <td className="px-4 py-2.5">
                          <Link className="font-mono text-xs text-primary hover:underline" to={`/work-orders/${o.id}`}>
                            {o.code}
                          </Link>
                        </td>
                        <td className="max-w-[280px] truncate px-4 py-2.5">{o.title}</td>
                        <td className="px-4 py-2.5">
                          <StatusBadge value={o.status} map={WORK_ORDER_STATUS} />
                        </td>
                        <td className="px-4 py-2.5 text-muted-foreground">{o.assigned_to_name || '—'}</td>
                        <td className="px-4 py-2.5 text-muted-foreground">{formatDate(o.created_at)}</td>
                        <td className="px-4 py-2.5">
                          {isClosedStatus(o.status) ? '100%' : `${o.progress}%`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!filtered.length && (
                  <div className="flex flex-col items-center gap-2 py-12 text-sm text-muted-foreground">
                    <Download className="h-6 w-6" />
                    Sin datos en el período seleccionado.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

function Stat({ label, value, suffix, tone }: { label: string; value: number; suffix?: string; tone?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${tone ?? ''}`}>
        {value}
        {suffix ? <span className="ml-1 text-sm font-normal text-muted-foreground">{suffix}</span> : null}
      </p>
    </Card>
  )
}

export type ReportIndicators = ReturnType<typeof computeWorkOrderIndicators>
export type ReportOrder = WorkOrder
