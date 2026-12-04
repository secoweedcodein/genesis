import { useEffect, useMemo, useState, type ComponentType } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Car,
  Package,
  UserCheck,
  HardHat,
  ClipboardCheck,
  Cog,
  Save,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
} from 'lucide-react'
import { createChecklist, listVehicles, listWorkOrders, uploadSignature } from '@/lib/db'
import { useAuth } from '@/hooks/useAuth'
import { PageHeader } from '@/components/PageHeader'
import { SignaturePad } from '@/components/SignaturePad'
import { ChecklistSection } from '@/components/ChecklistSection'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { toast } from '@/components/ui/toast'
import { CHECKLIST_TEMPLATES, CHECKLIST_TYPE_LABELS, PDF_HEADER } from '@/lib/constants'
import { emptyAnswers, computeProgress, type AnswersState } from '@/lib/checklist-utils'
import { todayISO } from '@/lib/utils'
import type { ChecklistType } from '@/types'

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  Car,
  Package,
  UserCheck,
  HardHat,
  ClipboardCheck,
  Cog,
}

const TYPES = Object.keys(CHECKLIST_TEMPLATES) as ChecklistType[]

function isChecklistType(value: string | null): value is ChecklistType {
  return !!value && TYPES.includes(value as ChecklistType)
}

