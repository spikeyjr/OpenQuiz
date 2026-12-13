import { useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import clsx from 'clsx'
import { ModeChrome, ModeLoading, NotEnoughTerms } from '../../components/study/ModeChrome'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { ProgressRing } from '../../components/ui/Progress'
import { Segmented, Toggle } from '../../components/ui/Toggle'
import { IconCheck, IconClose } from '../../components/ui/Icon'
import NotFound from '../NotFound'
import { useStudySet } from '../../hooks/useStudySet'
import { recordTestResult, startFocusTest } from '../../store/progress'
import { useSettings } from '../../store/useSettings'
import {
  DEFAULT_TEST_CONFIG,
  TEST_MASTERY_STREAK,
  answerSide,
  buildTest,
  getTestPools,
  sideText,
  totalWeight,
  type QuestionType,
  type TestConfig,
  type TestQuestion,
} from '../../lib/buildTest'
import { cardSideImage } from '../../lib/cardImages'
import { grade } from '../../lib/grade'
import type { AnswerHistory, Progress, PromptSide, Term, TermId } from '../../lib/types'


type Answers = Record<string, string>
/** Matching answers are keyed `${questionId}:${promptTermId}` -> answer term id. */
type Matches = Record<string, string>

interface Marked {
  correct: number
  total: number
  perQuestion: Map<string, boolean | Map<string, boolean>>
}

const TYPE_LABELS: Array<{ value: QuestionType; label: string }> = [
  { value: 'written', label: 'Written' },
  { value: 'choice', label: 'Multiple choice' },
  { value: 'trueFalse', label: 'True / false' },
  { value: 'matching', label: 'Matching' },
]

export default function Test({ initialFocusPractice = false }: { initialFocusPractice?: boolean }) {
  const { id = '' } = useParams()
  return <TestSession key={`${id}:${initialFocusPractice}`} id={id} initialFocusPractice={initialFocusPractice} />
}

function TestSession({ id, initialFocusPractice }: { id: string; initialFocusPractice: boolean }) {
  const navigate = useNavigate()
  const { set, progress, loading } = useStudySet(id)
  const { settings } = useSettings()

  const [config, setConfig] = useState<TestConfig>({
    ...DEFAULT_TEST_CONFIG,
    promptSide: settings.promptSide,
    focusPractice: initialFocusPractice,
  })
  const [questions, setQuestions] = useState<TestQuestion[] | null>(null)
  const [answers, setAnswers] = useState<Answers>({})
  const [matches, setMatches] = useState<Matches>({})
  const [marked, setMarked] = useState<Marked | null>(null)
  const [savedProgress, setSavedProgress] = useState<Map<TermId, Progress>>()
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState(false)
  const busy = useRef(false)

  const history = savedProgress ?? progress
  const { playable, pool, eligible, available } = useMemo(
    () => getTestPools(set?.terms ?? [], config, history),
    [set, config, history],
  )
  const maxQuestions = Math.min(50, available.length)

  async function start() {
    if (!set || !maxQuestions || busy.current) return
    const questionCount = Math.max(1, Math.min(config.questionCount, maxQuestions))
    const options = { ...config, questionCount }
    setStartError(false)
    if (config.focusPractice) {
      busy.current = true
      setStarting(true)
      try {
        const next = await startFocusTest(id, set.terms, options)
        setSavedProgress(next.progress)
        if (!next.questions.length) return
        setQuestions(next.questions)
      } catch {
        setStartError(true)
        return
      } finally {
        busy.current = false
        setStarting(false)
      }
    } else {
      setQuestions(buildTest(set.terms, options))
    }
    setAnswers({})
    setMatches({})
    setMarked(null)
    setSaveError(false)
  }

  async function submit() {
    if (!questions || busy.current) return
    busy.current = true
    setSaving(true)
    setSaveError(false)
    const perQuestion: Marked['perQuestion'] = new Map()
    const perTerm = new Map<TermId, boolean>()

    for (const question of questions) {
      if (question.type === 'matching') {
        const results = new Map<string, boolean>()
        for (const pair of question.prompts) {
          const ok = matches[`${question.id}:${pair.id}`] === pair.id
          results.set(pair.id, ok)
          perTerm.set(pair.id, ok)
        }
        perQuestion.set(question.id, results)
        continue
      }

      const given = answers[question.id] ?? ''
      let ok: boolean
      if (question.type === 'trueFalse') ok = given === String(question.isTrue)
      else if (question.type === 'choice') ok = given === question.term.id
      else ok = grade(given, question.expected, settings.typoTolerance) !== 'incorrect'

      perQuestion.set(question.id, ok)
      perTerm.set(question.term.id, ok)
    }

    const correct = [...perTerm.values()].filter(Boolean).length
    const total = totalWeight(questions)
    const score = total === 0 ? 0 : Math.round((correct / total) * 100)
    try {
      setSavedProgress(await recordTestResult(id, perTerm, score))
    } catch {
      setSaveError(true)
      return
    } finally {
      busy.current = false
      setSaving(false)
    }
    setMarked({ correct, total, perQuestion })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (loading) return <ModeLoading />
  if (!set) return <NotFound />
  if (playable.length < 2) return <NotEnoughTerms setId={id} need={2} />

  const total = questions ? totalWeight(questions) : 0
  const answeredCount = questions?.reduce((count, q) =>
    count + (q.type === 'matching'
      ? q.prompts.filter((p) => matches[`${q.id}:${p.id}`]).length
      : Number(Boolean(answers[q.id]))), 0) ?? 0

  return (
    <ModeChrome
      setId={id}
      title={config.focusPractice ? 'Focus practice' : 'Test'}
      subtitle={set.title}
      progress={questions && !marked ? { value: answeredCount, max: total } : undefined}
    >
      <div className="mx-auto w-full max-w-[820px] flex-1 px-4 py-8 sm:px-6">
        {!questions ? (
          <ConfigScreen
            config={config}
            maxQuestions={maxQuestions}
            eligibleCount={eligible.length}
            masteredCount={pool.length - eligible.length}
            starting={starting}
            startError={startError}
            onChange={setConfig}
            onStart={start}
          />
        ) : marked ? (
          <Results
            marked={marked}
            questions={questions}
            answers={answers}
            matches={matches}
            history={history}
            onRetake={() => setQuestions(null)}
            onBack={() => navigate(`/set/${id}`)}
          />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void submit()
            }}
          >
            <div className="space-y-5">
              {questions.map((question, index) => (
                <QuestionCard
                  key={question.id}
                  index={index}
                  question={question}
                  answers={answers}
                  matches={matches}
                  disabled={saving}
                  onAnswer={(value) => setAnswers((a) => ({ ...a, [question.id]: value }))}
                  onMatch={(promptId, answerId) =>
                    setMatches((m) => ({ ...m, [`${question.id}:${promptId}`]: answerId }))
                  }
                />
              ))}
            </div>

            {saveError && (
              <p role="alert" className="mt-6 text-sm font-semibold text-coral">
                Your test couldn’t be saved. Try submitting it again.
              </p>
            )}

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--oq-line)] pt-6">
              <p className="text-sm text-[var(--oq-text-soft)]">
                {answeredCount} of {total} answered
              </p>
              <div className="flex flex-wrap gap-3">
                <Button type="button" variant="ghost" onClick={() => setQuestions(null)} disabled={saving}>
                  Change options
                </Button>
                <Button type="submit" size="lg" disabled={saving}>
                  {saving ? 'Saving…' : 'Submit test'}
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>
    </ModeChrome>
  )
}

