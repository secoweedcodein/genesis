import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { DEMO_ACCOUNTS, DEMO_PASSWORD, DEMO_SESSION_KEY } from '@/lib/demo'
import type { Profile, Role } from '@/types'

export const ADMIN_UNLOCK_PASSWORD = 'ADMINISTRACIONGENESIS'
const ADMIN_OVERRIDE_PREFIX = 'genesis_admin_override:'

interface AuthContextValue {
  user: Profile | null
  loading: boolean
  demoMode: boolean
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: string | null; needsConfirmation: boolean }>
  signOut: () => Promise<void>
  elevateToAdmin: (password: string) => Promise<{ error: string | null; warning?: string }>
  can: (permission: Permission) => boolean
}

type Permission =
  | 'manage_users'
  | 'create_work_order'
  | 'edit_work_order'
  | 'delete_work_order'
  | 'approve_work_order'
  | 'execute_work_order'
  | 'close_work_order'
  | 'reopen_work_order'
  | 'assign_work_order'
  | 'upload_work_order_files'
  | 'manage_work_order_materials'
  | 'view_reports'
  | 'approve_checklist'
  | 'create_checklist'
  | 'manage_vehicles'
  | 'manage_machines'

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  admin: [
    'manage_users',
    'create_work_order',
    'edit_work_order',
    'delete_work_order',
    'approve_work_order',
    'execute_work_order',
    'close_work_order',
    'reopen_work_order',
    'assign_work_order',
    'upload_work_order_files',
    'manage_work_order_materials',
    'view_reports',
    'approve_checklist',
    'create_checklist',
    'manage_vehicles',
    'manage_machines',
  ],
  supervisor: [
    'create_work_order',
    'edit_work_order',
    'approve_work_order',
    'execute_work_order',
    'close_work_order',
    'assign_work_order',
    'upload_work_order_files',
    'manage_work_order_materials',
    'view_reports',
    'approve_checklist',
    'create_checklist',
    'manage_vehicles',
    'manage_machines',
  ],
  operador: [
    'execute_work_order',
    'close_work_order',
    'upload_work_order_files',
    'manage_work_order_materials',
    'create_checklist',
  ],
  bodega: ['upload_work_order_files', 'manage_work_order_materials', 'create_checklist'],
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function overrideKey(profile: Pick<Profile, 'id' | 'email'>) {
  return `${ADMIN_OVERRIDE_PREFIX}${profile.id || profile.email}`
}

function withAdminOverride(profile: Profile | null): Profile | null {
  if (!profile) return profile
  try {
    if (localStorage.getItem(overrideKey(profile)) === '1') {
      return { ...profile, role: 'admin' }
    }
  } catch {
    // localStorage may be unavailable (SSR / privacy mode)
  }
  return profile
}

function demoProfile(id: string): Profile | null {
  const acc = DEMO_ACCOUNTS.find((a) => a.id === id)
  if (!acc) return null
  return {
    ...acc,
    phone: '+56 9 1234 5678',
    active: true,
    created_at: new Date().toISOString(),
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const loadSupabaseProfile = useCallback(async (session: Session | null) => {
    if (!session?.user) {
      setUser(null)
      return
    }
    const { data } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
    if (data) {
      setUser(withAdminOverride(data as Profile))
      return
    }
    setUser(
      withAdminOverride({
        id: session.user.id,
        full_name: (session.user.user_metadata?.full_name as string) || session.user.email || 'Usuario',
        email: session.user.email || '',
        role: 'operador',
        cargo: null,
        area: null,
        phone: null,
        active: true,
        created_at: session.user.created_at,
      }),
    )
  }, [])

  useEffect(() => {
    let mounted = true
    async function boot() {
      if (!isSupabaseConfigured) {
        const id = localStorage.getItem(DEMO_SESSION_KEY)
        if (mounted) {
          setUser(withAdminOverride(id ? demoProfile(id) : null))
          setLoading(false)
        }
        return
      }
      const { data } = await supabase.auth.getSession()
      await loadSupabaseProfile(data.session)
      if (mounted) setLoading(false)
    }
    boot()
    if (!isSupabaseConfigured) return () => { mounted = false }

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      loadSupabaseProfile(session)
    })
    return () => {
      mounted = false
      sub.subscription.unsubscribe()
    }
  }, [loadSupabaseProfile])

  const signIn = useCallback(async (email: string, password: string) => {
    if (!isSupabaseConfigured) {
      const acc = DEMO_ACCOUNTS.find((a) => a.email.toLowerCase() === email.toLowerCase())
      if (!acc) return { error: 'No existe una cuenta demo con ese correo.' }
      if (password !== DEMO_PASSWORD) return { error: 'Contraseña incorrecta. Usa "genesis123".' }
      localStorage.setItem(DEMO_SESSION_KEY, acc.id)
      setUser(withAdminOverride(demoProfile(acc.id)))
      return { error: null }
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error ? error.message : null }
  }, [])

  const signUp = useCallback(
    async (email: string, password: string, fullName: string): Promise<{ error: string | null; needsConfirmation: boolean }> => {
      if (!isSupabaseConfigured) {
        return { error: 'El registro solo está disponible con Supabase configurado.', needsConfirmation: false }
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName, role: 'operador' } },
      })
      if (error) return { error: error.message, needsConfirmation: false }
      const needsConfirmation = !data.session && !!data.user
      if (data.session) await loadSupabaseProfile(data.session)
      return { error: null, needsConfirmation }
    },
    [loadSupabaseProfile],
  )

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured) {
      localStorage.removeItem(DEMO_SESSION_KEY)
      setUser(null)
      return
    }
    await supabase.auth.signOut()
    setUser(null)
  }, [])

  const elevateToAdmin = useCallback(
    async (password: string): Promise<{ error: string | null; warning?: string }> => {
      if (!user) return { error: 'Debes iniciar sesión para activar el modo administrador.' }
      if (password !== ADMIN_UNLOCK_PASSWORD) return { error: 'Contraseña de administración incorrecta.' }

      try {
        localStorage.setItem(overrideKey(user), '1')
      } catch {
        // ignore storage errors
      }

      if (!isSupabaseConfigured) {
        setUser((prev) => (prev ? { ...prev, role: 'admin' } : prev))
        return { error: null }
      }

      const { data, error } = await supabase
        .from('profiles')
        .update({ role: 'admin' })
        .eq('id', user.id)
        .select('id, role')
        .maybeSingle()

      setUser((prev) => (prev ? { ...prev, role: 'admin' } : prev))

      if (error || data?.role !== 'admin') {
        return {
          error: null,
          warning:
            'Modo admin activado en este dispositivo. Para guardar cambios en Supabase ejecuta el SQL de rol admin o revisa la migración.',
        }
      }
      return { error: null }
    },
    [user],
  )

  const can = useCallback(
    (permission: Permission) => (user ? ROLE_PERMISSIONS[user.role]?.includes(permission) ?? false : false),
    [user],
  )

  const value = useMemo(
    () => ({ user, loading, demoMode: !isSupabaseConfigured, signIn, signUp, signOut, elevateToAdmin, can }),
    [user, loading, signIn, signUp, signOut, elevateToAdmin, can],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