export function ChecklistNewPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()

  const availableTypes = TYPES.filter((item) => {
    if (user?.role === 'admin' || user?.role === 'supervisor') return true
    if (user?.role === 'bodega') return item === 'bodega'
    return item !== 'bodega'
  })
  const paramType = params.get('type')
  const type: ChecklistType | null =
    isChecklistType(paramType) && availableTypes.includes(paramType) ? paramType : null
  const template = type ? CHECKLIST_TEMPLATES[type] : null

  const [answers, setAnswers] = useState<AnswersState>({})
  const [meta, setMeta] = useState<Record<string, string>>({})
  const [vehicleId, setVehicleId] = useState(params.get('vehicle') || '')
  const [workOrderId, setWorkOrderId] = useState('')
  const [observations, setObservations] = useState('')
  const [result, setResult] = useState<'si' | 'no' | null>(null)
  const [performedAt, setPerformedAt] = useState(todayISO())
  const [performedTime, setPerformedTime] = useState(() => new Date().toTimeString().slice(0, 5))
  const [signature, setSignature] = useState<string | null>(null)
  const [showErrors, setShowErrors] = useState(false)

  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: listVehicles })
  const workOrders = useQuery({ queryKey: ['work-orders'], queryFn: listWorkOrders })

  const selectedVehicle = vehicles.data?.find((v) => v.id === vehicleId) ?? null

  useEffect(() => {
    if (type) {
      setAnswers(emptyAnswers(type))
      setMeta({
        realizado_por: user?.full_name ?? '',
        cargo: user?.cargo ?? '',
        area: user?.area ?? '',
        trabajador: '',
        responsable_bodega: '',
        fecha_ultima_revision: '',
        version: PDF_HEADER.version,
        document_area: PDF_HEADER.area,
        preparado_por: PDF_HEADER.preparado_por,
        revisado_por: PDF_HEADER.revisado_por,
        aprobado_por: PDF_HEADER.aprobado_por,
        fecha_revision: PDF_HEADER.revision_date,
        fecha_aprobacion: PDF_HEADER.approval_date,
      })
      setSignature(null)
      setResult(null)
      setObservations('')
      setShowErrors(false)
    }
  }, [type, user])

  const progress = useMemo(
    () => (type ? computeProgress(type, answers) : { total: 0, answered: 0, issues: 0, complete: true, percent: 100 }),
    [type, answers],
  )

  const mutation = useMutation({
    mutationFn: async () => {
      if (!type || !template) throw new Error('Selecciona un tipo de checklist')
      const performedBy = meta.realizado_por || meta.trabajador || user?.full_name || ''
      if (!performedBy) throw new Error('Ingresa quién realiza el checklist')
      if (!meta.cargo) throw new Error('Ingresa el cargo')
      if (!meta.area) throw new Error('Ingresa el área')
      if (template.needsVehicle && !vehicleId) throw new Error('Selecciona un vehículo')
      if (template.sections.length > 0 && !progress.complete) {
        throw new Error(`Faltan ${progress.total - progress.answered} ítems por responder`)
      }
      if (template.showResult && !result) throw new Error('Selecciona el resultado (Sí/No)')

      let signatureUrl = signature
      if (signature && signature.startsWith('data:')) signatureUrl = await uploadSignature(signature)

      const title = `${template.title}${selectedVehicle ? ` - ${selectedVehicle.plate}` : ''}`
      return createChecklist(
        {
          type,
          title,
          status: 'completado',
          vehicle_id: vehicleId || null,
          work_order_id: workOrderId || null,
          result,
          data: answers,
          meta,
          observations,
          performed_by: performedBy,
          performed_cargo: meta.cargo || '',
          area: meta.area || '',
          performed_at: new Date(`${performedAt}T${performedTime}:00`).toISOString(),
          signature_url: signatureUrl,
        },
        { user_id: user?.id ?? null, user_name: user?.full_name ?? 'Sistema' },
      )
    },
    onSuccess: (c) => {
      queryClient.invalidateQueries({ queryKey: ['checklists'] })
      queryClient.invalidateQueries({ queryKey: ['vehicles'] })
      queryClient.invalidateQueries({ queryKey: ['activity'] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      toast({ title: 'Checklist guardado', description: c.title, variant: 'success' })
      navigate(`/checklists/${c.id}`)
    },
    onError: (e: Error) => {
      setShowErrors(true)
      toast({ title: 'Revisa el formulario', description: e.message, variant: 'error' })
    },
  })

  function chooseType(t: ChecklistType) {
    params.set('type', t)
    setParams(params, { replace: true })
  }

  if (!type || !template) {
    return (
      <div className="animate-fade-in space-y-5">
        <PageHeader
          title="Nuevo checklist"
          subtitle="Selecciona el tipo de inspección que deseas realizar."
          actions={
            <Button variant="outline" asChild>
              <Link to="/checklists">
                <ArrowLeft /> Volver
              </Link>
            </Button>
          }
        />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {availableTypes.map((t) => {
            const tpl = CHECKLIST_TEMPLATES[t]
            const Icon = ICONS[tpl.icon] ?? ClipboardCheck
            return (
              <button
                key={t}
                onClick={() => chooseType(t)}
                className="group flex flex-col items-start rounded-xl border bg-card p-5 text-left shadow-soft transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-md"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand/10 text-brand transition-colors group-hover:bg-brand group-hover:text-white dark:bg-primary/15 dark:text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <p className="mt-3 font-semibold">{tpl.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{tpl.description}</p>
                <span className="mt-3 text-xs font-medium text-brand dark:text-primary">
                  {tpl.sections.reduce((acc, s) => acc + s.items.length, 0)} ítems de verificación
                </span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  const Icon = ICONS[template.icon] ?? ClipboardCheck

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title={template.title}
        subtitle={template.description}
        actions={
          <>
            <Button variant="outline" onClick={() => setParams({}, { replace: true })}>
              Cambiar tipo
            </Button>
            <Button variant="outline" asChild>
              <Link to="/checklists">
                <ArrowLeft /> Volver
              </Link>
            </Button>
          </>
        }
      />

      <Card className="sticky top-16 z-20">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand/10 text-brand dark:bg-primary/15 dark:text-primary">
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-medium">{CHECKLIST_TYPE_LABELS[type]}</p>
              <p className="text-xs text-muted-foreground">
                {progress.answered} de {progress.total} ítems respondidos
              </p>
            </div>
          </div>
          <div className="flex flex-1 items-center gap-3 sm:max-w-sm">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full transition-all ${progress.issues > 0 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                style={{ width: `${progress.percent}%` }}
              />
            </div>
            <span className="text-sm font-semibold">{progress.percent}%</span>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {template.sections.map((section, idx) => (
            <ChecklistSection
              key={section.id}
              section={section}
              options={template.options}
              state={answers}
              onChange={setAnswers}
              index={idx}
            />
          ))}

          {template.sections.length === 0 && (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                <p className="text-sm text-muted-foreground">
                  Este checklist no requiere ítems de verificación. Completa los datos y el resultado.
                </p>
              </CardContent>
            </Card>
          )}

          {progress.issues > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-400">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              Se detectaron {progress.issues} ítem(s) con observaciones (M / No). Documenta el detalle en observaciones.
            </div>
          )}
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Datos del checklist</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {template.needsVehicle && (
                <div className="space-y-1.5">
                  <Label>Vehículo *</Label>
                  <Select value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
                    <option value="">Selecciona un vehículo</option>
                    {(vehicles.data ?? []).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plate} — {v.brand} {v.model}
                      </option>
                    ))}
                  </Select>
                  {selectedVehicle && (
                    <p className="text-xs text-muted-foreground">
                      {selectedVehicle.brand} {selectedVehicle.model} · {selectedVehicle.kms.toLocaleString('es-CL')} km
                    </p>
                  )}
                  {showErrors && template.needsVehicle && !vehicleId && (
                    <p className="text-xs text-destructive">Selecciona un vehículo</p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label>OT asociada (opcional)</Label>
                <Select value={workOrderId} onChange={(e) => setWorkOrderId(e.target.value)}>
                  <option value="">Sin OT asociada</option>
                  {(workOrders.data ?? []).map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {w.title}
                    </option>
                  ))}
                </Select>
              </div>

              {template.fields.map((field) => (
                <div key={field.id} className="space-y-1.5">
                  <Label>{field.label}</Label>
                  {field.type === 'textarea' ? (
                    <Textarea
                      value={meta[field.id] ?? ''}
                      onChange={(e) => setMeta((m) => ({ ...m, [field.id]: e.target.value }))}
                    />
                  ) : (
                    <Input
                      type={field.type}
                      placeholder={field.placeholder}
                      value={meta[field.id] ?? ''}
                      onChange={(e) => setMeta((m) => ({ ...m, [field.id]: e.target.value }))}
                    />
                  )}
                </div>
              ))}

              <div className="space-y-1.5">
                <Label>Fecha de realización</Label>
                <Input type="date" value={performedAt} onChange={(e) => setPerformedAt(e.target.value)} />
              </div>
              {type === 'vehiculo' && (
                <div className="space-y-1.5">
                  <Label>Hora</Label>
                  <Input type="time" value={performedTime} onChange={(e) => setPerformedTime(e.target.value)} />
                </div>
              )}

              {template.showResult && (
                <div className="space-y-1.5">
                  <Label>Resultado *</Label>
                  <div className="flex gap-2">
                    {(['si', 'no'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setResult(r)}
                        className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium capitalize transition-colors ${
                          result === r
                            ? r === 'si'
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : 'border-red-500 bg-red-500 text-white'
                            : 'hover:bg-accent'
                        }`}
                      >
                        {r === 'si' ? 'Sí' : 'No'}
                      </button>
                    ))}
                  </div>
                  {showErrors && template.showResult && !result && (
                    <p className="text-xs text-destructive">Selecciona el resultado</p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Observaciones</CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                placeholder="Detalla cualquier hallazgo relevante..."
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                className="min-h-[100px]"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Firma</CardTitle>
            </CardHeader>
            <CardContent>
              <SignaturePad value={signature} onChange={setSignature} label="Firma de quien realiza" />
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card/90 p-3 shadow-lg backdrop-blur">
        <div className="flex items-center gap-2 text-sm">
          {progress.complete ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Checklist completo
            </>
          ) : (
            <>
              <ClipboardList className="h-4 w-4 text-amber-500" /> Faltan {progress.total - progress.answered} ítems
            </>
          )}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" asChild>
            <Link to="/checklists">Cancelar</Link>
          </Button>
          <Button onClick={() => mutation.mutate()} loading={mutation.isPending}>
            <Save /> Guardar checklist
          </Button>
        </div>
      </div>
    </div>
  )
}
