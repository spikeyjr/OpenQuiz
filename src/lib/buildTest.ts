import { cardSideImage } from './cardImages'
import { sample, shuffle } from './shuffle'
import type { Progress, PromptSide, Term, TermId } from './types'

export type QuestionType = 'written' | 'choice' | 'trueFalse' | 'matching'

export interface TestConfig {
  questionCount: number
  types: Record<QuestionType, boolean>
  /** Which side is shown as the prompt. */
  promptSide: PromptSide
  starredOnly: boolean
  focusPractice: boolean
  instantFeedback: boolean
}

export const DEFAULT_TEST_CONFIG: TestConfig = {
  questionCount: 10,
  types: { written: true, choice: true, trueFalse: true, matching: false },
  promptSide: 'term',
  starredOnly: false,
  focusPractice: false,
  instantFeedback: false,
}

interface Base {
  id: string
  term: Term
  prompt: string
  expected: string
  /** Which side the prompt shows, so answers render on the other side. */
  promptSide: PromptSide
}

export interface WrittenQuestion extends Base {
  type: 'written'
}
export interface ChoiceQuestion extends Base {
  type: 'choice'
  choices: Term[]
}
export interface TrueFalseQuestion extends Base {
  type: 'trueFalse'
  /** What is shown as the proposed answer. */
  shown: string
  shownTerm: Term
  isTrue: boolean
}
export interface MatchingQuestion {
  type: 'matching'
  id: string
  pairs: Term[]
  prompts: Term[]
  answers: Term[]
  promptSide: PromptSide
}

export type TestQuestion =
  | WrittenQuestion
  | ChoiceQuestion
  | TrueFalseQuestion
  | MatchingQuestion

export const MATCHING_GROUP_SIZE = 5
export const TEST_MASTERY_STREAK = 3

/** The side an answer is displayed on, given the side the prompt uses. */
export function answerSide(promptSide: PromptSide): PromptSide {
  return promptSide === 'term' ? 'definition' : 'term'
}

export function sideText(term: Term, side: PromptSide): string {
  return side === 'term' ? term.term : term.definition
}

export function getTestPools(
  terms: readonly Term[],
  config: TestConfig,
  progress?: ReadonlyMap<TermId, Progress>,
) {
  const playable = terms.filter((term) =>
    (term.term.trim() || cardSideImage(term, 'term')) &&
    (term.definition.trim() || cardSideImage(term, 'definition')),
  )
  const starred = config.starredOnly ? playable.filter((term) => term.starred) : []
  const pool = starred.length > 0 ? starred : playable
  const eligible = config.focusPractice
    ? pool.filter((term) => (progress?.get(term.id)?.test?.streak ?? 0) < TEST_MASTERY_STREAK)
    : pool
  if (!config.focusPractice) return { playable, pool, eligible, available: eligible }

  const selection = starred.length > 0 ? 'starred' : 'all'
  const lastRound = (term: Term) => progress?.get(term.id)?.focusRounds?.[selection] ?? 0
  // Include mastered cards when finding the current round so mastery doesn't rewind it.
  const current = pool.reduce((round, term) => Math.max(round, lastRound(term)), 0)
  const remaining = eligible.filter((term) => lastRound(term) < current)
  return {
    playable, pool, eligible,
    available: remaining.length ? remaining : eligible,
    focusRound: { selection, number: remaining.length ? current : current + 1 },
  }
}

function sameAnswer(a: Term, b: Term, side: PromptSide): boolean {
  return sideText(a, side).trim() === sideText(b, side).trim() &&
    cardSideImage(a, side) === cardSideImage(b, side)
}

/**
 * Builds an exam from a set. Question types are spread evenly across the
 * enabled kinds, and each term is used at most once so the same card never
 * appears twice in one test.
 */
