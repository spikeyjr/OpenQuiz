import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { addFlashcardTime } from '../store/progress'
import { useFlashcardTimer } from './useFlashcardTimer'

vi.mock('../store/progress', () => ({ addFlashcardTime: vi.fn().mockResolvedValue(undefined) }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['performance', 'setInterval', 'clearInterval'] })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('persists active time, stops counting when idle or hidden, and resumes on interaction', () => {
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  const { result, unmount, rerender } = renderHook((running) => useFlashcardTimer('deck', running), {
    initialProps: true,
  })

  act(() => vi.advanceTimersByTime(70_000))
  expect(result.current).toBe(60_000)
  expect(addFlashcardTime).toHaveBeenCalledTimes(6)

  act(() => {
    window.dispatchEvent(new Event('pointerdown'))
    vi.advanceTimersByTime(2_000)
    visibility.mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(20_000)
  })
  expect(result.current).toBe(62_000)
  expect(addFlashcardTime).toHaveBeenLastCalledWith('deck', 2_000)

  act(() => {
    visibility.mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(3_000)
  })
  rerender(false)
  act(() => vi.advanceTimersByTime(10_000))
  expect(result.current).toBe(65_000)
  expect(addFlashcardTime).toHaveBeenLastCalledWith('deck', 3_000)
  unmount()
})
