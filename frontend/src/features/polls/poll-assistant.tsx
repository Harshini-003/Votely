import { useState } from 'react'
import { Button } from '@/components/ui/primitives'
import type { PollType } from '@/features/polls/poll-api'
import { authorized, problem } from '@/services/auth'

type Suggestion = {
  question: string
  type: PollType
  options: string[]
  note: string
  source: 'PROVIDER' | 'TEMPLATE'
}

export function PollAssistant({
  apply,
}: {
  apply: (suggestion: Suggestion) => void
}) {
  const [open, setOpen] = useState(false)
  const [topic, setTopic] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null)
  async function generate() {
    setBusy(true)
    setError('')
    try {
      setSuggestion(
        await authorized<Suggestion>({
          url: '/assistant/poll-draft',
          method: 'POST',
          data: { topic },
        }),
      )
    } catch (failure) {
      setError(
        problem(failure).detail ?? 'Could not generate a draft suggestion.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="wizard-fields">
      <Button
        type="button"
        className="quiet"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Get help drafting
      </Button>
      {open && (
        <>
          <label className="field">
            General topic
            <input
              className="input"
              maxLength={180}
              value={topic}
              onChange={(event) => {
                setTopic(event.target.value)
                setSuggestion(null)
              }}
            />
          </label>
          <p>
            Use a general topic without private information. A configured
            provider may receive this text.
          </p>
          <Button
            type="button"
            disabled={busy || !topic.trim()}
            onClick={() => void generate()}
          >
            Suggest a draft
          </Button>
          {error && <p role="alert">{error}</p>}
          {suggestion && (
            <div className="panel wizard-fields">
              <p>
                {suggestion.source === 'PROVIDER'
                  ? 'AI suggestion'
                  : 'Template suggestion'}
              </p>
              <h3>{suggestion.question}</h3>
              <ul>
                {suggestion.options.map((option) => (
                  <li key={option}>{option}</li>
                ))}
              </ul>
              <p>{suggestion.note}</p>
              <Button
                type="button"
                onClick={() => {
                  apply(suggestion)
                  setOpen(false)
                  setSuggestion(null)
                }}
              >
                Use this question and options
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
