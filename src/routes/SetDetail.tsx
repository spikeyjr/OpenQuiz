import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Page } from '../components/layout/AppShell'
import { ModeTiles } from '../components/ModeTiles'
import { Button, ButtonLink, IconButton } from '../components/ui/Button'
import { Menu } from '../components/ui/Menu'
import { Modal } from '../components/ui/Modal'
import { ShareModal } from '../components/ShareModal'
import { SetDescription } from '../components/SetDescription'
import { CardImageThumbnail } from '../components/CardImageThumbnail'
import { FlashcardAccuracy, FlashcardReadiness } from '../components/study/FlashcardReadiness'
import { ProgressBar } from '../components/ui/Progress'
import { Segmented } from '../components/ui/Toggle'
import {
  IconEdit,
  IconFlag,
  IconMore,
  IconShare,
  IconSound,
  IconStar,
  IconTrash,
} from '../components/ui/Icon'
import NotFound from './NotFound'
import { useAsync } from '../hooks/useAsync'
import { deleteSet, duplicateSet, getSet, listFolders, moveSetToFolder, toggleStar } from '../store/sets'
import { loadFlashcardTime, loadProgress, resetProgress } from '../store/progress'
import { tallyMastery } from '../lib/scheduler'
import { summarizeFlashcardAnswers, tallyFlashcardReadiness, type FlashcardAccuracyGroup } from '../lib/flashcardProgress'
import { download, slugify, toCsv, toExport } from '../lib/exportSet'
import { pluralize } from '../lib/format'
import { speak } from '../lib/tts'
import { hasImageOnlySide } from '../lib/cardImages'

type Filter = 'all' | 'starred'
type AccuracyFilter = 'all' | FlashcardAccuracyGroup

