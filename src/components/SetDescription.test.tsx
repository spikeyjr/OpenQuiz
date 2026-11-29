import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SetDescription } from './SetDescription'

describe('SetDescription', () => {
  it('formats headings, lists and emphasis and preserves authored line breaks', () => {
    render(<SetDescription text={'# Chapter 1\n\nFirst line\nSecond line\n\n- **Key term**\n- *Example*'} />)

    expect(screen.getByRole('heading', { name: 'Chapter 1', level: 2 })).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText('Key term').tagName).toBe('STRONG')
    expect(screen.getByText('Example').tagName).toBe('EM')
    expect(screen.getByText('First line Second line').textContent).toBe('First line\nSecond line')
  })

  it('treats pasted HTML as text and keeps compact previews free of nested links', () => {
    const text = '[Course notes](https://example.com)\n\n<b>Literal markup</b>\n\n[Unsafe link](javascript:alert(1))'
    const { rerender } = render(<SetDescription text={text} />)

    expect(screen.getByText('<b>Literal markup</b>')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Course notes' })).toHaveAttribute('href', 'https://example.com')
    expect(screen.queryByRole('link', { name: 'Unsafe link' })).not.toBeInTheDocument()

    rerender(<SetDescription text={text} compact />)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.getByText('Course notes')).toBeInTheDocument()
  })
})
