import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search, ShieldCheck, Users as UsersIcon, Mail, Briefcase } from 'lucide-react'
import { listProfiles, updateProfileRole } from '@/lib/db'
import { PageHeader } from '@/components/PageHeader'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toast'
import { ROLE_LABELS } from '@/lib/constants'
import { initials } from '@/lib/utils'
import type { Profile, Role } from '@/types'

const ROLE_DESCRIPTIONS: Record<Role, string> = {
  admin: 'Acceso total al sistema',
  supervisor: 'Crea/edita OTs y aprueba checklists',
  operador: 'Completa checklists y ve sus OTs',
  bodega: 'Gestiona checklists de bodega',
}

const ROLE_TONE: Record<Role, string> = {
  admin: 'bg-brand/10 text-brand dark:bg-primary/15 dark:text-primary',
  supervisor: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-400',
  operador: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400',
  bodega: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400',
}

export function UsersPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const { data = [], isLoading } = useQuery({ queryKey: ['profiles'], queryFn: listProfiles })

  const filtered = useMemo(
    () =>
      data.filter(
        (p) =>
          !search ||
          [p.full_name, p.email, p.cargo, p.area].filter(Boolean).some((x) =>
            x!.toLowerCase().includes(search.toLowerCase()),
          ),
      ),
    [data, search],
  )

  const mutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: Role }) => updateProfileRole(id, role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['profiles'] })
      toast({ title: 'Rol actualizado', variant: 'success' })
    },
    onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
  })

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    data.forEach((p) => (c[p.role] = (c[p.role] ?? 0) + 1))
    return c
  }, [data])

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Usuarios y Roles"
        subtitle="Administra los accesos y permisos del equipo."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {(Object.keys(ROLE_LABELS) as Role[]).map((role) => (
          <Card key={role}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${ROLE_TONE[role]}`}>
                  {ROLE_LABELS[role]}
                </span>
                <span className="text-2xl font-bold">{counts[role] ?? 0}</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{ROLE_DESCRIPTIONS[role]}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por nombre, correo, cargo..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </Card>

      {isLoading ? (
        <Card className="space-y-2 p-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
            <UsersIcon className="h-10 w-10 text-muted-foreground" />
            <p className="font-medium">No se encontraron usuarios</p>
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <Table className="table-zebra">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Usuario</TableHead>
                <TableHead>Cargo</TableHead>
                <TableHead>Área</TableHead>
                <TableHead>Rol actual</TableHead>
                <TableHead>Asignar rol</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                        {initials(p.full_name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{p.full_name}</p>
                        <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                          <Mail className="h-3 w-3" /> {p.email}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{p.cargo || '—'}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{p.area || '—'}</TableCell>
                  <TableCell>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${ROLE_TONE[p.role]}`}>
                      <ShieldCheck className="h-3 w-3" /> {ROLE_LABELS[p.role]}
                    </span>
                  </TableCell>
                  <TableCell>
                    <RoleSelect profile={p} onChange={(role) => mutation.mutate({ id: p.id, role })} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <div className="flex items-start gap-2 rounded-lg border bg-card p-4 text-sm text-muted-foreground">
        <Briefcase className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Los permisos se aplican mediante políticas RLS de Supabase y la matriz de roles de la aplicación.
          Demo local: los cambios se guardan solo en este navegador.
        </p>
      </div>
    </div>
  )
}

function RoleSelect({ profile, onChange }: { profile: Profile; onChange: (role: Role) => void }) {
  return (
    <Select
      value={profile.role}
      onChange={(e) => onChange(e.target.value as Role)}
      className="h-9 w-40"
    >
      {(Object.keys(ROLE_LABELS) as Role[]).map((role) => (
        <option key={role} value={role}>
          {ROLE_LABELS[role]}
        </option>
      ))}
    </Select>
  )
}