export function buildTest(
  terms: readonly Term[],
  config: TestConfig,
  rng: () => number = Math.random,
  progress?: ReadonlyMap<TermId, Progress>,
): TestQuestion[] {
  const { playable, pool, available } = getTestPools(terms, config, progress)
  const enabled = (Object.keys(config.types) as QuestionType[]).filter((t) => config.types[t])
  if (enabled.length === 0 || available.length === 0) return []

  const picked = shuffle(available, rng).slice(0, config.questionCount)

  // Multiple choice and true/false need distractors to be meaningful.
  const usable = enabled.filter((type) => {
    if (type === 'choice') return pool.length >= 4
    if (type === 'trueFalse') return pool.length >= 2
    if (type === 'matching') return picked.length >= 2
    return true
  })
  const kinds = usable.length > 0 ? usable : ['written' as const]

  const questions: TestQuestion[] = []
  let matchingBuffer: Term[] = []

  picked.forEach((term, index) => {
    const type = kinds[index % kinds.length]
    if (type === 'matching') {
      matchingBuffer.push(term)
      if (matchingBuffer.length === MATCHING_GROUP_SIZE) {
        questions.push(makeMatching(matchingBuffer, config.promptSide, rng))
        matchingBuffer = []
      }
    } else {
      questions.push(makeSingleQuestion(term, type, config.promptSide, pool, playable, rng))
    }
  })

  if (matchingBuffer.length >= 2) {
    questions.push(makeMatching(matchingBuffer, config.promptSide, rng))
  } else if (matchingBuffer.length === 1) {
    const type = kinds.find((kind) => kind !== 'matching') ?? 'written'
    questions.push(makeSingleQuestion(matchingBuffer[0], type, config.promptSide, pool, playable, rng))
  }

  return questions
}

function makeSingleQuestion(
  term: Term,
  type: Exclude<QuestionType, 'matching'>,
  promptSide: PromptSide,
  pool: readonly Term[],
  playable: readonly Term[],
  rng: () => number,
): WrittenQuestion | ChoiceQuestion | TrueFalseQuestion {
  const side = answerSide(promptSide)
  const base = {
    id: `q-${term.id}`,
    term,
    prompt: sideText(term, promptSide),
    expected: sideText(term, side),
    promptSide,
  }
  const imageOnlyAnswer = !base.expected.trim()

  if (type === 'choice' || (type === 'written' && imageOnlyAnswer)) {
    const choices = [term]
    for (const candidate of shuffle(pool, rng)) {
      if (choices.some((choice) => sameAnswer(candidate, choice, side))) continue
      choices.push(candidate)
      if (choices.length === 4) break
    }
    if (choices.length === 4 || (imageOnlyAnswer && choices.length >= 2)) {
      return { ...base, type: 'choice', choices: shuffle(choices, rng) }
    }
  }

  if (type === 'trueFalse' || imageOnlyAnswer) {
    const other = sample(pool.filter((candidate) => !sameAnswer(candidate, term, side)), 1, rng)[0]
      ?? (imageOnlyAnswer
        ? sample(playable.filter((candidate) => !sameAnswer(candidate, term, side)), 1, rng)[0]
        : undefined)
    const shownTerm = other && rng() >= 0.5 ? other : term
    return {
      ...base,
      type: 'trueFalse',
      shown: sideText(shownTerm, side),
      shownTerm,
      isTrue: shownTerm === term,
    }
  }

  return { ...base, type: 'written' }
}

function makeMatching(
  pairs: Term[],
  promptSide: PromptSide,
  rng: () => number,
): MatchingQuestion {
  return {
    type: 'matching',
    id: `m-${pairs.map((p) => p.id).join('-')}`,
    pairs,
    prompts: shuffle(pairs, rng),
    answers: shuffle(pairs, rng),
    promptSide,
  }
}

/** How many individually gradable answers a question is worth. */
export function questionWeight(question: TestQuestion): number {
  return question.type === 'matching' ? question.pairs.length : 1
}

export function totalWeight(questions: readonly TestQuestion[]): number {
  return questions.reduce((n, q) => n + questionWeight(q), 0)
}
