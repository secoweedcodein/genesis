import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  ClipboardList,
  Car,
  Cog,
  FileText,
  CheckSquare,
  Users,
  X,
  BarChart3,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Logo } from '@/components/Logo'
import { useAuth } from '@/hooks/useAuth'

const NAV: Array<{
  to: string
  label: string
  icon: typeof LayoutDashboard
  end?: boolean
  adminOnly?: boolean
  permission?: 'view_reports'
}> = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/work-orders', label: 'Órdenes de Trabajo', icon: ClipboardList },
  { to: '/vehicles', label: 'Vehículos', icon: Car },
  { to: '/machines', label: 'Máquinas en Cargo', icon: Cog, end: true },
  { to: '/machines/assignments', label: 'Entrega de Equipos', icon: FileText },
  { to: '/checklists', label: 'Checklists', icon: CheckSquare },
  { to: '/reports', label: 'Reportes', icon: BarChart3, permission: 'view_reports' },
  { to: '/users', label: 'Usuarios', icon: Users, adminOnly: true },
]

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, can } = useAuth()

  return (
    <>
      <div
        className={cn(
          'fixed inset-0 z-40 bg-black/50 transition-opacity lg:hidden',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={onClose}
      />
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r bg-card transition-transform duration-200 lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b px-5">
          <Logo />
          <button onClick={onClose} className="text-muted-foreground lg:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          <p className="px-3 pb-2 pt-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            Operaciones
          </p>
          {NAV.filter(
            (item) =>
              (!item.adminOnly || user?.role === 'admin') && (!item.permission || can(item.permission)),
          ).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onClose}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-brand text-white shadow-sm dark:bg-primary dark:text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t p-4">
          <div className="rounded-lg bg-gradient-to-br from-brand to-brand-light p-4 text-white">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/70">Sistema</p>
            <p className="mt-1 text-sm font-medium">Genesis Montaje v1.0</p>
            <p className="mt-1 text-xs text-white/70">Gestión industrial profesional</p>
          </div>
        </div>
      </aside>
    </>
  )
}
