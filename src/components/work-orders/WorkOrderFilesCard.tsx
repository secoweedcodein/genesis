import { useRef, useState } from 'react'
import { Download, FileText, Image as ImageIcon, Paperclip, Trash2, Upload } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toast'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  useWorkOrderFilesQuery,
  useUploadWorkOrderAttachmentMutation,
  useDeleteWorkOrderAttachmentMutation,
} from '@/features/work-orders/hooks/useWorkOrders'
import {
  WORK_ORDER_FILE_ACCEPT,
  WORK_ORDER_FILE_CATEGORIES,
} from '@/lib/constants'
import { validateWorkOrderFile } from '@/lib/work-orders'
import type { WorkOrder, WorkOrderFile, WorkOrderFileCategory } from '@/types'

interface Props {
  order: WorkOrder
  canUpload: boolean
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function WorkOrderFilesCard({ order, canUpload }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [category, setCategory] = useState<WorkOrderFileCategory>('evidencia')
  const [toDelete, setToDelete] = useState<WorkOrderFile | null>(null)

  const files = useWorkOrderFilesQuery(order.id)
  const uploadMutation = useUploadWorkOrderAttachmentMutation(order.id)
  const deleteMutation = useDeleteWorkOrderAttachmentMutation(order.id)

  function handleFile(file: File | undefined) {
    if (!file) return
    const validation = validateWorkOrderFile(file)
    if (!validation.ok) {
      toast({ title: 'Archivo no válido', description: validation.error, variant: 'error' })
      if (inputRef.current) inputRef.current.value = ''
      return
    }
    uploadMutation.mutate(
      { file, category },
      {
        onSuccess: () => {
          toast({ title: 'Archivo adjuntado', variant: 'success' })
          if (inputRef.current) inputRef.current.value = ''
        },
        onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
      },
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Paperclip className="h-4 w-4" /> Evidencias y documentos
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {canUpload && (
          <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor={`file-${order.id}`}>Adjuntar archivo (máx. 10 MB)</Label>
              <input
                id={`file-${order.id}`}
                ref={inputRef}
                type="file"
                accept={WORK_ORDER_FILE_ACCEPT}
                onChange={(e) => handleFile(e.target.files?.[0])}
                className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary-foreground hover:file:bg-primary/90"
              />
            </div>
            <div className="w-full space-y-1.5 sm:w-40">
              <Label>Categoría</Label>
              <Select value={category} onChange={(e) => setCategory(e.target.value as WorkOrderFileCategory)}>
                {Object.entries(WORK_ORDER_FILE_CATEGORIES).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </Select>
            </div>
            {uploadMutation.isPending && (
              <Button loading disabled size="sm">
                <Upload /> Subiendo
              </Button>
            )}
          </div>
        )}

        {files.isLoading ? (
          <Skeleton className="h-16" />
        ) : (files.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin evidencias ni documentos adjuntos.</p>
        ) : (
          <div className="divide-y">
            {(files.data ?? []).map((f) => {
              const isImage = f.mime_type.startsWith('image/')
              const Icon = isImage ? ImageIcon : FileText
              return (
                <div key={f.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <Icon className="h-5 w-5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{f.file_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {WORK_ORDER_FILE_CATEGORIES[f.category]?.label ?? f.category} · {formatSize(f.file_size)} ·{' '}
                      {f.uploaded_by_name}
                    </p>
                  </div>
                  {f.signed_url && (
                    <Button variant="ghost" size="icon-sm" asChild>
                      <a href={f.signed_url} target="_blank" rel="noreferrer" download={f.file_name}>
                        <Download />
                      </a>
                    </Button>
                  )}
                  {canUpload && (
                    <Button variant="ghost" size="icon-sm" onClick={() => setToDelete(f)}>
                      <Trash2 className="text-destructive" />
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </CardContent>

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar archivo</DialogTitle>
            <DialogDescription>
              ¿Eliminar permanentemente {toDelete?.file_name}? Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              loading={deleteMutation.isPending}
              onClick={() =>
                toDelete &&
                deleteMutation.mutate(toDelete.id, {
                  onSuccess: () => {
                    toast({ title: 'Archivo eliminado', variant: 'success' })
                    setToDelete(null)
                  },
                  onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'error' }),
                })
              }
            >
              <Trash2 /> Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
