import { useRef, useState } from 'react'
import { CARD_IMAGE_ACCEPT, cardImageSource, encodeCardImage } from '../lib/cardImages'
import { Button } from './ui/Button'
import { IconPlus, IconTrash } from './ui/Icon'

export function CardImageEditor({
  label,
  value,
  onChange,
  onPendingChange,
}: {
  label: string
  value?: string
  onChange: (image: string | undefined) => void
  onPendingChange: (change: number) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const src = cardImageSource(value)

  async function load(file: File) {
    setError('')
    setPending(true)
    onPendingChange(1)
    try {
      onChange(await encodeCardImage(file))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not prepare this picture.')
    } finally {
      setPending(false)
      onPendingChange(-1)
    }
  }

  return (
    <div className="mt-3">
      <input
        ref={input}
        type="file"
        accept={CARD_IMAGE_ACCEPT}
        aria-label={`Picture file for ${label}`}
        disabled={pending}
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void load(file)
        }}
      />
      {src && (
        <div className="mb-2 flex h-32 items-center justify-center rounded-lg border border-[var(--oq-line)] bg-[var(--oq-bg)] p-2">
          <img src={src} alt={`${label} picture preview`} className="max-h-full max-w-full rounded object-contain" />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`${src ? 'Replace' : 'Add'} picture for ${label}`}
          disabled={pending}
          onClick={() => input.current?.click()}
        >
          <IconPlus width={16} height={16} />
          {pending ? 'Preparing picture…' : src ? 'Replace picture' : 'Add picture'}
        </Button>
        {src && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Remove picture for ${label}`}
            disabled={pending}
            onClick={() => {
              onChange(undefined)
              setError('')
            }}
          >
            <IconTrash width={16} height={16} /> Remove
          </Button>
        )}
      </div>
      {error && <p role="alert" className="mt-1 text-xs font-semibold">{error}</p>}
    </div>
  )
}
