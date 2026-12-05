import { useId, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import clsx from 'clsx'
import { cardImageSource } from '../../lib/cardImages'
import { IconRepeat } from '../ui/Icon'
import './flashcards.css'

interface CardSide {
  label: string
  text: string
  lang: string
  image?: string
}

interface FlipCardProps {
  flipped: boolean
  onFlip: () => void
  front: CardSide
  back: CardSide
  actions: ReactNode
  direction: number
}

export function FlipCard({ flipped, onFlip, front, back, actions, direction }: FlipCardProps) {
  const id = useId()
  const reducedMotion = useReducedMotion()
  const showFront = `Show ${front.label.toLowerCase()}`
  const showBack = `Show ${back.label.toLowerCase()}`

  return (
    <motion.div
      initial={{ opacity: 0, x: reducedMotion ? 0 : direction * 40 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: reducedMotion ? 0 : direction * -40 }}
      transition={{ duration: reducedMotion ? 0 : 0.18, ease: 'easeOut' }}
      className="flashcard-stack relative isolate w-full"
    >
      <button
        type="button"
        className="flashcard-flip relative block w-full cursor-pointer rounded-[var(--flashcard-radius)] text-left"
        aria-label={flipped ? showFront : showBack}
        aria-describedby={`${id}-${flipped ? 'back' : 'front'}`}
        onClick={onFlip}
      >
        <motion.span
          className="preserve-3d absolute inset-0 block"
          animate={{ rotateY: flipped && !reducedMotion ? 180 : 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.36, ease: [0.22, 0.78, 0.26, 1] }}
        >
          <CardFace
            {...front}
            textId={`${id}-front`}
            flipLabel={showBack}
            hidden={flipped}
            reducedMotion={reducedMotion}
          />
          <CardFace
            {...back}
            textId={`${id}-back`}
            flipLabel={showFront}
            hidden={!flipped}
            reducedMotion={reducedMotion}
            back
          />
        </motion.span>
      </button>
      <div className="absolute top-3 right-3 flex gap-1.5 sm:top-4 sm:right-5 sm:gap-2">
        {actions}
      </div>
    </motion.div>
  )
}

function CardFace({
  label,
  text,
  lang,
  image,
  textId,
  flipLabel,
  hidden,
  reducedMotion,
  back = false,
}: CardSide & {
  textId: string
  flipLabel: string
  hidden: boolean
  reducedMotion: boolean | null
  back?: boolean
}) {
  const src = cardImageSource(image)
  const textSize =
    text.length > 220
      ? 'text-lg sm:text-2xl'
      : text.length > 90
        ? 'text-xl sm:text-3xl'
        : 'text-3xl sm:text-[clamp(2rem,4vw,3.25rem)]'

  return (
    <span
      aria-hidden={hidden}
      className={clsx(
        'flashcard-face backface-hidden absolute inset-0 grid',
        back && 'flashcard-face-back',
        back && !reducedMotion && 'rotate-y-180',
        reducedMotion && hidden && 'invisible',
      )}
    >
      <span className="flashcard-side">{label}</span>
      <span id={textId} className="flashcard-content">
        {src && (
          <img
            src={src}
            alt={`${label} picture`}
            draggable={false}
            className={clsx('flashcard-image', text.trim() && 'flashcard-image-with-text')}
          />
        )}
        {text.trim() && (
          <span
            lang={lang}
            dir="auto"
            className={clsx('my-auto block w-full whitespace-pre-wrap [overflow-wrap:anywhere]', textSize)}
          >
            {text}
          </span>
        )}
      </span>
      <span className="flashcard-flip-label">
        <IconRepeat width={16} height={16} />
        {flipLabel}
      </span>
    </span>
  )
}
