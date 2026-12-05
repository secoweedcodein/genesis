import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabaseAnonKey && !supabaseUrl.includes('your-project-ref'),
)

/**
 * The app gracefully degrades to a local demo mode when Supabase env vars are
 * not provided, so the UI can be explored before a backend is connected.
 */
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : (createClient('https://placeholder.supabase.co', 'placeholder-anon-key', {
      auth: { persistSession: false, autoRefreshToken: false },
    }) as ReturnType<typeof createClient>)

export const STORAGE_BUCKET = 'signatures'
export const WORK_ORDER_BUCKET = 'work-order-files'
