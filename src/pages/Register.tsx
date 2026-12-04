import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, UserPlus, CheckCircle2 } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { registerSchema, type RegisterValues } from '@/lib/validations'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card } from '@/components/ui/card'

export function RegisterPage() {
  const { signUp, demoMode } = useAuth()
  const navigate = useNavigate()
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: '', email: '', password: '', confirmPassword: '' },
  })

  async function onSubmit(values: RegisterValues) {
    setError(null)
    setSuccess(null)
    const res = await signUp(values.email, values.password, values.full_name)
    if (res.error) { setError(res.error); return }
    if (res.needsConfirmation) {
      setSuccess('Cuenta creada. Revisa tu correo para confirmar y luego inicia sesión.')
      return
    }
    navigate('/')
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-6">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><Logo /></div>
        <Card className="p-7">
          <div className="mb-6">
            <h2 className="text-2xl font-bold">Crear cuenta</h2>
            <p className="mt-1 text-sm text-muted-foreground">Regístrate para acceder al sistema.</p>
          </div>

          {demoMode ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">El registro está disponible con Supabase configurado. Usa las cuentas demo.</p>
              <Button asChild className="w-full"><Link to="/login">Volver al login</Link></Button>
            </div>
          ) : success ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {success}
              </div>
              <Button asChild className="w-full"><Link to="/login">Ir a iniciar sesión</Link></Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="full_name">Nombre completo</Label>
                <Input id="full_name" placeholder="Ej: Juan Pérez" {...register('full_name')} />
                {errors.full_name && <p className="text-xs text-destructive">{errors.full_name.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email">Correo electrónico</Label>
                <Input id="email" type="email" placeholder="nombre@genesis.cl" autoComplete="email" {...register('email')} />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Contraseña</Label>
                <div className="relative">
                  <Input id="password" type={show ? 'text' : 'password'} placeholder="Mínimo 6 caracteres" autoComplete="new-password" className="pr-10" {...register('password')} />
                  <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword">Confirmar contraseña</Label>
                <Input id="confirmPassword" type={show ? 'text' : 'password'} placeholder="Repite la contraseña" autoComplete="new-password" {...register('confirmPassword')} />
                {errors.confirmPassword && <p className="text-xs text-destructive">{errors.confirmPassword.message}</p>}
              </div>

              {error && <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}

              <Button type="submit" className="w-full" loading={isSubmitting}><UserPlus /> Crear cuenta</Button>
              <p className="text-center text-sm text-muted-foreground">
                ¿Ya tienes cuenta? <Link to="/login" className="font-medium text-primary hover:underline">Inicia sesión</Link>
              </p>
            </form>
          )}
        </Card>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          Para ser admin tras registrarte, ejecuta en Supabase SQL Editor:
          update public.profiles set role = 'admin' where email = 'tu-correo@dominio.com';
        </p>
      </div>
    </div>
  )
}

