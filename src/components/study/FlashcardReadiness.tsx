import clsx from 'clsx'
import { READY_STREAK, summarizeFlashcardAnswers, type FlashcardReadinessTally } from '../../lib/flashcardProgress'
import { formatStudyTime } from '../../lib/format'
import type { FlashcardAnswers } from '../../lib/types'
import { ProgressBar } from '../ui/Progress'

const ACCURACY_DOTS = {
  ungraded: 'bg-[var(--oq-text-faint)]',
  'always-right': 'bg-mint',
  mixed: 'bg-lemon',
  'always-missed': 'bg-coral',
}

export function FlashcardAccuracy({ answers }: { answers?: FlashcardAnswers }) {
  const { correct, attempts, accuracy, group } = summarizeFlashcardAnswers(answers)

  return (
    <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[var(--oq-line)] bg-[var(--oq-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--oq-text-soft)] tabular-nums">
      <span className={clsx('size-2 shrink-0 rounded-full', ACCURACY_DOTS[group])} aria-hidden="true" />
      {accuracy === null ? 'Unrated' : `${accuracy}% right · ${correct}/${attempts}`}
    </span>
  )
}

export function FlashcardReadiness({
  tally,
  ms,
  timeLabel = 'Time studied',
}: {
  tally: FlashcardReadinessTally
  ms: number
  timeLabel?: string
}) {
  return (
    <section className="rounded-2xl border border-[var(--oq-line)] bg-[var(--oq-surface)] p-4 sm:p-5">
      <h2 className="text-base font-bold">Flashcard readiness</h2>
      <dl className="mt-3 grid grid-cols-3 gap-2 tabular-nums sm:gap-4">
        <div>
          <dt className="text-xs text-[var(--oq-text-soft)]">Ready</dt>
          <dd className="mt-0.5 text-lg font-bold sm:text-xl">{tally.ready}/{tally.total}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--oq-text-soft)]">Graded</dt>
          <dd className="mt-0.5 text-lg font-bold sm:text-xl">{tally.graded}/{tally.total}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--oq-text-soft)]">{timeLabel}</dt>
          <dd className="mt-0.5 text-lg font-bold sm:text-xl">{formatStudyTime(ms)}</dd>
        </div>
      </dl>
      <ProgressBar label="Flashcard readiness" value={tally.ready} max={tally.total} className="mt-3" />
      <p className="mt-2 text-xs leading-relaxed text-[var(--oq-text-soft)]">
        A card is ready after {READY_STREAK} correct answers in a row.
        {tally.graded === 0 && ' Use Track answers in Flashcards to get started.'}
      </p>
    </section>
  )
}
