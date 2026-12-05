import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ClipboardList,
  Car,
  Cog,
  CheckSquare,
  ArrowUpRight,
  AlertTriangle,
  Activity,
  Plus,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import { listVehicles, listMachines, listChecklists, listActivity } from '@/lib/db'
import { listWorkOrders } from '@/features/work-orders/services/workOrders.service'
import { useAuth } from '@/hooks/useAuth'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  WORK_ORDER_STATUS,
  VEHICLE_STATUS,
  PRIORITY,
  CHECKLIST_TYPE_LABELS,
} from '@/lib/constants'
import { formatDate, cn } from '@/lib/utils'
import type { LucideIcon } from 'lucide-react'

const PIE_COLORS: Record<string, string> = {
  operativo: '#10b981',
  en_chequeo: '#f59e0b',
  en_mantencion: '#3b82f6',
  fuera_servicio: '#ef4444',
}

const BAR_COLORS: Record<string, string> = {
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

function KpiCard({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: LucideIcon
  label: string
  value: number
  hint: string
  tone: string
}) {
  return (
    <Card className="overflow-hidden">
      <CardContent className="flex items-start justify-between p-5">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-1.5 text-3xl font-bold tracking-tight">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        </div>
        <div className={cn('flex h-11 w-11 items-center justify-center rounded-xl', tone)}>
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  )
}

export function DashboardPage() {
  const { user } = useAuth()
  const workOrders = useQuery({ queryKey: ['work-orders'], queryFn: listWorkOrders })
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: listVehicles })
  const machines = useQuery({ queryKey: ['machines'], queryFn: listMachines })
  const checklists = useQuery({ queryKey: ['checklists'], queryFn: listChecklists })
  const activity = useQuery({ queryKey: ['activity'], queryFn: () => listActivity(8) })

  const loading = workOrders.isLoading || vehicles.isLoading || machines.isLoading || checklists.isLoading

  const stats = useMemo(() => {
    const wo = workOrders.data ?? []
    const ve = vehicles.data ?? []
    const ma = machines.data ?? []
    const cl = checklists.data ?? []
    return {
      pendingWO: wo.filter((w) =>
        ['borrador', 'pendiente_aprobacion', 'aprobada', 'asignada'].includes(w.status),
      ).length,
      inCheck: ve.filter((v) => v.status === 'en_chequeo').length,
      inCharge: ma.filter((m) => m.status === 'en_cargo').length,
      pendingChk: cl.filter((c) => c.status === 'pendiente').length,
    }
  }, [workOrders.data, vehicles.data, machines.data, checklists.data])

  const woByStatus = useMemo(() => {
    const list = workOrders.data ?? []
    return Object.keys(WORK_ORDER_STATUS)
      .map((key) => ({ key, name: WORK_ORDER_STATUS[key].label, total: list.filter((w) => w.status === key).length }))
      .filter((d) => d.total > 0)
  }, [workOrders.data])

  const vehiclesByStatus = useMemo(() => {
    const list = vehicles.data ?? []
    return Object.keys(VEHICLE_STATUS)
      .map((key) => ({ key, name: VEHICLE_STATUS[key].label, value: list.filter((v) => v.status === key).length }))
      .filter((d) => d.value > 0)
  }, [vehicles.data])

  const alerts = useMemo(() => {
    const list: Array<{ id: string; title: string; detail: string; tone: string; link: string }> = []
    const today = new Date().toISOString().slice(0, 10)
    ;(workOrders.data ?? []).forEach((w) => {
      if (w.delivery_date && w.delivery_date < today && w.status !== 'finalizada' && w.status !== 'cerrada' && w.status !== 'cancelada') {
        list.push({
          id: `wo-${w.id}`,
          title: `${w.code} con entrega vencida`,
          detail: `Fecha de entrega ${formatDate(w.delivery_date)}`,
          tone: 'text-red-600 dark:text-red-400',
          link: `/work-orders/${w.id}`,
        })
      }
    })
    ;(checklists.data ?? []).forEach((c) => {
      if (c.status === 'pendiente') {
        list.push({
          id: `chk-${c.id}`,
          title: c.title,
          detail: `${CHECKLIST_TYPE_LABELS[c.type]} pendiente de completar`,
          tone: 'text-amber-600 dark:text-amber-400',
          link: `/checklists/${c.id}`,
        })
      }
    })
    return list.slice(0, 5)
  }, [workOrders.data, checklists.data])

  const recentWO = useMemo(() => (workOrders.data ?? []).slice(0, 5), [workOrders.data])

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-80 lg:col-span-2" />
          <Skeleton className="h-80" />
        </div>
      </div>
    )
  }

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title={`Hola, ${user?.full_name?.split(' ')[0] ?? 'equipo'}`}
        subtitle="Resumen general de operaciones de Genesis Montaje Industrial."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/checklists/new">
                <CheckSquare /> Nuevo checklist
              </Link>
            </Button>
            <Button asChild>
              <Link to="/work-orders/new">
                <Plus /> Nueva OT
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          icon={ClipboardList}
          label="OTs pendientes"
          value={stats.pendingWO}
          hint="Órdenes por iniciar"
          tone="bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400"
        />
        <KpiCard
          icon={Car}
          label="Vehículos en chequeo"
          value={stats.inCheck}
          hint="En inspección actualmente"
          tone="bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400"
        />
        <KpiCard
          icon={Cog}
          label="Máquinas en cargo"
          value={stats.inCharge}
          hint="Bajo responsabilidad"
          tone="bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-400"
        />
        <KpiCard
          icon={CheckSquare}
          label="Checklists pendientes"
          value={stats.pendingChk}
          hint="Requieren completarse"
          tone="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Órdenes de trabajo por estado</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/work-orders">Ver todas <ArrowUpRight className="h-3.5 w-3.5" /></Link>
            </Button>
          </CardHeader>
          <CardContent>
            {woByStatus.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">Sin datos aún</div>
            ) : (
              <ResponsiveContainer width="100%" height={264}>
                <BarChart data={woByStatus} barCategoryGap={28}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} tickLine={false} axisLine={false} width={28} />
                  <Tooltip
                    cursor={{ fill: 'hsl(var(--muted))', opacity: 0.4 }}
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid hsl(var(--border))',
                      background: 'hsl(var(--card))',
                      color: 'hsl(var(--foreground))',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="total" radius={[6, 6, 0, 0]}>
                    {woByStatus.map((d) => (
                      <Cell key={d.key} fill={BAR_COLORS[d.key]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Vehículos por estado</CardTitle>
          </CardHeader>
          <CardContent>
            {vehiclesByStatus.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">Sin vehículos</div>
            ) : (
              <ResponsiveContainer width="100%" height={264}>
                <PieChart>
                  <Pie
                    data={vehiclesByStatus}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {vehiclesByStatus.map((d) => (
                      <Cell key={d.key} fill={PIE_COLORS[d.key]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid hsl(var(--border))',
                      background: 'hsl(var(--card))',
                      color: 'hsl(var(--foreground))',
                      fontSize: 12,
                    }}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Órdenes recientes</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/work-orders">Ver todas <ArrowUpRight className="h-3.5 w-3.5" /></Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-1">
            {recentWO.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Sin órdenes registradas</p>}
            {recentWO.map((w) => (
              <Link
                key={w.id}
                to={`/work-orders/${w.id}`}
                className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-accent"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{w.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {w.code} · {w.client}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StatusBadge value={w.priority} map={PRIORITY} />
                  <StatusBadge value={w.status} map={WORK_ORDER_STATUS} />
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-4 w-4 text-amber-500" /> Alertas
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {alerts.length === 0 && (
                <p className="py-4 text-center text-sm text-muted-foreground">Todo en orden</p>
              )}
              {alerts.map((a) => (
                <Link
                  key={a.id}
                  to={a.link}
                  className="block rounded-lg border p-3 transition-colors hover:bg-accent"
                >
                  <p className={cn('text-sm font-medium', a.tone)}>{a.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{a.detail}</p>
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="h-4 w-4 text-brand dark:text-primary" /> Actividad reciente
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {(activity.data ?? []).map((a) => (
                <div key={a.id} className="flex gap-3">
                  <div className="mt-1 flex flex-col items-center">
                    <span className="h-2 w-2 rounded-full bg-brand dark:bg-primary" />
                    <span className="mt-1 h-full w-px bg-border" />
                  </div>
                  <div className="pb-1">
                    <p className="text-sm">{a.description}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.user_name} · {formatDistanceToNow(new Date(a.created_at), { addSuffix: true, locale: es })}
                    </p>
                  </div>
                </div>
              ))}
              {(activity.data ?? []).length === 0 && (
                <p className="py-4 text-center text-sm text-muted-foreground">Sin actividad</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
