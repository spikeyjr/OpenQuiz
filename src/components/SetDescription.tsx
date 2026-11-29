import clsx from 'clsx'
import Markdown, { type Components } from 'react-markdown'
import './set-description.css'

const components: Components = {
  a: ({ href, title, children }) => href ? <a href={href} title={title}>{children}</a> : <>{children}</>,
  h1: ({ children }) => <h2>{children}</h2>,
  img: ({ alt }) => <>{alt}</>,
}

const previewComponents: Components = {
  ...components,
  a: ({ children }) => <span>{children}</span>,
}

export function SetDescription({
  text,
  compact = false,
  className,
}: {
  text?: string
  compact?: boolean
  className?: string
}) {
  if (!text?.trim()) return null

  return (
    <div
      dir="auto"
      className={clsx('set-description', compact && 'set-description-compact line-clamp-2', className)}
    >
      <Markdown components={compact ? previewComponents : components}>{text}</Markdown>
    </div>
  )
}