export default function SetDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<Filter>('all')
  const [accuracyFilter, setAccuracyFilter] = useState<AccuracyFilter>('all')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)

  const { value: set, loading, refresh } = useAsync(() => getSet(id), [id])
  const { value: progress, refresh: refreshProgress } = useAsync(() => loadProgress(id), [id])
  const { value: flashcardTime = 0, refresh: refreshFlashcardTime } = useAsync(() => loadFlashcardTime(id), [id])
  const { value: folders = [] } = useAsync(listFolders, [])

  const mastery = useMemo(
    () => tallyMastery(set?.terms ?? [], progress ?? new Map()),
    [set, progress],
  )
  const readiness = useMemo(() => tallyFlashcardReadiness(set?.terms ?? [], progress), [set, progress])

  const visibleTerms = useMemo(() => (set?.terms ?? []).filter((term) =>
    (filter === 'all' || term.starred) &&
    (accuracyFilter === 'all' || summarizeFlashcardAnswers(progress?.get(term.id)?.flashcards).group === accuracyFilter),
  ), [set, filter, accuracyFilter, progress])

  if (loading) return <Page />
  if (!set) return <NotFound />

  const starredCount = set.terms.filter((t) => t.starred).length

  return (
    <Page
      width="max-w-[1100px]"
      className="pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold leading-tight [overflow-wrap:anywhere] sm:text-4xl">{set.title}</h1>
          <SetDescription text={set.description} className="mt-3 max-w-2xl" />
          <p className="mt-2 text-sm font-medium text-[var(--oq-text-soft)]">
            {pluralize(set.terms.length, 'term')}
            {starredCount > 0 && ` · ${starredCount} starred`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <IconButton label="Edit set" onClick={() => navigate(`/set/${set.id}/edit`)}>
            <IconEdit />
          </IconButton>
          <Menu
            align="right"
            trigger={({ toggle }) => (
              <IconButton label="More options" onClick={toggle}>
                <IconMore />
              </IconButton>
            )}
            items={[
              {
                label: 'Share as a link',
                icon: <IconShare width={16} height={16} />,
                onSelect: () => setShareOpen(true),
              },
              {
                label: 'Export as JSON',
                icon: <IconShare width={16} height={16} />,
                onSelect: () =>
                  download(`${slugify(set.title)}.json`, JSON.stringify(toExport(set), null, 2)),
              },
              {
                label: 'Export as CSV',
                icon: <IconShare width={16} height={16} />,
                onSelect: () => download(`${slugify(set.title)}.csv`, toCsv(set), 'text/csv'),
              },
              {
                label: 'Duplicate set',
                onSelect: async () => {
                  const copy = await duplicateSet(set.id)
                  if (copy) navigate(`/set/${copy.id}`)
                },
              },
              {
                label: 'Reset progress',
                onSelect: async () => {
                  await resetProgress(set.id)
                  setAccuracyFilter('all')
                  refreshProgress()
                  refreshFlashcardTime()
                },
              },
              {
                label: 'Delete set',
                icon: <IconTrash width={16} height={16} />,
                danger: true,
                onSelect: () => setConfirmDelete(true),
              },
            ]}
          />
        </div>
      </div>

      {mastery.total > 0 && mastery.percent > 0 && (
        <div className="mt-6 rounded-xl border border-[var(--oq-line)] bg-[var(--oq-surface)] px-5 py-4">
          <div className="flex items-center justify-between text-sm font-semibold">
            <span>{mastery.mastered} mastered</span>
            <span className="text-[var(--oq-text-faint)]">{mastery.remaining} to go</span>
          </div>
          <ProgressBar className="mt-2.5" value={mastery.percent} color="var(--color-mint)" />
        </div>
      )}

      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-4">
          <h2 className="text-lg font-bold">Study modes</h2>
          <ButtonLink to={`/set/${set.id}/focus`} size="sm" variant="secondary" icon={<IconFlag />}>
            Focus practice
          </ButtonLink>
        </div>
        <ModeTiles setId={set.id} />
        {set.terms.some(hasImageOnlySide) && (
          <p className="mt-3 text-sm text-[var(--oq-text-soft)]">
            Cards with a picture in place of text are available in Flashcards and Test.
          </p>
        )}
      </section>

      {readiness.total > 0 && (
        <div className="mt-6">
          <FlashcardReadiness tally={readiness} ms={flashcardTime} />
        </div>
      )}

      <section className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Terms in this set</h2>
          <div className="flex flex-wrap items-center gap-2">
            {starredCount > 0 && (
              <Segmented
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'starred', label: `Starred (${starredCount})` },
                ]}
              />
            )}
            {readiness.graded > 0 && (
              <select
                aria-label="Filter terms by flashcard accuracy"
                className="min-h-11 max-w-full rounded-lg border border-[var(--oq-line)] bg-[var(--oq-surface)] px-3 text-base font-semibold pointer-fine:text-sm"
                value={accuracyFilter}
                onChange={(event) => setAccuracyFilter(event.target.value as AccuracyFilter)}
              >
                <option value="all">All accuracy levels</option>
                <option value="always-right">100% right</option>
                <option value="mixed">Mixed results</option>
                <option value="always-missed">Always missed</option>
                <option value="ungraded">Unrated</option>
              </select>
            )}
          </div>
        </div>

        {visibleTerms.length === 0 && set.terms.length > 0 && (
          <p className="mt-4 text-sm text-[var(--oq-text-soft)]">No cards match this filter.</p>
        )}
        <ul className="mt-4 space-y-3">
          {visibleTerms.map((term) => (
            <li
              key={term.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-2xl border border-[var(--oq-line)] bg-[var(--oq-surface)] px-4 py-3 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)_auto] sm:gap-x-4 sm:px-5"
            >
              <div className="min-w-0">
                <span dir="auto" className="block whitespace-pre-wrap font-semibold [overflow-wrap:anywhere]">{term.term}</span>
                <CardImageThumbnail image={term.image} alt="Term picture" />
                {readiness.graded > 0 && (
                  <div className="mt-1.5">
                    <FlashcardAccuracy answers={progress?.get(term.id)?.flashcards} />
                  </div>
                )}
              </div>
              <div className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto sm:border-l sm:border-[var(--oq-line)] sm:pl-5">
                <span dir="auto" className="block whitespace-pre-wrap text-sm text-[var(--oq-text-soft)] [overflow-wrap:anywhere]">
                  {term.definition}
                </span>
                <CardImageThumbnail image={term.definitionImage} alt="Definition picture" />
              </div>
              <span className="flex items-center gap-1 justify-self-end">
                <IconButton
                  label={`Listen to ${term.term}`}
                  size="sm"
                  disabled={!term.term.trim()}
                  onClick={() => speak(term.term, set.termLang)}
                >
                  <IconSound width={16} height={16} />
                </IconButton>
                <IconButton
                  label={`${term.starred ? 'Unstar' : 'Star'} ${term.term.trim() ? term.term : 'this card'}`}
                  size="sm"
                  active={term.starred}
                  onClick={async () => {
                    await toggleStar(set.id, term.id)
                    refresh()
                  }}
                >
                  <IconStar width={16} height={16} filled={term.starred} />
                </IconButton>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10 flex flex-wrap items-center gap-3 border-t border-[var(--oq-line)] pt-6">
        <label className="text-xs font-semibold text-[var(--oq-text-faint)]">
          Folder
          <select
            value={set.folderId ?? ''}
            onChange={async (e) => {
              await moveSetToFolder(set.id, e.target.value || undefined)
              refresh()
            }}
            className="ml-2 rounded-md border border-[var(--oq-line)] bg-[var(--oq-surface)] px-2 py-1 text-base font-semibold text-[var(--oq-text)] pointer-fine:text-xs"
          >
            <option value="">No folder</option>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </select>
        </label>
        <ButtonLink to={`/set/${set.id}/edit`} variant="ghost" size="sm">
          Edit this set
        </ButtonLink>
      </section>

      <ShareModal set={set} open={shareOpen} onClose={() => setShareOpen(false)} />

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this set?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await deleteSet(set.id)
                navigate('/library')
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--oq-text-soft)]">
          “{set.title}” and its progress will be removed from this device. This cannot be undone —
          export it first if you want a copy.
        </p>
      </Modal>
    </Page>
  )
}