function ConfigScreen({
  config,
  maxQuestions,
  eligibleCount,
  masteredCount,
  starting,
  startError,
  onChange,
  onStart,
}: {
  config: TestConfig
  maxQuestions: number
  eligibleCount: number
  masteredCount: number
  starting: boolean
  startError: boolean
  onChange: (config: TestConfig) => void
  onStart: () => Promise<void>
}) {
  const noTypes = !Object.values(config.types).some(Boolean)

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto max-w-lg rounded-2xl border border-[var(--oq-line)] bg-[var(--oq-surface)] px-7 py-8 oq-shadow"
    >
      <h1 className="text-2xl font-extrabold">Set up your test</h1>
      <p className="mt-1.5 text-sm text-[var(--oq-text-soft)]">
        {config.focusPractice
          ? 'See every card in practice once before any repeat.'
          : 'Questions are generated fresh each time, and no term is used twice.'}
      </p>

      <fieldset disabled={starting} className="mt-7 min-w-0 space-y-6">
        <div className="rounded-xl bg-[var(--oq-surface-2)] px-4">
          <Toggle
            label="Focus practice"
            hint={`Keep practicing each card until you get it right ${TEST_MASTERY_STREAK} times in a row. A miss resets its streak.`}
            checked={config.focusPractice}
            onChange={(focusPractice) => onChange({ ...config, focusPractice })}
          />
          {config.focusPractice && (
            <p role="status" className="border-t border-[var(--oq-line)] py-3 text-xs font-semibold text-[var(--oq-text-soft)]">
              {eligibleCount
                ? `${eligibleCount} to practice · ${masteredCount} mastered`
                : 'You’ve mastered every card in this selection. Turn off Focus practice for a full test.'}
            </p>
          )}
        </div>

        {maxQuestions > 0 && (
          <label className="block">
            <span className="text-sm font-semibold">Questions</span>
            <div className="mt-2 flex items-center gap-4">
              <input
                type="range"
                min={1}
                max={maxQuestions}
                value={Math.min(config.questionCount, maxQuestions)}
                onChange={(e) => onChange({ ...config, questionCount: Number(e.target.value) })}
                className="min-w-0 flex-1 accent-indigo-oq"
                aria-label="Number of questions"
              />
              <Input
                type="number"
                min={1}
                max={maxQuestions}
                value={Math.min(config.questionCount, maxQuestions)}
                onChange={(e) => onChange({ ...config, questionCount: Number(e.target.value) })}
                aria-label="Question count"
                className="!w-20 !py-2 text-center"
              />
            </div>
            <span className="mt-1 block text-xs text-[var(--oq-text-faint)]">
              {maxQuestions} available in this {config.focusPractice ? 'round' : config.starredOnly ? 'selection' : 'set'}
            </span>
          </label>
        )}

        <fieldset>
          <legend className="text-sm font-semibold">Question types</legend>
          <div className="mt-2 divide-y divide-[var(--oq-line)]">
            {TYPE_LABELS.map((type) => (
              <Toggle
                key={type.value}
                label={type.label}
                checked={config.types[type.value]}
                onChange={(checked) =>
                  onChange({ ...config, types: { ...config.types, [type.value]: checked } })
                }
              />
            ))}
          </div>
          {noTypes && (
            <p role="alert" className="mt-2 text-xs font-semibold text-coral">
              Pick at least one question type.
            </p>
          )}
        </fieldset>

        <div>
          <p className="mb-2 text-sm font-semibold">Answer with</p>
          <Segmented
            value={config.promptSide === 'term' ? 'definition' : 'term'}
            onChange={(answerWith) =>
              onChange({ ...config, promptSide: answerWith === 'definition' ? 'term' : 'definition' })
            }
            options={[
              { value: 'definition', label: 'Definitions' },
              { value: 'term', label: 'Terms' },
            ]}
          />
        </div>

        <div className="divide-y divide-[var(--oq-line)] border-t border-[var(--oq-line)]">
          <Toggle
            label="Starred terms only"
            checked={config.starredOnly}
            onChange={(starredOnly) => onChange({ ...config, starredOnly })}
          />
        </div>
      </fieldset>

      {startError && (
        <p role="alert" className="mt-6 text-sm font-semibold text-coral">
          Focus practice couldn’t start. Try again.
        </p>
      )}
      <Button size="lg" block className="mt-8" onClick={() => void onStart()} disabled={starting || noTypes || !maxQuestions}>
        {starting ? 'Starting…' : 'Start test'}
      </Button>
    </motion.div>
  )
}

