import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../lib/db'
import {
  addFlashcardTime,
  loadFlashcardTime,
  loadModeStats,
  loadProgress,
  overrideAnswer,
  recordAnswer,
  recordFlashcardAnswer,
  recordModeStats,
  resetProgress,
} from './progress'

beforeEach(async () => {
  await Promise.all([db.progress.clear(), db.modeStats.clear()])
})

describe('recordAnswer', () => {
  it('creates progress on first answer and accumulates after', async () => {
    expect((await recordAnswer('s1', 't1', true)).box).toBe(1)
    expect((await recordAnswer('s1', 't1', true)).box).toBe(2)
    const stored = await loadProgress('s1')
    expect(stored.get('t1')?.correct).toBe(2)
    expect(stored.get('t1')?.seen).toBe(2)
  })

  it('keeps progress per set', async () => {
    await recordAnswer('s1', 't1', true)
    await recordAnswer('s2', 't1', true)
    expect((await loadProgress('s1')).size).toBe(1)
    expect((await loadProgress('s2')).size).toBe(1)
  })
})

describe('recordFlashcardAnswer', () => {
  it('accumulates flashcard accuracy and preserves adaptive study progress', async () => {
    await recordAnswer('s1', 't1', true)
    await Promise.all([
      recordFlashcardAnswer('s1', 't1', true),
      recordFlashcardAnswer('s1', 't1', true),
    ])
    expect((await loadProgress('s1')).get('t1')?.flashcards).toEqual({
      correct: 2, incorrect: 0, streak: 2,
    })

    const next = await recordFlashcardAnswer('s1', 't1', false)
    expect(next).toMatchObject({
      known: false, box: 1, correct: 1, incorrect: 0,
      flashcards: { correct: 2, incorrect: 1, streak: 0 },
    })
  })

  it('retains flashcard answers when another mode overrides an earlier grade', async () => {
    const before = await recordAnswer('s1', 't1', true)
    await recordAnswer('s1', 't1', false)
    await recordFlashcardAnswer('s1', 't1', true)
    expect(await overrideAnswer('s1', 't1', before)).toMatchObject({
      known: true, box: 2, correct: 2, incorrect: 0,
      flashcards: { correct: 1, incorrect: 0, streak: 1 },
    })
  })
})

describe('resetProgress', () => {
  it('clears only the given set', async () => {
    await recordAnswer('s1', 't1', true)
    await recordAnswer('s2', 't1', true)
    await resetProgress('s1')
    expect((await loadProgress('s1')).size).toBe(0)
    expect((await loadProgress('s2')).size).toBe(1)
  })

  it('clears the set’s flashcard time and keeps other mode records', async () => {
    await Promise.all([addFlashcardTime('s1', 2500), addFlashcardTime('s1', 7500)])
    await addFlashcardTime('s2', 5000)
    await recordModeStats('s1', 'match', { ms: 8000 })
    expect(await loadFlashcardTime('s1')).toBe(10000)

    await resetProgress('s1')
    expect(await loadFlashcardTime('s1')).toBe(0)
    expect(await loadFlashcardTime('s2')).toBe(5000)
    expect((await loadModeStats('s1')).get('match')?.bestMs).toBe(8000)
  })
})

describe('recordModeStats', () => {
  it('keeps the lowest time and the highest score', async () => {
    await recordModeStats('s1', 'match', { ms: 9000 })
    await recordModeStats('s1', 'match', { ms: 12000 })
    const stats = await loadModeStats('s1')
    expect(stats.get('match')?.bestMs).toBe(9000)
    expect(stats.get('match')?.plays).toBe(2)

    await recordModeStats('s1', 'test', { score: 60 })
    await recordModeStats('s1', 'test', { score: 90 })
    expect((await loadModeStats('s1')).get('test')?.bestScore).toBe(90)
  })
})
