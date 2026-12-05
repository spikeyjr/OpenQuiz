import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ModeChrome, ModeLoading, NotEnoughTerms } from '../../components/study/ModeChrome'
import { FlipCard } from '../../components/study/FlipCard'
import { FlashcardAccuracy, FlashcardReadiness } from '../../components/study/FlashcardReadiness'
import { Button, IconButton } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { ProgressBar } from '../../components/ui/Progress'
import { Segmented, Toggle } from '../../components/ui/Toggle'
import {
  IconArrowLeft,
  IconArrowRight,
  IconCards,
  IconCheck,
  IconClock,
  IconClose,
  IconPause,
  IconPlay,
  IconShuffle,
  IconSound,
  IconStar,
  IconUndo,
} from '../../components/ui/Icon'
import NotFound from '../NotFound'
import { useDeck, useStudySet } from '../../hooks/useStudySet'
import { useKeyboard } from '../../hooks/useKeyboard'
import { useFlashcardTimer } from '../../hooks/useFlashcardTimer'
import { recordFlashcardAnswer } from '../../store/progress'
import { toggleStar } from '../../store/sets'
import { useSettings } from '../../store/useSettings'
import { speak } from '../../lib/tts'
import { formatStudyTime, pluralize } from '../../lib/format'
import { tallyFlashcardReadiness } from '../../lib/flashcardProgress'

type Sorted = Record<string, 'known' | 'learning'>

