import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Button, Input } from './primitives'

it('associates labels with fields and uses non-submit buttons by default', () => {
  render(
    <form>
      <Input label="Poll title" />
      <Button>Preview</Button>
    </form>,
  )
  expect(
    screen.getByRole('textbox', { name: 'Poll title' }),
  ).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Preview' })).toHaveAttribute(
    'type',
    'button',
  )
})
