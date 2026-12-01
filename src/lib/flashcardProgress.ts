import type { FlashcardAnswers, Progress, Term } from './types'

export const READY_STREAK = 2

export function summarizeFlashcardAnswers(answers?: FlashcardAnswers) {
  const correct = answers?.correct ?? 0
  const incorrect = answers?.incorrect ?? 0
  const attempts = correct + incorrect
  const accuracy = Math.round((correct / attempts) * 100)

  if (!attempts) return { correct, attempts, accuracy: null, group: 'ungraded' } as const
  if (!incorrect) return { correct, attempts, accuracy: 100, group: 'always-right' } as const
  if (!correct) return { correct, attempts, accuracy: 0, group: 'always-missed' } as const
  return {
    correct, attempts, accuracy: Math.min(99, Math.max(1, accuracy)), group: 'mixed',
  } as const
}

export type FlashcardAccuracyGroup = ReturnType<typeof summarizeFlashcardAnswers>['group']

export interface FlashcardReadinessTally {
  total: number
  graded: number
  ready: number
}

export function tallyFlashcardReadiness(
  terms: readonly Term[],
  progress?: ReadonlyMap<string, Progress>,
): FlashcardReadinessTally {
  let graded = 0
  let ready = 0
  for (const term of terms) {
    const answers = progress?.get(term.id)?.flashcards
    if (answers && answers.correct + answers.incorrect > 0) graded++
    if (answers && answers.streak >= READY_STREAK) ready++
  }
  return { total: terms.length, graded, ready }
}
