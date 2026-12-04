import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, Menu, Moon, Sun, LogOut, User, CheckCheck, Monitor, ShieldCheck, KeyRound } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'
import { useAuth } from '@/hooks/useAuth'
import { useThemeStore } from '@/stores/theme'
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '@/lib/db'
import { initials, cn } from '@/lib/utils'
import { ROLE_LABELS } from '@/lib/constants'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'

export function Header({ onMenu }: { onMenu: () => void }) {
  const { user, signOut, demoMode, elevateToAdmin } = useAuth()
  const { theme, toggle, setTheme } = useThemeStore()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [scrolled, setScrolled] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)
  const [adminPassword, setAdminPassword] = useState('')
  const [adminError, setAdminError] = useState<string | null>(null)
  const [adminLoading, setAdminLoading] = useState(false)

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: listNotifications,
    refetchInterval: 30000,
  })
  const unread = notifications.filter((n) => !n.read).length

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  async function handleNotification(id: string, link: string | null) {
    await markNotificationRead(id)
    queryClient.invalidateQueries({ queryKey: ['notifications'] })
    if (link) navigate(link)
  }

  async function handleReadAll() {
    await markAllNotificationsRead()
    queryClient.invalidateQueries({ queryKey: ['notifications'] })
  }

  async function handleAdminUnlock(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setAdminError(null)
    setAdminLoading(true)
    const res = await elevateToAdmin(adminPassword)
    setAdminLoading(false)
    if (res.error) {
      setAdminError(res.error)
      return
    }
    setAdminOpen(false)
    setAdminPassword('')
    toast({
      title: 'Acceso administrador activado',
      description: res.warning ?? 'Ahora tienes todos los permisos de administrador.',
      variant: res.warning ? 'warning' : 'success',
    })
  }

  return (
    <header
      className={cn(
        'sticky top-0 z-30 flex h-16 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur-md transition-shadow lg:px-6',
        scrolled && 'shadow-sm',
      )}
    >
      <button onClick={onMenu} className="rounded-lg p-2 hover:bg-accent lg:hidden">
        <Menu className="h-5 w-5" />
      </button>

      <div className="hidden min-w-0 flex-1 sm:block">
        <p className="truncate text-sm font-medium">Panel de gestión</p>
        <p className="truncate text-xs text-muted-foreground">
          {demoMode ? 'Modo demostración local' : 'Conectado a Supabase'}
        </p>
      </div>
      <div className="flex-1 sm:hidden" />

      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" onClick={toggle} aria-label="Cambiar tema">
          {theme === 'dark' ? <Sun /> : <Moon />}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="relative" aria-label="Notificaciones">
              <Bell />
              {unread > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
                  {unread > 9 ? '9+' : unread}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80">
            <div className="flex items-center justify-between px-2.5 py-2">
              <DropdownMenuLabel className="p-0">Notificaciones</DropdownMenuLabel>
              {unread > 0 && (
                <button
                  onClick={handleReadAll}
                  className="flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Marcar todas
                </button>
              )}
            </div>
            <DropdownMenuSeparator />
            <div className="max-h-80 overflow-y-auto">
              {notifications.length === 0 && (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">Sin notificaciones</p>
              )}
              {notifications.map((n) => (
                <DropdownMenuItem
                  key={n.id}
                  className="flex flex-col items-start gap-0.5 py-2.5"
                  onClick={() => handleNotification(n.id, n.link)}
                >
                  <div className="flex w-full items-center gap-2">
                    <span
                      className={cn(
                        'h-2 w-2 shrink-0 rounded-full',
                        n.read
                          ? 'bg-transparent'
                          : n.type === 'error'
                            ? 'bg-red-500'
                            : n.type === 'success'
                              ? 'bg-emerald-500'
                              : n.type === 'warning'
                                ? 'bg-amber-500'
                                : 'bg-blue-500',
                      )}
                    />
                    <span className="text-sm font-medium">{n.title}</span>
                  </div>
                  <span className="pl-4 text-xs text-muted-foreground">{n.message}</span>
                  <span className="pl-4 text-[10px] text-muted-foreground/70">
                    {formatDistanceToNow(new Date(n.created_at), { addSuffix: true, locale: es })}
                  </span>
                </DropdownMenuItem>
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="ml-1 flex items-center gap-2 rounded-full border p-0.5 pr-2 transition-colors hover:bg-accent">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                {initials(user?.full_name)}
              </span>
              <span className="hidden text-left sm:block">
                <span className="block max-w-[140px] truncate text-xs font-medium">{user?.full_name}</span>
                <span className="block text-[10px] text-muted-foreground">{user ? ROLE_LABELS[user.role] : ''}</span>
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              <div className="flex items-center gap-2">
                <User className="h-4 w-4" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{user?.full_name}</p>
                  <p className="truncate text-xs font-normal text-muted-foreground">{user?.email}</p>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={(e) => {
                e.preventDefault()
                setAdminOpen(true)
              }}
            >
              <ShieldCheck /> Acceso administrador
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
              {theme === 'dark' ? <Sun /> : <Moon />} Tema claro / oscuro
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setTheme('system')}>
              <Monitor /> Usar tema del sistema
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={async () => {
                await signOut()
                navigate('/login')
              }}
            >
              <LogOut /> Cerrar sesión
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog
        open={adminOpen}
        onOpenChange={(open) => {
          setAdminOpen(open)
          if (!open) {
            setAdminPassword('')
            setAdminError(null)
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4" /> Acceso administrador
            </DialogTitle>
            <DialogDescription>
              Ingresa la contraseña de administración para activar todos los permisos en esta cuenta.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAdminUnlock} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="admin-password">Contraseña de administración</Label>
              <Input
                id="admin-password"
                type="password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="••••••••••••"
                autoFocus
                autoComplete="off"
              />
              {adminError && <p className="text-xs text-destructive">{adminError}</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAdminOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" loading={adminLoading} disabled={!adminPassword}>
                <ShieldCheck /> Activar admin
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </header>
  )
}