export default function Flashcards() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { set, loading, progress, reloadProgress, reloadSet } = useStudySet(id)
  const { settings, update } = useSettings()

  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [direction, setDirection] = useState(1)
  const [shuffled, setShuffled] = useState(settings.shuffleDefault)
  const [starredOnly, setStarredOnly] = useState(false)
  const [seed, setSeed] = useState(1)
  const [autoplay, setAutoplay] = useState(false)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [sortMode, setSortMode] = useState(false)
  const [sorted, setSorted] = useState<Sorted>({})
  const [savingGrade, setSavingGrade] = useState(false)
  const [gradeError, setGradeError] = useState(false)
  const grading = useRef(false)
  /** When set, the deck is narrowed to just these ids (review-what-you-missed). */
  const [restrictIds, setRestrictIds] = useState<string[] | null>(null)

  const pool = useMemo(
    () =>
      restrictIds ? (set?.terms ?? []).filter((t) => restrictIds.includes(t.id)) : set?.terms,
    [set?.terms, restrictIds],
  )
  const deck = useDeck(pool, { shuffled, starredOnly, seed })
  const current = deck[index]
  const finished = index >= deck.length && deck.length > 0
  const elapsedMs = useFlashcardTimer(id, !loading && !!current && !optionsOpen)
  const readiness = useMemo(() => tallyFlashcardReadiness(set?.terms ?? [], progress), [set, progress])

  const term = { label: 'Term', text: current?.term ?? '', lang: set?.termLang ?? 'en-US', image: current?.image }
  const definition = {
    label: 'Definition',
    text: current?.definition ?? '',
    lang: set?.defLang ?? 'en-US',
    image: current?.definitionImage,
  }
  const [front, back] = settings.promptSide === 'term' ? [term, definition] : [definition, term]

  function readCurrentSide() {
    const side = flipped ? back : front
    speak(side.text, side.lang)
  }

  function flipFromKeyboard(event: KeyboardEvent) {
    const target = event.target
    const interactive = target instanceof Element && target.closest(
      'button, a[href], input, textarea, select, [contenteditable], [role="button"]',
    )
    if (event.defaultPrevented || !current || interactive) return

    event.preventDefault()
    if (!event.repeat) setFlipped((f) => !f)
  }

  const tally = useMemo(() => {
    const values = Object.values(sorted)
    return {
      known: values.filter((v) => v === 'known').length,
      learning: values.filter((v) => v === 'learning').length,
    }
  }, [sorted])

  const go = useCallback(
    (delta: number) => {
      setDirection(delta)
      setFlipped(false)
      setIndex((i) => Math.min(deck.length, Math.max(0, i + delta)))
    },
    [deck.length],
  )

  const sortCurrent = useCallback(
    async (verdict: 'known' | 'learning') => {
      if (!current || grading.current) return
      grading.current = true
      setSavingGrade(true)
      setGradeError(false)
      try {
        await recordFlashcardAnswer(id, current.id, verdict === 'known')
        setSorted((s) => ({ ...s, [current.id]: verdict }))
        go(1)
        void reloadProgress().catch(() => {})
      } catch {
        setGradeError(true)
      } finally {
        grading.current = false
        setSavingGrade(false)
      }
    },
    [current, go, id, reloadProgress],
  )

  const resetRound = useCallback(() => {
    setSorted({})
    setIndex(0)
    setFlipped(false)
    setGradeError(false)
  }, [])

  function toggleTracking() {
    setSortMode((enabled) => !enabled)
    setSorted({})
    setAutoplay(false)
    setGradeError(false)
  }

  const restart = useCallback(
    (onlyMissed = false) => {
      if (onlyMissed) {
        const missed = Object.entries(sorted)
          .filter(([, verdict]) => verdict === 'learning')
          .map(([termId]) => termId)
        if (missed.length === 0) return
        setRestrictIds(missed)
        setStarredOnly(false)
      } else {
        setRestrictIds(null)
      }
      resetRound()
    },
    [resetRound, sorted],
  )

  // Autoplay: reveal, then advance.
  useEffect(() => {
    if (!autoplay || sortMode || optionsOpen || finished || !current) return
    const timer = setTimeout(() => {
      if (flipped) go(1)
      else setFlipped(true)
    }, flipped ? 2600 : 2200)
    return () => clearTimeout(timer)
  }, [autoplay, sortMode, optionsOpen, flipped, current, finished, go])

  useKeyboard({
    ArrowLeft: () => !grading.current && go(-1),
    ArrowRight: () => !grading.current && go(1),
    '! ': flipFromKeyboard,
    '!Enter': flipFromKeyboard,
    a: (event) => sortMode && !event.repeat && void sortCurrent('learning'),
    d: (event) => sortMode && !event.repeat && void sortCurrent('known'),
    s: readCurrentSide,
  }, !optionsOpen && !loading && deck.length > 0)

  if (loading) return <ModeLoading />
  if (!set) return <NotFound />
  if (set.terms.length === 0) return <NotEnoughTerms setId={id} need={1} />

  const position = Math.min(index + 1, deck.length)
  const lastCard = position === deck.length

  return (
    <ModeChrome
      setId={id}
      title="Flashcards"
      subtitle={set.title}
      icon={<IconCards />}
      className="flashcards-study"
      onSettings={() => {
        if (!grading.current) setOptionsOpen(true)
      }}
      actions={
        <>
          <IconButton
            label={shuffled ? 'Turn shuffle off' : 'Shuffle cards'}
            active={shuffled}
            data-active={shuffled}
            className="flashcards-tool"
            disabled={savingGrade}
            onClick={() => {
              setShuffled((s) => !s)
              setSeed(Date.now() % 100000)
              resetRound()
            }}
          >
            <IconShuffle />
          </IconButton>
          <IconButton
            label={autoplay ? 'Pause autoplay' : 'Play cards automatically'}
            active={autoplay}
            data-active={autoplay}
            className="flashcards-tool"
            disabled={sortMode}
            onClick={() => setAutoplay((p) => !p)}
          >
            {autoplay ? <IconPause /> : <IconPlay />}
          </IconButton>
        </>
      }
    >
      <div className="flashcards-session mx-auto w-full max-w-[910px] px-4 pb-8 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 sm:mb-5">
          <div className="flex min-w-44 flex-1 items-center gap-3 text-sm font-semibold sm:gap-4">
            <span className="shrink-0 text-[var(--oq-text-soft)]">Card</span>
            <span className="shrink-0 tabular-nums" aria-live="polite">{position} / {deck.length}</span>
            <ProgressBar
              label="Deck position"
              value={position}
              max={deck.length}
              height="h-1.5"
              color="var(--oq-study-accent)"
            />
          </div>
          {current && (
            <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[var(--oq-text-soft)] tabular-nums">
              <IconClock width={16} height={16} />
              <span className="sr-only">Time this session </span>
              {formatStudyTime(elapsedMs)}
            </span>
          )}
        </div>
        {current && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <FlashcardAccuracy answers={progress.get(current.id)?.flashcards} />
            {sortMode ? (
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold" aria-live="polite">
                <span className="flashcards-status flashcards-learning">{tally.learning} still learning</span>
                <span className="flashcards-status flashcards-known">{tally.known} know</span>
              </div>
            ) : (
              <Button variant="secondary" size="sm" onClick={toggleTracking}>
                Track answers
              </Button>
            )}
          </div>
        )}

        <div className="relative">
          <AnimatePresence mode="wait" initial={false}>
            {finished ? (
              <motion.div
                key="done"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flashcards-complete grid w-full place-items-center border border-[var(--oq-line)] bg-[var(--oq-surface)] px-4 py-8 text-center sm:px-8 sm:py-12"
              >
                <div className="w-full max-w-lg">
                  <div className="flashcards-known flashcards-status mx-auto grid size-14 place-items-center">
                    <IconCheck width={26} height={26} />
                  </div>
                  <h2 className="mt-4 text-2xl font-bold sm:text-3xl">You finished the deck</h2>
                  <p className="mt-2 text-sm text-[var(--oq-text-soft)]">
                    {sortMode
                      ? `${tally.known} known · ${tally.learning} still learning`
                      : `${pluralize(deck.length, 'card')} reviewed`}
                  </p>
                  <div className="mt-5 text-left">
                    <FlashcardReadiness tally={readiness} ms={elapsedMs} timeLabel="Session" />
                  </div>
                  <div className="mt-5 flex flex-wrap justify-center gap-3">
                    <Button onClick={() => restart()}>Study again</Button>
                    {tally.learning > 0 && (
                      <Button variant="secondary" onClick={() => restart(true)}>
                        Review the {tally.learning} you missed
                      </Button>
                    )}
                    <Button variant="ghost" onClick={() => navigate(`/set/${id}/learn`)}>
                      Try Learn mode
                    </Button>
                  </div>
                </div>
              </motion.div>
            ) : (
              current && (
                <FlipCard
                  key={current.id}
                  direction={direction}
                  flipped={flipped}
                  onFlip={() => setFlipped((f) => !f)}
                  front={front}
                  back={back}
                  actions={
                    <>
                      <IconButton
                        label="Read aloud"
                        className="flashcards-card-tool"
                        disabled={!(flipped ? back : front).text.trim()}
                        onClick={readCurrentSide}
                      >
                        <IconSound width={18} height={18} />
                      </IconButton>
                      <IconButton
                        label={current.starred ? 'Unstar this card' : 'Star this card'}
                        className="flashcards-card-tool"
                        active={current.starred}
                        data-active={current.starred}
                        onClick={async () => {
                          await toggleStar(id, current.id)
                          await reloadSet()
                        }}
                      >
                        <IconStar width={18} height={18} filled={current.starred} />
                      </IconButton>
                    </>
                  }
                />
              )
            )}
          </AnimatePresence>
        </div>

        {!finished && (
          <>
            {sortMode ? (
              <div className="mt-8 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                <Button
                  variant="ghost"
                  className="flashcards-verdict flashcards-learning"
                  icon={<IconClose width={17} height={17} />}
                  disabled={savingGrade}
                  onClick={() => void sortCurrent('learning')}
                >
                  Still learning
                </Button>
                <Button
                  variant="ghost"
                  className="flashcards-verdict flashcards-known"
                  icon={<IconCheck width={17} height={17} />}
                  disabled={savingGrade}
                  onClick={() => void sortCurrent('known')}
                >
                  Know it
                </Button>
              </div>
            ) : (
              <div className="mt-8 flex items-center justify-center gap-3">
                <Button
                  variant="secondary"
                  icon={<IconArrowLeft width={18} height={18} />}
                  aria-label="Previous card"
                  onClick={() => go(-1)}
                  disabled={index === 0}
                >
                  Previous
                </Button>
                <Button
                  iconRight={<IconArrowRight width={18} height={18} />}
                  aria-label={lastCard ? 'Finish deck' : 'Next card'}
                  onClick={() => go(1)}
                >
                  {lastCard ? 'Finish' : 'Next'}
                </Button>
              </div>
            )}

            {gradeError && (
              <p role="alert" className="mt-3 text-center text-sm text-[var(--oq-text-soft)]">
                This answer could not be saved. Try grading the card again.
              </p>
            )}
            {(sortMode || index > 0) && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2">
                {sortMode && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={savingGrade}
                    onClick={toggleTracking}
                    className="flashcards-utility"
                  >
                    Just flip through
                  </Button>
                )}
                {index > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flashcards-utility"
                    icon={<IconUndo width={15} height={15} />}
                    disabled={savingGrade}
                    onClick={() => restart()}
                  >
                    Start over
                  </Button>
                )}
              </div>
            )}
            <p className="flashcards-keyboard-hint mt-1 text-center text-xs text-[var(--oq-text-soft)]">
              Click or press Space to flip
            </p>
          </>
        )}
      </div>

      <Modal open={optionsOpen} onClose={() => setOptionsOpen(false)} title="Options">
        <div className="divide-y divide-[var(--oq-line)]">
          <div className="pb-4">
            <p className="mb-2 text-sm font-semibold">Front of card</p>
            <Segmented
              value={settings.promptSide}
              onChange={(promptSide) => void update({ promptSide })}
              options={[
                { value: 'term', label: 'Term' },
                { value: 'definition', label: 'Definition' },
              ]}
            />
          </div>
          <Toggle
            label="Shuffle"
            hint="Randomise the order of the deck"
            checked={shuffled}
            onChange={(v) => {
              setShuffled(v)
              setSeed(Date.now() % 100000)
              resetRound()
            }}
          />
          <Toggle
            label="Starred terms only"
            hint="Skip everything you haven't starred"
            checked={starredOnly}
            onChange={(v) => {
              setStarredOnly(v)
              resetRound()
            }}
          />
          {!sortMode && (
            <Toggle
              label="Autoplay"
              hint="Flip and advance automatically"
              checked={autoplay}
              onChange={setAutoplay}
            />
          )}
        </div>
      </Modal>
    </ModeChrome>
  )
}
