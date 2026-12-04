import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '@/lib/demo'
import { loginSchema, type LoginValues } from '@/lib/validations'
import { ROLE_LABELS } from '@/lib/constants'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export function LoginPage() {
  const { signIn, demoMode } = useAuth()
  const navigate = useNavigate()
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [quick, setQuick] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } })

  async function onSubmit(values: LoginValues) {
    setError(null)
    const res = await signIn(values.email, values.password)
    if (res.error) setError(res.error)
    else navigate('/')
  }

  async function demoLogin(email: string) {
    setQuick(email)
    setValue('email', email)
    setValue('password', DEMO_PASSWORD)
    const res = await signIn(email, DEMO_PASSWORD)
    if (res.error) setError(res.error)
    else navigate('/')
    setQuick(null)
  }

  return (
    <div className="flex min-h-screen">
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-brand p-10 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-light/40 blur-3xl" />
        <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-amber-400/10 blur-3xl" />
        <Logo light />
        <div className="relative z-10 max-w-md">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/90">
            <ShieldCheck className="h-3.5 w-3.5" /> Plataforma de gestiÃ³n industrial
          </span>
          <h1 className="mt-5 text-4xl font-bold leading-tight">
            Control total de tus operaciones de montaje.
          </h1>
          <p className="mt-4 text-white/70">
            Ã“rdenes de trabajo, vehÃ­culos, maquinaria y checklists de seguridad en un solo lugar.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-4">
            {[
              ['OT', 'Ã“rdenes de trabajo'],
              ['QA', 'Checklists'],
              ['PDF', 'Reportes'],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-white/15 bg-white/5 p-3">
                <p className="text-lg font-bold">{k}</p>
                <p className="text-xs text-white/60">{v}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="relative z-10 text-xs text-white/50">
          Â© {new Date().getFullYear()} Genesis Montaje Industrial
        </p>
      </div>

      <div className="flex w-full items-center justify-center bg-muted/30 p-6 lg:w-1/2">
        <div className="w-full max-w-md">
          <div className="mb-8 flex justify-center lg:hidden">
            <Logo />
          </div>
          <Card className="p-7">
            <div className="mb-6">
              <h2 className="text-2xl font-bold">Iniciar sesiÃ³n</h2>
              <p className="mt-1 text-sm text-muted-foreground">Accede con tu cuenta corporativa.</p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Correo electrÃ³nico</Label>
                <Input id="email" type="email" placeholder="nombre@genesis.cl" autoComplete="email" {...register('email')} />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">ContraseÃ±a</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={show ? 'text' : 'password'}
                    placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
                    autoComplete="current-password"
                    className="pr-10"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  >
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
              </div>

              {error && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" loading={isSubmitting}>
                Ingresar
              </Button>
            </form>

            {demoMode && (
              <div className="mt-6 border-t pt-5">
                <p className="text-center text-xs font-medium text-muted-foreground">
                  Modo demostraciÃ³n â€” elige un perfil
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => demoLogin(acc.email)}
                      disabled={quick !== null}
                      className={cn(
                        'flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors hover:border-brand hover:bg-accent',
                        quick === acc.email && 'opacity-60',
                      )}
                    >
                      <span className="text-xs font-semibold">{ROLE_LABELS[acc.role]}</span>
                      <span className="truncate text-[11px] text-muted-foreground">{acc.full_name}</span>
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-center text-[11px] text-muted-foreground">
                  ContraseÃ±a demo: <span className="font-mono font-medium">{DEMO_PASSWORD}</span>
                </p>
              </div>
            )}

            <p className="mt-6 text-center text-sm text-muted-foreground">
              ¿No tienes cuenta? <Link to="/register" className="font-medium text-primary hover:underline">Regístrate</Link>
            </p>
          </Card>

          <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="hidden h-3 w-3 animate-spin" />
            Protegido con cifrado y polÃ­ticas de acceso por rol.
          </div>
        </div>
      </div>
    </div>
  )
}


