import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion, Reorder } from 'motion/react'
import { Page } from '../components/layout/AppShell'
import { Button, IconButton } from '../components/ui/Button'
import { IconClose, IconPlus, IconShuffle, IconTrash } from '../components/ui/Icon'
import { Textarea, UnderlineInput } from '../components/ui/Input'
import { ImportModal } from '../components/ImportModal'
import { CardImageEditor } from '../components/CardImageEditor'
import { SetDescription } from '../components/SetDescription'
import { blankSet, blankTerm, getSet, saveSet } from '../store/sets'
import { LANGUAGES } from '../lib/tts'
import { hasCardContent } from '../lib/cardImages'
import type { StudySet, Term } from '../lib/types'

function LanguageSelect({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (value: string) => void
  label: string
}) {
  return (
    <label className="flex items-center gap-2 text-xs font-semibold text-[var(--oq-text-faint)]">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-[var(--oq-line)] bg-[var(--oq-surface)] px-2 py-1 text-base font-semibold text-[var(--oq-text)] pointer-fine:text-xs"
      >
        {LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.label}
          </option>
        ))}
      </select>
    </label>
  )
}

export default function EditSet() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [set, setSet] = useState<StudySet | null>(() => (id ? null : blankSet()))
  const [importOpen, setImportOpen] = useState(false)
  const [error, setError] = useState('')
  const [pendingImages, setPendingImages] = useState(0)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!id) return
    void getSet(id).then((found) => setSet(found ?? blankSet()))
  }, [id])

  if (!set) return <Page />

  const description = set.description ?? ''
  const saveDisabled = saving || pendingImages > 0
  const patch = (changes: Partial<StudySet>) => setSet((current) => current && { ...current, ...changes })
  const patchTerms = (update: (terms: Term[]) => Term[]) =>
    setSet((current) => current && { ...current, terms: update(current.terms) })

  const patchTerm = (termId: string, changes: Partial<Term>) =>
    patchTerms((terms) => terms.map((t) => (t.id === termId ? { ...t, ...changes } : t)))

  const removeTerm = (termId: string) =>
    patchTerms((terms) => terms.filter((t) => t.id !== termId))

  const addTerm = () => {
    const term = blankTerm()
    patchTerms((terms) => [...terms, term])
  }

  const submit = async () => {
    if (saveDisabled) return
    if (!set.title.trim()) {
      setError('Give your set a title.')
      return
    }
    const filledCount = set.terms.filter((t) =>
      (t.term.trim() || t.image) && (t.definition.trim() || t.definitionImage),
    ).length
    if (filledCount < 2) {
      setError('Add text or a picture to both sides of at least two cards.')
      return
    }
    setError('')
    setSaving(true)
    try {
      const saved = await saveSet(set)
      navigate(`/set/${saved.id}`)
    } catch {
      setError('Could not save this set. Your changes are still here.')
      setSaving(false)
    }
  }

  return (
    <Page width="max-w-[1100px]">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-extrabold">
          {id ? 'Edit set' : 'Create a new study set'}
        </h1>
        <div className="flex items-center gap-3">
          <Button variant="secondary" size="sm" disabled={saving} onClick={() => setImportOpen(true)}>
            Import
          </Button>
          <Button disabled={saveDisabled} onClick={submit}>{id ? 'Done' : 'Create'}</Button>
        </div>
      </header>

      <div className="mt-8 space-y-5" inert={saving}>
        <UnderlineInput
          value={set.title}
          onChange={(e) => patch({ title: e.target.value })}
          placeholder='Subject, chapter, unit'
          caption="Title"
          aria-label="Set title"
        />
        <div>
          <label htmlFor="set-description" className="mb-2 block text-sm font-semibold">
            Set description
          </label>
          <Textarea
            id="set-description"
            rows={4}
            value={description}
            onChange={(e) => patch({ description: e.target.value })}
            placeholder="What does this set cover?"
            aria-describedby="set-description-help"
          />
          <p id="set-description-help" className="mt-1 text-xs text-[var(--oq-text-soft)]">
            Use <code>**bold**</code>, <code>## Heading</code>, or <code>-</code> for bullets.
          </p>
          {description.trim() && (
            <details className="mt-3 rounded-xl border border-[var(--oq-line)] bg-[var(--oq-surface)]">
              <summary className="cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold">
                Preview description
              </summary>
              <SetDescription text={description} className="border-t border-[var(--oq-line)] p-4" />
            </details>
          )}
        </div>
        <div className="flex flex-wrap gap-6">
          <LanguageSelect
            label="Term language"
            value={set.termLang}
            onChange={(termLang) => patch({ termLang })}
          />
          <LanguageSelect
            label="Definition language"
            value={set.defLang}
            onChange={(defLang) => patch({ defLang })}
          />
          <button
            type="button"
            onClick={() => patchTerms((terms) => [...terms].reverse())}
            className="flex items-center gap-1.5 text-xs font-semibold text-indigo-oq"
          >
            <IconShuffle width={14} height={14} /> Reverse order
          </button>
        </div>
      </div>

      <Reorder.Group
        inert={saving}
        axis="y"
        values={set.terms}
        onReorder={(order) =>
          patchTerms((terms) => {
            const byId = new Map(terms.map((term) => [term.id, term]))
            return order.map((term) => byId.get(term.id) ?? term)
          })
        }
        className="mt-8 space-y-3"
      >
        <AnimatePresence initial={false}>
          {set.terms.map((term, index) => (
            <Reorder.Item
              key={term.id}
              value={term}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0, marginTop: 0 }}
              transition={{ duration: 0.18 }}
              className="rounded-xl border border-[var(--oq-line)] bg-[var(--oq-surface)]"
            >
              <div className="flex items-center justify-between border-b border-[var(--oq-line)] px-5 py-2.5">
                <span className="cursor-grab text-sm font-bold text-[var(--oq-text-faint)] active:cursor-grabbing">
                  {index + 1}
                </span>
                <IconButton
                  label={`Remove term ${index + 1}`}
                  size="sm"
                  onClick={() => removeTerm(term.id)}
                  disabled={set.terms.length <= 1}
                >
                  <IconTrash width={16} height={16} />
                </IconButton>
              </div>
              <div className="grid gap-6 px-5 py-4 sm:grid-cols-2">
                {(['term', 'definition'] as const).map((side) => {
                  const caption = side === 'term' ? 'Term' : 'Definition'
                  const label = `${caption} ${index + 1}`
                  const imageKey = side === 'term' ? 'image' : 'definitionImage'
                  return (
                    <div key={side} className="min-w-0">
                      <UnderlineInput
                        value={term[side]}
                        onChange={(e) => patchTerm(term.id, { [side]: e.target.value })}
                        caption={caption}
                        placeholder={`Enter ${side}`}
                        aria-label={label}
                        onKeyDown={(e) => {
                          if (side === 'definition' && e.key === 'Enter' && index === set.terms.length - 1) addTerm()
                        }}
                      />
                      <CardImageEditor
                        label={label}
                        value={term[imageKey]}
                        onChange={(image) => patchTerm(term.id, { [imageKey]: image })}
                        onPendingChange={(change) => setPendingImages((count) => count + change)}
                      />
                    </div>
                  )
                })}
              </div>
            </Reorder.Item>
          ))}
        </AnimatePresence>
      </Reorder.Group>

      <motion.button
        type="button"
        disabled={saving}
        onClick={addTerm}
        whileTap={{ scale: 0.99 }}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--oq-line)] py-6 text-sm font-bold text-[var(--oq-text-soft)] transition-colors hover:border-indigo-oq hover:text-indigo-oq"
      >
        <IconPlus width={18} height={18} /> Add a card
      </motion.button>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center justify-between gap-3 rounded-lg bg-coral-soft px-4 py-3 text-sm font-semibold text-[#a63a28]"
        >
          {error}
          <IconButton label="Dismiss" size="sm" onClick={() => setError('')}>
            <IconClose width={16} height={16} />
          </IconButton>
        </div>
      )}

      <div className="mt-8 flex justify-end">
        <Button size="lg" disabled={saveDisabled} onClick={submit}>
          {id ? 'Save changes' : 'Create set'}
        </Button>
      </div>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={(terms) =>
          patchTerms((current) => [...current.filter(hasCardContent), ...terms])
        }
      />
    </Page>
  )
}
