import { useEffect, useId, useState } from 'react'
import {
  ChartNoAxesColumnIncreasing,
  Check,
  CircleCheck,
  Vote,
} from 'lucide-react'
import { animate, motion, useReducedMotion } from 'motion/react'
import { Button } from '@/components/ui/primitives'
import { sampleTotal } from './sample-polls'
import type { SamplePoll } from './sample-polls'

export function Count({
  value,
  suffix = '',
}: {
  value: number
  suffix?: string
}) {
  const [count, setCount] = useState(value)
  const reduced = useReducedMotion()
  useEffect(() => {
    if (reduced) return
    const animation = animate(0, value, {
      duration: 0.55,
      onUpdate: (next) => setCount(Math.round(next)),
    })
    return () => animation.stop()
  }, [value, reduced])
  return (
    <span>
      {(reduced ? value : count).toLocaleString('en')}
      {suffix}
    </span>
  )
}

export function BallotDemo({
  poll,
  showQuestion = true,
}: {
  poll: SamplePoll
  showQuestion?: boolean
}) {
  const [choice, setChoice] = useState<number | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const reduced = useReducedMotion()
  const group = useId()
  const total = sampleTotal(poll) + Number(submitted)
  return (
    <div className="ballot-demo">
      <div className="demo-heading">
        <span>
          <Vote size={18} /> Interactive demo
        </span>
        <span>Sample data</span>
      </div>
      {showQuestion && <h2>{poll.question}</h2>}
      {!submitted ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (choice !== null) setSubmitted(true)
          }}
        >
          <fieldset>
            <legend>
              {showQuestion ? 'Select one option' : poll.question}
            </legend>
            {poll.options.map((option, index) => (
              <label className="vote-option" key={option}>
                <input
                  type="radio"
                  name={group}
                  checked={choice === index}
                  onChange={() => setChoice(index)}
                />
                <span>{option}</span>
                {choice === index && <Check size={16} aria-hidden />}
              </label>
            ))}
          </fieldset>
          <Button
            type="submit"
            className="vote-submit"
            disabled={choice === null}
          >
            Cast demo vote
          </Button>
        </form>
      ) : (
        <div className="demo-results">
          <p role="status" className="vote-success">
            <CircleCheck size={19} /> Demo vote counted
          </p>
          {!reduced && (
            <div className="confetti" aria-hidden>
              {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
                <motion.i
                  key={index}
                  style={{
                    background:
                      index % 2 ? 'var(--lavender)' : 'var(--success)',
                  }}
                  initial={{ x: 0, y: 0, opacity: 1 }}
                  animate={{
                    x: Math.cos((index * Math.PI) / 4) * 76,
                    y: Math.sin((index * Math.PI) / 4) * 54,
                    opacity: 0,
                    rotate: 140,
                  }}
                  transition={{ duration: 0.65 }}
                />
              ))}
            </div>
          )}
          {poll.options.map((option, index) => {
            const percent = Math.round(
              (100 * ((poll.votes[index] ?? 0) + Number(choice === index))) /
                total,
            )
            return (
              <div className="vote-result" key={option}>
                <div>
                  <span>{option}</span>
                  <span aria-hidden>
                    <Count value={percent} suffix="%" />
                  </span>
                  <span className="sr-only">{percent}%</span>
                </div>
                <div className="result-track" aria-hidden>
                  <motion.div
                    initial={reduced ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    style={{ width: percent + '%' }}
                    transition={{ duration: reduced ? 0 : 0.5 }}
                  />
                </div>
              </div>
            )
          })}
          <Button
            className="quiet"
            onClick={() => {
              setChoice(null)
              setSubmitted(false)
            }}
          >
            Try another vote
          </Button>
        </div>
      )}
      <div className="demo-footer">
        <ChartNoAxesColumnIncreasing size={16} /> {total} sample votes
      </div>
    </div>
  )
}
