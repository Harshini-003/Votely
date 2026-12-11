import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { BallotDemo } from './ballot-demo'
import { heroPoll } from './sample-polls'

it('counts one demo vote and restores the baseline when reset', () => {
  render(<BallotDemo poll={heroPoll} />)
  expect(screen.getByRole('button', { name: 'Cast demo vote' })).toBeDisabled()
  fireEvent.click(screen.getByRole('radio', { name: 'A day in nature' }))
  fireEvent.click(screen.getByRole('button', { name: 'Cast demo vote' }))
  expect(screen.getByRole('status')).toHaveTextContent('Demo vote counted')
  expect(screen.getByText('105 sample votes')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Try another vote' }))
  expect(screen.getByText('104 sample votes')).toBeInTheDocument()
  expect(
    screen.getByRole('radio', { name: 'A day in nature' }),
  ).not.toBeChecked()
})
