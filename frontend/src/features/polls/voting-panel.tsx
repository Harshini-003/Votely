import { ResultReports } from '@/features/sharing/result-reports'
import { useLiveResults } from '@/hooks/use-live-results'
import { lazy, Suspense, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { Check, Copy } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { toast } from 'sonner'
import { Button, ErrorState, Modal, Skeleton } from '@/components/ui/primitives'
import { useAuth } from '@/hooks/use-auth'
import { problem } from '@/services/auth'
import { Choices } from './poll-view'
import {
  getResults,
  getVoteStatus,
  releaseResults,
  submitVote,
} from './voting-api'
import type { Receipt } from './voting-api'
import type { Detail } from './poll-api'

const messages = {
  NOT_OPEN: 'This poll has not opened yet.',
  CLOSED: 'This poll is closed.',
  INELIGIBLE: 'Your account is not eligible to vote in this poll.',
  VERIFICATION_REQUIRED: 'Verify your email address before voting.',
}

export function ReceiptCard({
  receipt,
  fresh = false,
}: {
  receipt: Receipt
  fresh?: boolean
}) {
  const reduced = useReducedMotion()
  return (
    <section className="voting-receipt panel" aria-label="Voting receipt">
      <motion.div
        initial={fresh && !reduced ? { scale: 0.75, opacity: 0 } : false}
        animate={{ scale: 1, opacity: 1 }}
        className="receipt-mark"
      >
        <Check aria-hidden />
      </motion.div>
      {fresh && !reduced && (
        <div className="publish-confetti" aria-hidden>
          {Array.from({ length: 8 }, (_, i) => (
            <motion.i
              key={i}
              initial={{ x: 0, y: 0, opacity: 1 }}
              animate={{ x: (i - 3.5) * 20, y: i % 2 ? -38 : 28, opacity: 0 }}
              transition={{ duration: 0.58 }}
            />
          ))}
        </div>
      )}
      <h2>{fresh ? 'Your voice has been heard!' : 'You’ve already voted'}</h2>
      <p>{receipt.question}</p>
      <p>
        Submitted{' '}
        <time dateTime={receipt.submittedAt}>
          {new Date(receipt.submittedAt).toLocaleString()}
        </time>
      </p>
      <p className="receipt-code">
        Receipt <code>{receipt.id}</code>
      </p>
      <div className="action-row">
        <Button
          className="quiet"
          onClick={() =>
            void navigator.clipboard
              .writeText(receipt.id)
              .then(() => toast.success('Receipt copied.'))
              .catch(() =>
                toast.error(
                  'Copy is unavailable. Select the receipt reference to copy it.',
                ),
              )
          }
        >
          <Copy size={16} /> Copy receipt
        </Button>
        <Link className="button quiet" to="/explore">
          Explore more polls
        </Link>
        <Link className="button quiet" to="/voting-history">
          Voting history
        </Link>
      </div>
    </section>
  )
}

const ResultCharts = lazy(() =>
  import('@/features/analytics/result-charts').then((module) => ({
    default: module.ResultCharts,
  })),
)

function Aggregate({
  id,
  userId,
  title,
  exclusive,
}: {
  id: string
  userId: string
  title: string
  exclusive: boolean
}) {
  const live = useLiveResults('poll', id, userId)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [range, setRange] = useState<{ from?: string; to?: string }>({})
  const query = useQuery({
    queryKey: ['poll-results', id, userId, range],
    queryFn: () => getResults(id, range),
    refetchInterval: live ? false : 30000,
    retry: false,
    staleTime: 0,
    placeholderData: (previous) => previous,
  })
  if (query.isPending) return <Skeleton className="chart-skeleton" />
  if (query.isError)
    return (
      <ErrorState
        message="Could not load results. The participation range may exceed 90 days."
        retry={() => {
          if (range.from || range.to) {
            setRange({})
            setStart('')
            setEnd('')
          } else void query.refetch()
        }}
      />
    )
  const most = Math.max(0, ...query.data.options.map((option) => option.votes))
  const mostSelected = query.data.options.filter(
    (option) => most > 0 && option.votes === most,
  )
  return (
    <section className="panel voting-results">
      <h2>Poll results</h2>
      <ResultReports
        title={title}
        headers={['Option', 'Selections']}
        rows={query.data.options.map((option) => [option.label, option.votes])}
      />
      <p role="status">
        {live ? 'Live updates connected' : 'Refreshing over REST'}
      </p>
      <p>{query.data.ballots} submitted ballots</p>
      {mostSelected.length > 0 && (
        <p>
          {mostSelected.map((option) => option.label).join(', ')}{' '}
          {mostSelected.length === 1 ? 'has' : 'share'} the highest selection
          count ({most}).
        </p>
      )}
      {query.data.eligible != null && query.data.eligible > 0 && (
        <p>
          {((100 * query.data.ballots) / query.data.eligible).toFixed(1)}%
          turnout among {query.data.eligible} eligible voters
        </p>
      )}
      {query.data.averageRating != null && (
        <p>{query.data.averageRating.toFixed(2)} out of 5 average rating</p>
      )}
      <ul>
        {query.data.options.map((option) => (
          <li key={option.optionId}>
            <span>{option.label}</span>
            <strong>{option.votes}</strong>
            <meter
              aria-label={option.label + ' share of ballots'}
              className="result-meter"
              min={0}
              max={Math.max(query.data.ballots, 1)}
              value={option.votes}
            />
          </li>
        ))}
      </ul>
      <form
        className="action-row"
        onSubmit={(event) => {
          event.preventDefault()
          setRange({ from: start || undefined, to: end || undefined })
        }}
      >
        <label className="field">
          Participation start
          <input
            className="input"
            type="date"
            value={start}
            onChange={(event) => setStart(event.target.value)}
          />
        </label>
        <label className="field">
          Participation end
          <input
            className="input"
            type="date"
            value={end}
            onChange={(event) => setEnd(event.target.value)}
            min={start || undefined}
          />
        </label>
        <Button type="submit" className="quiet">
          Apply dates
        </Button>
        <Button
          type="button"
          className="quiet"
          onClick={() => {
            setRange({})
            setStart('')
            setEnd('')
          }}
        >
          Reset dates
        </Button>
      </form>
      <Suspense fallback={<Skeleton className="chart-skeleton" />}>
        <ResultCharts
          choices={query.data.options}
          exclusive={exclusive}
          participation={query.data.participation ?? []}
        />
      </Suspense>
      {!!query.data.participation?.length && (
        <table className="result-trend">
          <caption>Participation by day (UTC)</caption>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Ballots</th>
            </tr>
          </thead>
          <tbody>
            {query.data.participation.map((entry) => (
              <tr key={entry.day}>
                <th scope="row">{entry.day}</th>
                <td>{entry.ballots}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

export function VotingPanel({ detail }: { detail: Detail }) {
  const { user } = useAuth()
  const id = detail.poll.id
  const cache = useQueryClient()
  const [search, setSearch] = useSearchParams()
  const [selected, setSelected] = useState<number[]>([])
  const [confirm, setConfirm] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [fresh, setFresh] = useState<Receipt | null>(null)
  const attempt = useRef<{ key: string; picks: string } | null>(null)
  const busy = useRef(false)
  const status = useQuery({
    queryKey: ['voting-status', id, user?.id],
    queryFn: () => getVoteStatus(id),
    enabled: !!user,
    retry: false,
    refetchInterval: 15000,
  })
  if (!user)
    return (
      <div className="panel">
        <p>Sign in to check your eligibility and vote.</p>
        <Link className="button" to="/login">
          Sign in
        </Link>
      </div>
    )
  if (status.isPending) return <Skeleton className="chart-skeleton" />
  if (status.isError)
    return (
      <ErrorState
        message="Could not check your voting status."
        retry={() => void status.refetch()}
      />
    )
  const info = status.data
  const receipt = fresh ?? info.receipt
  const ready = info.state === 'READY' && !receipt
  async function submit() {
    if (busy.current) return
    const optionIds = selected
      .map((index) => detail.options[index]?.id)
      .filter((option): option is string => !!option)
    if (
      optionIds.length !== selected.length ||
      optionIds.length < info.minSelections ||
      optionIds.length > info.maxSelections
    )
      return
    const picks = JSON.stringify([...optionIds].sort())
    if (attempt.current?.picks !== picks)
      attempt.current = { picks, key: crypto.randomUUID() }
    busy.current = true
    setPending(true)
    setError('')
    try {
      const committed = await submitVote(id, attempt.current.key, optionIds)
      setFresh(committed)
      setConfirm(false)
      void cache.invalidateQueries({ queryKey: ['voting-history'] })
      void status.refetch()
    } catch (failure) {
      setConfirm(false)
      setError(problem(failure).detail ?? 'Voting failed. Try again.')
      void status.refetch()
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  return (
    <div className="voting-panel">
      {receipt ? (
        <ReceiptCard receipt={receipt} fresh={!!fresh} />
      ) : ready ? (
        <>
          <p>
            {info.anonymous
              ? 'Anonymous ballot. Your receipt records participation.'
              : 'Attributed ballot.'}
          </p>
          <p>
            {info.maxSelections === 1
              ? 'Select one answer.'
              : `Select ${info.minSelections}–${info.maxSelections} answers. ${selected.length} selected.`}
          </p>
          <Choices
            id={id}
            type={detail.poll.type}
            options={detail.options}
            max={info.maxSelections}
            selected={selected}
            onSelect={setSelected}
            disabled={pending}
          />
          <Button
            disabled={
              pending ||
              selected.length < info.minSelections ||
              selected.length > info.maxSelections
            }
            onClick={() => setConfirm(true)}
          >
            Submit vote
          </Button>
        </>
      ) : (
        <p className="panel" role="status">
          {info.state === 'ALREADY_VOTED'
            ? 'You’ve already voted.'
            : messages[info.state as keyof typeof messages]}
        </p>
      )}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      {info.canViewResults && (
        <div className="action-row">
          <Button className="quiet" onClick={() => setSearch({ results: '1' })}>
            View results
          </Button>
        </div>
      )}
      {info.canViewResults && search.get('results') === '1' && (
        <Aggregate
          id={id}
          userId={user.id}
          title={detail.poll.question}
          exclusive={detail.maxSelections === 1}
        />
      )}
      {detail.owner &&
        detail.resultVisibility === 'MANUAL' &&
        ['CLOSED', 'ARCHIVED'].includes(detail.poll.status) &&
        !info.canViewResults && (
          <Button
            className="quiet"
            onClick={() =>
              void releaseResults(id)
                .then(() => status.refetch())
                .then(() => toast.success('Results published.'))
                .catch((e) => toast.error(problem(e).detail))
            }
          >
            Publish results
          </Button>
        )}
      <Modal
        open={confirm}
        title="Confirm your vote"
        onClose={() => {
          if (!pending) setConfirm(false)
        }}
      >
        <p>Your ballot is final once submitted.</p>
        <ul>
          {selected.map((index) => (
            <li key={index}>{detail.options[index]?.label}</li>
          ))}
        </ul>
        <div className="action-row wizard-actions">
          <Button
            className="quiet"
            disabled={pending}
            onClick={() => setConfirm(false)}
          >
            Back
          </Button>
          <Button disabled={pending || !ready} onClick={() => void submit()}>
            {pending ? 'Submitting…' : 'Confirm vote'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
