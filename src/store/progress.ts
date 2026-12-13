import { db } from '../lib/db'
import { buildTest, getTestPools, type TestConfig } from '../lib/buildTest'
import { applyAnswer, emptyProgress } from '../lib/scheduler'
import type { ModeStats, Progress, SetId, StudyMode, Term, TermId } from '../lib/types'

export async function loadProgress(setId: SetId): Promise<Map<TermId, Progress>> {
  const rows = await db.progress.where('setId').equals(setId).toArray()
  return new Map(rows.map((row) => [row.termId, row]))
}

function updateProgress(
  setId: SetId,
  termId: TermId,
  update: (existing: Progress) => Progress,
): Promise<Progress> {
  return db.transaction('rw', db.progress, async () => {
    const existing = (await db.progress.get([setId, termId])) ?? emptyProgress(setId, termId)
    const next = update(existing)
    await db.progress.put(next)
    return next
  })
}

export function recordAnswer(setId: SetId, termId: TermId, correct: boolean): Promise<Progress> {
  return updateProgress(setId, termId, (existing) => applyAnswer(existing, correct))
}

export function startFocusTest(setId: SetId, terms: readonly Term[], config: TestConfig) {
  return db.transaction('rw', db.progress, async () => {
    const progress = await loadProgress(setId)
    const options = { ...config, focusPractice: true }
    const { focusRound } = getTestPools(terms, options, progress)
    const questions = buildTest(terms, options, Math.random, progress)

    if (focusRound && questions.length) {
      const presented = questions.flatMap((question) => question.type === 'matching' ? question.pairs : [question.term])
      const updated = presented.map(({ id }) => {
        const existing = progress.get(id) ?? emptyProgress(setId, id)
        const next = {
          ...existing,
          focusRounds: { ...existing.focusRounds, [focusRound.selection]: focusRound.number },
        }
        progress.set(id, next)
        return next
      })
      await db.progress.bulkPut(updated)
    }
    return { questions, progress }
  })
}

export function recordTestResult(
  setId: SetId,
  answers: ReadonlyMap<TermId, boolean>,
  score: number,
): Promise<Map<TermId, Progress>> {
  return db.transaction('rw', db.progress, db.modeStats, async () => {
    for (const [termId, correct] of answers) {
      const existing = (await db.progress.get([setId, termId])) ?? emptyProgress(setId, termId)
      await db.progress.put({
        ...applyAnswer(existing, correct),
        test: {
          correct: (existing.test?.correct ?? 0) + Number(correct),
          incorrect: (existing.test?.incorrect ?? 0) + Number(!correct),
          streak: correct ? (existing.test?.streak ?? 0) + 1 : 0,
        },
      })
    }
    await recordModeStats(setId, 'test', { score })
    return loadProgress(setId)
  })
}

/**
 * Replay an answer as correct from the state *before* it was graded, so
 * "I was right" erases the miss instead of stacking a promotion on top of
 * the demotion it just caused.
 */
export function overrideAnswer(
  setId: SetId,
  termId: TermId,
  before: Progress | undefined,
): Promise<Progress> {
  const { box, status, seen, correct, incorrect, lastSeen } = applyAnswer(
    before ?? emptyProgress(setId, termId),
    true,
  )
  return updateProgress(setId, termId, (existing) => ({
    ...existing, box, status, seen, correct, incorrect,
    lastSeen: Math.max(lastSeen, existing.lastSeen),
  }))
}

export function recordFlashcardAnswer(setId: SetId, termId: TermId, correct: boolean): Promise<Progress> {
  return updateProgress(setId, termId, (existing) => {
    const answers = existing.flashcards
    return {
      ...existing,
      known: correct,
      lastSeen: Date.now(),
      flashcards: {
        correct: (answers?.correct ?? 0) + Number(correct),
        incorrect: (answers?.incorrect ?? 0) + Number(!correct),
        streak: correct ? (answers?.streak ?? 0) + 1 : 0,
      },
    }
  })
}

export async function resetProgress(setId: SetId): Promise<void> {
  await db.transaction('rw', db.progress, db.modeStats, async () => {
    await db.progress.where('setId').equals(setId).delete()
    await db.modeStats.delete(`${setId}:flashcards`)
  })
}

export async function loadFlashcardTime(setId: SetId): Promise<number> {
  return (await db.modeStats.get(`${setId}:flashcards`))?.totalMs ?? 0
}

export async function addFlashcardTime(setId: SetId, ms: number): Promise<void> {
  const id = `${setId}:flashcards`
  await db.transaction('rw', db.modeStats, async () => {
    const existing = await db.modeStats.get(id)
    await db.modeStats.put({
      id,
      setId,
      mode: 'flashcards',
      plays: existing?.plays ?? 0,
      lastPlayed: Date.now(),
      totalMs: (existing?.totalMs ?? 0) + ms,
    })
  })
}

export async function loadModeStats(setId: SetId): Promise<Map<StudyMode, ModeStats>> {
  const rows = await db.modeStats.where('setId').equals(setId).toArray()
  return new Map(rows.map((row) => [row.mode, row]))
}

export async function recordModeStats(
  setId: SetId,
  mode: StudyMode,
  result: { ms?: number; score?: number },
): Promise<ModeStats> {
  const id = `${setId}:${mode}`
  const existing = await db.modeStats.get(id)
  const next: ModeStats = {
    ...existing,
    id,
    setId,
    mode,
    plays: (existing?.plays ?? 0) + 1,
    lastPlayed: Date.now(),
    bestMs:
      result.ms === undefined
        ? existing?.bestMs
        : Math.min(result.ms, existing?.bestMs ?? Infinity),
    bestScore:
      result.score === undefined
        ? existing?.bestScore
        : Math.max(result.score, existing?.bestScore ?? -Infinity),
  }
  await db.modeStats.put(next)
  return next
}
