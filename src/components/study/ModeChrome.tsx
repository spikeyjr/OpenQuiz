import { useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import clsx from 'clsx'
import { IconButton } from '../ui/Button'
import { IconClose, IconFullscreen, IconSettings } from '../ui/Icon'
import { ProgressBar } from '../ui/Progress'

interface ModeChromeProps {
  setId: string
  title: string
  subtitle?: string
  icon?: ReactNode
  progress?: { value: number; max: number }
  actions?: ReactNode
  onSettings?: () => void
  className?: string
  children: ReactNode
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen?.()
}

/** The chromeless full-viewport frame every study mode runs inside. */
export function ModeChrome({
  setId,
  title,
  subtitle,
  icon,
  progress,
  actions,
  onSettings,
  className,
  children,
}: ModeChromeProps) {
  const navigate = useNavigate()

  return (
    <div className={clsx('flex min-h-screen min-h-dvh flex-col bg-[var(--oq-bg)]', className)}>
      <header className="sticky top-0 z-20 border-b border-[var(--oq-line)]/65 bg-[var(--oq-surface)]/85 backdrop-blur pt-safe px-safe">
        <div className="mx-auto flex h-16 max-w-[1100px] items-center gap-2 px-4 sm:gap-3 sm:px-6">
          {icon && (
            <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-indigo-oq/12 text-[var(--oq-study-accent,var(--color-indigo-oq))] sm:grid">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="text-sm font-bold leading-tight sm:text-base">{title}</h1>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-[var(--oq-text-soft)]">{subtitle}</p>
            )}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1 [&>button]:min-h-11 [&>button]:min-w-11">
            {actions}
            {onSettings && (
              <IconButton label="Options" onClick={onSettings}>
                <IconSettings />
              </IconButton>
            )}
            <IconButton
              label="Toggle fullscreen"
              onClick={toggleFullscreen}
              className="hidden! sm:inline-flex!"
            >
              <IconFullscreen />
            </IconButton>
            <IconButton label="Exit study mode" onClick={() => navigate(`/set/${setId}`)}>
              <IconClose />
            </IconButton>
          </div>
        </div>
        {progress && (
          <ProgressBar
            value={progress.value}
            max={progress.max}
            height="h-1"
            className="rounded-none"
          />
        )}
      </header>
      <div className="clip-x flex flex-1 flex-col px-safe pb-safe">{children}</div>
    </div>
  )
}

export function ModeLoading() {
  return <div className="min-h-screen min-h-dvh bg-[var(--oq-bg)]" />
}

export function NotEnoughTerms({ setId, need }: { setId: string; need: number }) {
  const navigate = useNavigate()
  return (
    <div className="grid min-h-screen min-h-dvh place-items-center bg-[var(--oq-bg)] px-6 text-center">
      <div>
        <p className="text-xl font-bold">This mode needs at least {need} terms</p>
        <p className="mt-2 text-sm text-[var(--oq-text-soft)]">
          Add a few more cards to this set and come back.
        </p>
        <button
          onClick={() => navigate(`/set/${setId}/edit`)}
          className="mt-6 rounded-lg bg-indigo-oq px-5 py-2.5 text-sm font-semibold text-white"
        >
          Edit set
        </button>
      </div>
    </div>
  )
}
