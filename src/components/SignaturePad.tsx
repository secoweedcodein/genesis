import { useRef, useState } from 'react'
import SignatureCanvas from 'react-signature-canvas'
import { Eraser, PenLine } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface SignaturePadProps {
  value?: string | null
  onChange: (dataUrl: string | null) => void
  label?: string
  className?: string
}

export function SignaturePad({ value, onChange, label = 'Firma', className }: SignaturePadProps) {
  const ref = useRef<SignatureCanvas>(null)
  const [empty, setEmpty] = useState(!value)

  function handleEnd() {
    const canvas = ref.current
    if (!canvas || canvas.isEmpty()) {
      setEmpty(true)
      onChange(null)
      return
    }
    setEmpty(false)
    onChange(canvas.toDataURL('image/png'))
  }

  function clear() {
    ref.current?.clear()
    setEmpty(true)
    onChange(null)
  }

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-1.5 text-sm font-medium">
          <PenLine className="h-4 w-4" /> {label}
        </label>
        <Button type="button" variant="ghost" size="sm" onClick={clear}>
          <Eraser /> Limpiar
        </Button>
      </div>
      <div className="relative overflow-hidden rounded-lg border bg-white">
        {value && empty && (
          <img src={value} alt="Firma" className="absolute inset-0 z-10 h-full w-full object-contain" />
        )}
        <SignatureCanvas
          ref={ref}
          penColor="#1a237e"
          onEnd={handleEnd}
          canvasProps={{
            className: 'h-36 w-full touch-none',
            width: 600,
            height: 144,
          }}
        />
        {empty && !value && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <p className="text-sm text-muted-foreground/60">Dibuje la firma aquí</p>
          </div>
        )}
      </div>
    </div>
  )
}
