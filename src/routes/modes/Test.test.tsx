import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Test from './Test'
import { DEFINITION_OF, SAMPLE_PAIRS, clearDb, makeTerms, renderAtSetRoute, seedSet } from '../../test/helpers'
import { loadModeStats, loadProgress, recordAnswer } from '../../store/progress'

const PICTURE = 'data:image/png;base64,AA=='

beforeEach(async () => {
  await clearDb()
  await seedSet()
})

const render = () => renderAtSetRoute(<Test />, 'test')

/** Turn off every question type except the named one. */
async function onlyType(user: ReturnType<typeof userEvent.setup>, keep: string) {
  for (const label of ['Written', 'Multiple choice', 'True / false', 'Matching']) {
    const toggle = screen.getByRole('switch', { name: label })
    const on = toggle.getAttribute('aria-checked') === 'true'
    if (on !== (label === keep)) await user.click(toggle)
  }
}

async function setCount(user: ReturnType<typeof userEvent.setup>, count: number) {
  const field = screen.getByLabelText(/question count/i)
  await user.clear(field)
  await user.type(field, String(count))
}

describe('Test', () => {
  it('opens on a configuration screen, not a test', async () => {
    render()
    expect(await screen.findByText(/set up your test/i)).toBeInTheDocument()
    expect(screen.getByText(/6 available in this set/i)).toBeInTheDocument()
  })

  it('refuses to start with no question types selected', async () => {
    const user = userEvent.setup()
    render()
    await screen.findByText(/set up your test/i)

    for (const label of ['Written', 'Multiple choice', 'True / false']) {
      await user.click(screen.getByRole('switch', { name: label }))
    }
    expect(screen.getByText(/pick at least one question type/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /start test/i })).toBeDisabled()
  })

  it('generates the requested number of questions', async () => {
    const user = userEvent.setup()
    render()
    await screen.findByText(/set up your test/i)
    await onlyType(user, 'Written')
    await setCount(user, 3)
    await user.click(screen.getByRole('button', { name: /start test/i }))

    expect(await screen.findByText('Question 1')).toBeInTheDocument()
    expect(screen.getByText('Question 3')).toBeInTheDocument()
    expect(screen.queryByText('Question 4')).not.toBeInTheDocument()
    expect(screen.getByText(/0 of 3 answered/i)).toBeInTheDocument()
  })

  it('grades a fully correct written test at 100% and records the score', async () => {
    const user = userEvent.setup()
    render()
    await screen.findByText(/set up your test/i)
    await onlyType(user, 'Written')
    await setCount(user, 3)
    await user.click(screen.getByRole('button', { name: /start test/i }))

    const cards = await screen.findAllByRole('group')
    for (const [i, card] of cards.entries()) {
      const prompt = within(card).getByText(/^[a-z]+$/i).textContent ?? ''
      await user.type(
        within(card).getByLabelText(`Answer for question ${i + 1}`),
        DEFINITION_OF.get(prompt)!,
      )
    }

    await user.click(screen.getByRole('button', { name: /submit test/i }))
    expect(await screen.findByText('100%')).toBeInTheDocument()
    expect(await loadModeStats('set-1')).toBeTruthy()
    expect((await loadModeStats('set-1')).get('test')?.bestScore).toBe(100)
  })

  it('marks wrong answers and shows the expected answer in the review', async () => {
    const user = userEvent.setup()
    render()
    await screen.findByText(/set up your test/i)
    await onlyType(user, 'Written')
    await setCount(user, 2)
    await user.click(screen.getByRole('button', { name: /start test/i }))

    await user.type(await screen.findByLabelText('Answer for question 1'), 'definitely wrong')
    await user.type(screen.getByLabelText('Answer for question 2'), 'also wrong')
    await user.click(screen.getByRole('button', { name: /submit test/i }))

    expect(await screen.findByText('0%')).toBeInTheDocument()
    expect(screen.getAllByText(/^correct:$/i).length).toBeGreaterThan(0)
  })

  it('counts an unanswered question as wrong rather than skipping it', async () => {
    const user = userEvent.setup()
    render()
    await screen.findByText(/set up your test/i)
    await onlyType(user, 'Written')
    await setCount(user, 2)
    await user.click(screen.getByRole('button', { name: /start test/i }))
    await screen.findByText('Question 1')

    await user.click(screen.getByRole('button', { name: /submit test/i }))
    expect(await screen.findByText('0%')).toBeInTheDocument()
    expect(screen.getAllByText('no answer').length).toBe(2)
    expect([...await loadProgress('set-1')].map(([, row]) => row.test)).toEqual([
      { correct: 0, incorrect: 1, streak: 0 },
      { correct: 0, incorrect: 1, streak: 0 },
    ])
  })

  it('offers a fresh test from the results screen', async () => {
    const user = userEvent.setup()
    render()
    await screen.findByText(/set up your test/i)
    await onlyType(user, 'Written')
    await setCount(user, 1)
    await user.click(screen.getByRole('button', { name: /start test/i }))
    await screen.findByText('Question 1')
    await user.click(screen.getByRole('button', { name: /submit test/i }))

    await user.click(await screen.findByRole('button', { name: /take a new test/i }))
    expect(await screen.findByText(/set up your test/i)).toBeInTheDocument()
  })

  it('narrows focused retakes after three right and brings a card back after a later miss', async () => {
    await seedSet({ terms: makeTerms(SAMPLE_PAIRS.slice(0, 2)) })
    await recordAnswer('set-1', 't1', true)
    const user = userEvent.setup()
    const first = render()
    await screen.findByText(/set up your test/i)
    await onlyType(user, 'Written')
    await user.click(screen.getByRole('switch', { name: 'Focus practice' }))

    for (let attempt = 1; attempt <= 3; attempt++) {
      await user.click(screen.getByRole('button', { name: 'Start test' }))
      const easy = (await screen.findByText('mitochondria')).closest('fieldset')!
      fireEvent.change(within(easy).getByRole('textbox'), { target: { value: DEFINITION_OF.get('mitochondria') } })
      await user.click(screen.getByRole('button', { name: 'Submit test' }))
      expect(await screen.findByText('50%')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Take a new test' }))
      expect(screen.getByRole('status')).toHaveTextContent(
        attempt < 3 ? '2 to practice · 0 mastered' : '1 to practice · 1 mastered',
      )
    }

    first.unmount()
    render()
    await screen.findByText(/set up your test/i)
    await onlyType(user, 'Written')
    await user.click(screen.getByRole('switch', { name: 'Focus practice' }))
    await user.click(screen.getByRole('button', { name: 'Start test' }))
    expect(await screen.findByText('ribosome')).toBeInTheDocument()
    expect(screen.queryByText('mitochondria')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Change options' }))
    await user.click(screen.getByRole('switch', { name: 'Focus practice' }))
    await user.click(screen.getByRole('button', { name: 'Start test' }))
    await user.click(screen.getByRole('button', { name: 'Submit test' }))
    expect(await screen.findByText(/3 right · 1 wrong · 0\/3 in a row/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Take a new test' }))
    await user.click(screen.getByRole('switch', { name: 'Focus practice' }))
    expect(screen.getByRole('status')).toHaveTextContent('2 to practice · 0 mastered')
  })

  it('finishes the current focus round across retakes and reopening before any cards repeat', async () => {
    await seedSet({ terms: makeTerms(SAMPLE_PAIRS.slice(0, 5)) })
    const user = userEvent.setup()
    const openFocus = async () => {
      const view = renderAtSetRoute(<Test initialFocusPractice />, 'focus')
      expect(await screen.findByRole('switch', { name: 'Focus practice' })).toBeChecked()
      await onlyType(user, 'Written')
      await setCount(user, 2)
      return view
    }
    const startBatch = async () => {
      await user.click(screen.getByRole('button', { name: 'Start test' }))
      await screen.findByText('Question 1')
      return SAMPLE_PAIRS.filter(([prompt]) => screen.queryByText(prompt)).map(([prompt]) => prompt)
    }

    const first = await openFocus()
    const firstBatch = await startBatch()
    expect(firstBatch).toHaveLength(2)
    first.unmount()

    await openFocus()
    const secondBatch = await startBatch()
    expect(secondBatch).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Submit test' }))
    await user.click(await screen.findByRole('button', { name: 'Take a new test' }))
    expect(screen.getByText('1 available in this round')).toBeInTheDocument()
    const lastBatch = await startBatch()
    expect(lastBatch).toHaveLength(1)
    expect(new Set([...firstBatch, ...secondBatch, ...lastBatch]).size).toBe(5)

    await user.click(screen.getByRole('button', { name: 'Change options' }))
    expect(await startBatch()).toHaveLength(2)
  })

  it('shows image-only prompts and offers picture choices when the answer cannot be typed', async () => {
    const [picturePrompt, pictureAnswer] = makeTerms(SAMPLE_PAIRS.slice(0, 2))
    await seedSet({ terms: [
      { ...picturePrompt, term: '', image: PICTURE },
      { ...pictureAnswer, definition: '', definitionImage: PICTURE },
    ] })
    const user = userEvent.setup()
    render()
    await screen.findByText(/set up your test/i)
    await onlyType(user, 'Written')
    await user.click(screen.getByRole('button', { name: 'Start test' }))

    const written = screen.getByRole('img', { name: 'Term picture' }).closest('fieldset')!
    expect(within(written).getByRole('textbox')).toBeInTheDocument()
    const choice = screen.getByRole('img', { name: /option.*picture/i }).closest('button')!
    await user.click(choice)
    await user.click(screen.getByRole('button', { name: 'Submit test' }))
    expect(await screen.findByText('50%')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Your answer picture' })).toHaveAttribute('src', PICTURE)
  })

  it('shows picture choices for a matching group and records each pair independently', async () => {
    const [picturePrompt, pictureAnswer] = makeTerms(SAMPLE_PAIRS.slice(0, 2))
    await seedSet({ terms: [
      { ...picturePrompt, term: '', image: PICTURE },
      { ...pictureAnswer, definition: '', definitionImage: PICTURE },
    ] })
    const user = userEvent.setup()
    render()
    await screen.findByText(/set up your test/i)
    await onlyType(user, 'Matching')
    await user.click(screen.getByRole('button', { name: 'Start test' }))

    expect(screen.getByRole('img', { name: /prompt.*picture/i })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /answer [a-b] picture/i })).toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: /answer for picture/i }), picturePrompt.id)
    await user.click(screen.getByRole('button', { name: 'Submit test' }))
    expect(await screen.findByText('50%')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Correct answer picture' })).toHaveAttribute('src', PICTURE)
    const rows = await loadProgress('set-1')
    expect(rows.get(picturePrompt.id)?.test).toEqual({ correct: 1, incorrect: 0, streak: 1 })
    expect(rows.get(pictureAnswer.id)?.test).toEqual({ correct: 0, incorrect: 1, streak: 0 })
  })
})
