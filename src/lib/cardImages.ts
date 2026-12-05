import type { PromptSide, Term } from './types'

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const CARD_IMAGE_ACCEPT = IMAGE_TYPES.join(',')

export function cardImageSource(value: unknown): string | undefined {
  if (typeof value === 'string' && /^data:image\/(?:jpe?g|png|webp|gif|avif);base64,[A-Za-z0-9+/]/i.test(value)) {
    return value
  }
}

export function cardSideImage(term: Term, side: PromptSide): string | undefined {
  return cardImageSource(side === 'term' ? term.image : term.definitionImage)
}

export function hasCardContent(term: Term): boolean {
  return Boolean(term.term.trim() || term.definition.trim() || term.image || term.definitionImage)
}

export function hasImageOnlySide(term: Term): boolean {
  return Boolean((term.image && !term.term.trim()) || (term.definitionImage && !term.definition.trim()))
}

export async function encodeCardImage(file: File): Promise<string> {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error('Choose a PNG, JPEG, or WebP picture.')
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose a picture under 20 MB.')

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This picture could not be opened. Try another file.')
  })

  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Your browser could not prepare this picture.')

    for (const maxSide of [1440, 1080, 800]) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const image = canvas.toDataURL('image/webp', 0.86)
      if (image.length <= 300_000 && cardImageSource(image)) return image
    }

    throw new Error('This picture is too detailed to save. Try a smaller picture.')
  } finally {
    bitmap.close()
  }
}
