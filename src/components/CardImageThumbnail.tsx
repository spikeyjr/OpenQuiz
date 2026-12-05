import { cardImageSource } from '../lib/cardImages'

export function CardImageThumbnail({ image, alt }: { image?: string; alt: string }) {
  const src = cardImageSource(image)
  if (!src) return null
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className="my-1 max-h-28 max-w-full rounded-lg object-contain"
    />
  )
}
