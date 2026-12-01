import { useEffect, useState } from 'react'
import { addFlashcardTime } from '../store/progress'

const IDLE_MS = 60_000
const SAVE_INTERVAL_MS = 10_000

export function useFlashcardTimer(setId: string, running: boolean) {
  const [elapsedMs, setElapsedMs] = useState(0)

  useEffect(() => {
    if (!running) return

    let lastTick = performance.now()
    let lastInteraction = lastTick
    let visible = document.visibilityState !== 'hidden'
    let unsavedMs = 0
    let unreportedMs = 0

    function measure() {
      const now = performance.now()
      if (visible) {
        const delta = Math.max(0, Math.min(now, lastInteraction + IDLE_MS) - lastTick)
        unsavedMs += delta
        unreportedMs += delta
      }
      lastTick = now
    }

    function save() {
      const ms = Math.floor(unsavedMs)
      if (ms < 1) return
      unsavedMs -= ms
      void addFlashcardTime(setId, ms).catch(() => { unsavedMs += ms })
    }

    function tick() {
      measure()
      const ms = unreportedMs
      unreportedMs = 0
      if (ms > 0) setElapsedMs((elapsed) => elapsed + ms)
      if (unsavedMs >= SAVE_INTERVAL_MS) save()
    }

    function onInteraction() {
      measure()
      lastInteraction = lastTick
    }

    function onVisibility() {
      tick()
      visible = document.visibilityState !== 'hidden'
      if (visible) lastInteraction = lastTick
      else save()
    }

    function onPageHide() {
      tick()
      visible = false
      save()
    }

    const interval = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('pageshow', onVisibility)
    window.addEventListener('pointerdown', onInteraction)
    window.addEventListener('keydown', onInteraction)
    window.addEventListener('wheel', onInteraction, { passive: true })

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('pageshow', onVisibility)
      window.removeEventListener('pointerdown', onInteraction)
      window.removeEventListener('keydown', onInteraction)
      window.removeEventListener('wheel', onInteraction)
      tick()
      save()
    }
  }, [setId, running])

  return elapsedMs
}
