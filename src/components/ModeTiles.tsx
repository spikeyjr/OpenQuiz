import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import {
  IconArrowRight,
  IconBrain,
  IconCards,
  IconGravity,
  IconMatch,
  IconPencil,
  IconSpell,
  IconTest,
} from './ui/Icon'
import type { StudyMode } from '../lib/types'

export interface ModeMeta {
  mode: StudyMode
  label: string
  blurb: string
  icon: ReactNode
  accent: string
}

export const MODES: ModeMeta[] = [
  {
    mode: 'flashcards',
    label: 'Flashcards',
    blurb: 'Flip through at your own pace',
    icon: <IconCards />,
    accent: '#4255ff',
  },
  {
    mode: 'learn',
    label: 'Learn',
    blurb: 'Adaptive rounds until it sticks',
    icon: <IconBrain />,
    accent: '#7c5cff',
  },
  {
    mode: 'write',
    label: 'Write',
    blurb: 'Type every answer from memory',
    icon: <IconPencil />,
    accent: '#0f9bd7',
  },
  {
    mode: 'spell',
    label: 'Spell',
    blurb: 'Listen and type what you hear',
    icon: <IconSpell />,
    accent: '#21bf73',
  },
  {
    mode: 'test',
    label: 'Test',
    blurb: 'A graded practice exam',
    icon: <IconTest />,
    accent: '#e0a800',
  },
  {
    mode: 'match',
    label: 'Match',
    blurb: 'Pair them up against the clock',
    icon: <IconMatch />,
    accent: '#ff725b',
  },
  {
    mode: 'gravity',
    label: 'Gravity',
    blurb: 'Answer before it hits the ground',
    icon: <IconGravity />,
    accent: '#c2418f',
  },
]

export function ModeTiles({ setId }: { setId: string }) {
  const [flashcards, ...practiceModes] = MODES

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      <Link
        to={`/set/${setId}/${flashcards.mode}`}
        className="group relative isolate col-span-full flex min-w-0 items-center gap-3 overflow-hidden rounded-2xl bg-linear-to-br from-[#3434bd] to-[#24205f] p-4 text-white motion-safe:transition-transform motion-safe:hover:-translate-y-0.5 sm:p-5 lg:col-span-1 lg:row-span-2 lg:flex-col lg:items-start"
      >
        <span className="pointer-events-none absolute -top-16 -right-16 -z-10 size-52 rounded-full border border-white/15 shadow-[0_0_0_22px_#ffffff0d,0_0_0_46px_#ffffff08]" aria-hidden="true" />
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/16 sm:size-12">
          {flashcards.icon}
        </span>
        <span className="min-w-0 lg:mt-auto">
          <span className="block text-base font-bold sm:text-lg">{flashcards.label}</span>
          <span className="mt-1 block text-xs leading-relaxed text-indigo-100">{flashcards.blurb}</span>
        </span>
        <span className="ml-auto grid size-9 shrink-0 place-items-center rounded-full border border-white/30 bg-white/10 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 lg:mt-2 lg:ml-0">
          <IconArrowRight width={17} height={17} />
        </span>
      </Link>

      {practiceModes.map((meta) => (
        <Link
          key={meta.mode}
          to={`/set/${setId}/${meta.mode}`}
          className="group flex min-w-0 flex-col rounded-2xl border border-[var(--oq-line)] bg-[var(--oq-surface)] p-3.5 transition-[border-color,box-shadow] hover:border-indigo-oq/50 hover:oq-shadow sm:p-4"
        >
          <span className="flex items-center justify-between gap-2">
            <span
              className="grid size-9 place-items-center rounded-lg"
              style={{
                background: `color-mix(in srgb, ${meta.accent} 14%, transparent)`,
                color: `color-mix(in srgb, ${meta.accent} 46%, var(--oq-text))`,
              }}
            >
              {meta.icon}
            </span>
            <IconArrowRight width={16} height={16} className="text-[var(--oq-text-soft)] motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
          </span>
          <span className="mt-3 text-sm font-bold">{meta.label}</span>
          <span className="mt-0.5 text-xs leading-relaxed text-[var(--oq-text-soft)]">
            {meta.blurb}
          </span>
        </Link>
      ))}
    </div>
  )
}