function QuestionCard({
  index,
  question,
  answers,
  matches,
  disabled,
  onAnswer,
  onMatch,
}: {
  index: number
  question: TestQuestion
  answers: Answers
  matches: Matches
  disabled: boolean
  onAnswer: (value: string) => void
  onMatch: (promptId: string, answerId: string) => void
}) {
  const side = answerSide(question.promptSide)
  return (
    <motion.fieldset
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 8) * 0.03, duration: 0.2 }}
      disabled={disabled}
      className="min-w-0 rounded-2xl border border-[var(--oq-line)] bg-[var(--oq-surface)] px-6 py-6 oq-shadow"
    >
      <legend className="px-1 text-[11px] font-bold uppercase tracking-widest text-[var(--oq-text-faint)]">
        Question {index + 1}
      </legend>

      {question.type === 'matching' ? (
        <MatchingFields question={question} matches={matches} onMatch={onMatch} />
      ) : (
        <>
          <div className="mt-1 text-lg font-semibold leading-snug">
            <TestSide term={question.term} side={question.promptSide} />
          </div>

          {question.type === 'written' && (
            <Input
              value={answers[question.id] ?? ''}
              onChange={(e) => onAnswer(e.target.value)}
              placeholder="Type the answer"
              aria-label={`Answer for question ${index + 1}`}
              className="mt-4"
            />
          )}

          {question.type === 'choice' && (
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {question.choices.map((choice, choiceIndex) => (
                <TestOption
                  key={choice.id}
                  selected={answers[question.id] === choice.id}
                  onSelect={() => onAnswer(choice.id)}
                >
                  <TestSide term={choice} side={side} imageAlt={`Option ${choiceIndex + 1} picture`} />
                </TestOption>
              ))}
            </div>
          )}

          {question.type === 'trueFalse' && (
            <>
              <div className="mt-3 rounded-lg bg-[var(--oq-bg)] px-4 py-3 text-sm">
                <TestSide term={question.shownTerm} side={side} imageAlt="Proposed answer picture" />
              </div>
              <div className="mt-4 flex gap-3">
                {[
                  { value: 'true', label: 'True' },
                  { value: 'false', label: 'False' },
                ].map((option) => (
                  <TestOption
                    key={option.value}
                    selected={answers[question.id] === option.value}
                    onSelect={() => onAnswer(option.value)}
                    className="flex-1 font-bold"
                  >
                    {option.label}
                  </TestOption>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </motion.fieldset>
  )
}

function TestOption({
  selected,
  onSelect,
  className,
  children,
}: {
  selected: boolean
  onSelect: () => void
  className?: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={clsx(
        'flex min-h-11 min-w-0 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors',
        selected ? 'border-indigo-oq/70' : 'border-[var(--oq-line)] hover:border-[var(--oq-text-faint)]',
        className ?? 'font-medium',
      )}
    >
      {children}
      <span
        aria-hidden="true"
        className={clsx(
          'grid size-5 shrink-0 place-items-center rounded-full border',
          selected ? 'border-indigo-oq bg-indigo-oq text-white' : 'border-[var(--oq-text-faint)]',
        )}
      >
        {selected && <IconCheck width={13} height={13} />}
      </span>
    </button>
  )
}

function TestSide({
  term,
  side,
  imageAlt = `${side === 'term' ? 'Term' : 'Definition'} picture`,
}: {
  term: Term
  side: PromptSide
  imageAlt?: string
}) {
  const image = cardSideImage(term, side)
  const text = sideText(term, side)
  return (
    <span className="grid min-w-0 gap-2">
      {image && (
        <img src={image} alt={imageAlt} loading="lazy" className="max-h-48 max-w-full rounded-lg object-contain" />
      )}
      {text.trim() && <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</span>}
    </span>
  )
}

function MatchingFields({
  question,
  matches,
  onMatch,
}: {
  question: Extract<TestQuestion, { type: 'matching' }>
  matches: Matches
  onMatch: (promptId: string, answerId: string) => void
}) {
  const side = answerSide(question.promptSide)
  const showPictures = question.answers.some((answer) => cardSideImage(answer, side))
  const label = (index: number) => String.fromCharCode(65 + index)

  return (
    <>
      <p className="mb-4 text-sm font-semibold">Match each prompt with its answer.</p>
      {showPictures && (
        <ol className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {question.answers.map((answer, index) => (
            <li key={answer.id} className="min-w-0 rounded-lg bg-[var(--oq-bg)] p-3 text-sm">
              <span className="mb-1 block font-bold">{label(index)}</span>
              <TestSide term={answer} side={side} imageAlt={`Answer ${label(index)} picture`} />
            </li>
          ))}
        </ol>
      )}
      <div className="space-y-3">
        {question.prompts.map((prompt, index) => (
          <label key={prompt.id} className="grid items-center gap-3 sm:grid-cols-2">
            <span className="min-w-0 text-sm font-semibold">
              <TestSide term={prompt} side={question.promptSide} imageAlt={`Prompt ${index + 1} picture`} />
            </span>
            <select
              value={matches[`${question.id}:${prompt.id}`] ?? ''}
              onChange={(e) => onMatch(prompt.id, e.target.value)}
              aria-label={`Answer for ${sideText(prompt, question.promptSide).trim() || `picture ${index + 1}`}`}
              className="min-h-11 w-full min-w-0 rounded-lg border border-[var(--oq-line)] bg-[var(--oq-surface)] px-3 py-2.5 text-base pointer-fine:text-sm"
            >
              <option value="">Choose…</option>
              {question.answers.map((answer, index) => (
                <option key={answer.id} value={answer.id}>
                  {showPictures ? `${label(index)} · ` : ''}{sideText(answer, side) || 'Picture'}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
    </>
  )
}

function Results({
  marked,
  questions,
  answers,
  matches,
  history,
  onRetake,
  onBack,
}: {
  marked: Marked
  questions: TestQuestion[]
  answers: Answers
  matches: Matches
  history: ReadonlyMap<TermId, Progress>
  onRetake: () => void
  onBack: () => void
}) {
  const percent = marked.total === 0 ? 0 : Math.round((marked.correct / marked.total) * 100)
  const tone = percent >= 80 ? 'var(--color-mint)' : percent >= 50 ? 'var(--color-lemon)' : 'var(--color-coral)'

  return (
    <div>
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="rounded-2xl border border-[var(--oq-line)] bg-[var(--oq-surface)] px-8 py-10 text-center oq-shadow"
      >
        <h1 className="text-xs font-bold uppercase tracking-widest text-[var(--oq-text-faint)]">
          Your results
        </h1>
        <div className="mt-6 flex justify-center">
          <ProgressRing value={percent} color={tone}>
            <div>
              <p className="text-3xl font-extrabold">{percent}%</p>
              <p className="text-xs font-semibold text-[var(--oq-text-faint)]">
                {marked.correct}/{marked.total}
              </p>
            </div>
          </ProgressRing>
        </div>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button onClick={onRetake}>Take a new test</Button>
          <Button variant="secondary" onClick={onBack}>
            Back to set
          </Button>
        </div>
      </motion.div>

      <h2 className="mt-10 mb-4 text-lg font-bold">Review</h2>
      <div className="space-y-4">
        <AnimatePresence>
          {questions.map((question, index) => {
            const result = marked.perQuestion.get(question.id)
            const side = answerSide(question.promptSide)

            if (question.type === 'matching' && result instanceof Map) {
              return (
                <ReviewCard key={question.id} index={index} ok={[...result.values()].every(Boolean)}>
                  <div className="mt-3 divide-y divide-[var(--oq-line)]">
                    {question.prompts.map((prompt) => {
                      const pickedId = matches[`${question.id}:${prompt.id}`]
                      const picked = question.answers.find((a) => a.id === pickedId)
                      const ok = result.get(prompt.id) ?? false
                      return (
                        <div key={prompt.id} className="space-y-2 py-3 text-sm">
                          <div className="font-semibold">
                            <TestSide term={prompt} side={question.promptSide} />
                          </div>
                          <div className={ok ? 'text-mint' : 'text-coral'}>
                            <span className="text-[var(--oq-text-faint)]">You said: </span>
                            {picked ? <TestSide term={picked} side={side} /> : 'no answer'}
                          </div>
                          {!ok && (
                            <div>
                              <span className="text-[var(--oq-text-faint)]">Correct: </span>
                              <TestSide term={prompt} side={side} imageAlt="Correct answer picture" />
                            </div>
                          )}
                          <TestRecord history={history.get(prompt.id)?.test} />
                        </div>
                      )
                    })}
                  </div>
                </ReviewCard>
              )
            }

            if (question.type === 'matching') return null
            const ok = result === true
            const given = answers[question.id] ?? ''
            const picked = question.type === 'choice' ? question.choices.find((c) => c.id === given) : undefined
            const shownGiven = question.type === 'trueFalse' && given ? (given === 'true' ? 'True' : 'False') : given

            return (
              <ReviewCard key={question.id} index={index} ok={ok}>
                <div className="mt-1 font-semibold">
                  <TestSide term={question.term} side={question.promptSide} />
                </div>
                {question.type === 'trueFalse' && (
                  <div className="mt-2 text-sm text-[var(--oq-text-soft)]">
                    <TestSide term={question.shownTerm} side={side} imageAlt="Proposed answer picture" />
                  </div>
                )}
                <div className={clsx('mt-2 text-sm', ok ? 'text-mint' : 'text-coral')}>
                  <span className="text-[var(--oq-text-faint)]">You said: </span>
                  {picked ? <TestSide term={picked} side={side} imageAlt="Your answer picture" /> : shownGiven || 'no answer'}
                </div>
                {!ok && (
                  <div className="mt-1 text-sm">
                    <span className="text-[var(--oq-text-faint)]">Correct: </span>
                    <span className="font-semibold">
                      {question.type === 'trueFalse'
                        ? (question.isTrue ? 'True' : 'False')
                        : <TestSide term={question.term} side={side} imageAlt="Correct answer picture" />}
                    </span>
                  </div>
                )}
                {ok && question.type === 'written' && cardSideImage(question.term, side) && (
                  <div className="mt-2 text-sm">
                    <TestSide term={question.term} side={side} imageAlt="Correct answer picture" />
                  </div>
                )}
                {question.type === 'trueFalse' && !question.isTrue && (
                  <div className="mt-2 text-sm">
                    <span className="text-[var(--oq-text-faint)]">Matching answer: </span>
                    <TestSide term={question.term} side={side} imageAlt="Correct answer picture" />
                  </div>
                )}
                <TestRecord history={history.get(question.term.id)?.test} />
              </ReviewCard>
            )
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}

function TestRecord({ history }: { history?: AnswerHistory }) {
  if (!history) return null
  return (
    <p className="mt-3 text-xs font-medium text-[var(--oq-text-soft)]">
      Test record · {history.correct} right · {history.incorrect} wrong ·{' '}
      {history.streak >= TEST_MASTERY_STREAK ? 'Mastered' : `${history.streak}/${TEST_MASTERY_STREAK} in a row`}
    </p>
  )
}

function ReviewCard({
  index,
  ok,
  children,
}: {
  index: number
  ok: boolean
  children: React.ReactNode
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 8) * 0.03 }}
      className={clsx(
        'rounded-xl border-l-4 border border-[var(--oq-line)] bg-[var(--oq-surface)] px-5 py-4',
        ok ? 'border-l-mint' : 'border-l-coral',
      )}
    >
      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-[var(--oq-text-faint)]">
        <span
          className={clsx(
            'grid h-5 w-5 place-items-center rounded-full text-white',
            ok ? 'bg-mint' : 'bg-coral',
          )}
        >
          {ok ? <IconCheck width={12} height={12} /> : <IconClose width={12} height={12} />}
        </span>
        Question {index + 1}
      </div>
      {children}
    </motion.div>
  )
}
