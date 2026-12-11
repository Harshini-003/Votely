import { ReportContent } from '@/features/sharing/report-content'
import { ResultReports } from '@/features/sharing/result-reports'
import { ShareVotingLink } from '@/features/sharing/share-link'
import { InvitationManager } from '@/features/sharing/invitations'
import { useLiveResults } from '@/hooks/use-live-results'
import { useState, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router'
import { motion, useReducedMotion } from 'motion/react'
import { toast } from 'sonner'
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Modal,
  Skeleton,
} from '@/components/ui/primitives'
import { useAuth } from '@/hooks/use-auth'
import { authorized, problem } from '@/services/auth'
import { Schedule } from '@/features/polls/poll-view'
import {
  ElectionImage,
  uploadElectionImage,
} from '@/features/polls/election-image'

type Position = {
  id: string
  name: string
  description: string
  eligibilityRules: string
  seats: number
  minimum: number
  maximum: number
}
type Election = {
  id: string
  title: string
  organization: string
  category: string
  description: string
  rules: string
  status: string
  owner: boolean
  eligible: boolean
  canNominate: boolean
  canVote: boolean
  canViewResults: boolean
  privateElection: boolean
  allowMultipleNominations: boolean
  nominationOpen: string
  nominationClose: string
  votingOpen: string
  votingClose: string
  revision: number
  positions: Position[]
  approvedCandidates: number
  hasCover: boolean
  rosterEditable: boolean
}
type Candidate = {
  id: string
  positionId: string
  name: string
  biography: string
  qualifications: string
  achievements: string
  manifesto: string
  goals: string
  campaignUrl: string | null
  hasPhoto: boolean
  status: string
}
type Review = { candidate: Candidate; rejectionReason: string | null }
type Voter = { id: string; name: string; email: string }
type Receipt = { id: string; electionId: string; title: string }
type Result = {
  ballots: number
  eligible: number
  turnout: number
  positions: {
    id: string
    name: string
    seats: number
    abstentions: number
    candidates: { id: string; name: string; votes: number; percent: number }[]
    winners: string[]
    boundaryTie: string[]
  }[]
}
const categories = [
  'STUDENT_COUNCIL',
  'COLLEGE_CLUB',
  'CORPORATE',
  'ASSOCIATION',
  'COMMUNITY',
  'CUSTOM',
]
const states = [
  'SCHEDULED',
  'NOMINATIONS_OPEN',
  'NOMINATIONS_CLOSED',
  'VOTING_OPEN',
  'VOTING_CLOSED',
  'RESULTS_PUBLISHED',
]
const label = (s: string) =>
  s
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^./, (c) => c.toUpperCase())
async function read<T>(url: string, user?: string): Promise<T> {
  if (user) return authorized<T>({ url })
  const response = await fetch('/api/v1' + url)
  if (!response.ok) throw new Error('Election request failed')
  return response.json() as Promise<T>
}
const post = <T,>(url: string, data?: object) =>
  authorized<T>({ url, method: 'POST', data })
const err = (failure: unknown) =>
  problem(failure).detail ?? 'Unable to complete the request.'

export function ElectionsPage({ mine = false }: { mine?: boolean }) {
  const { user } = useAuth()
  const [q, setQ] = useState(''),
    [category, setCategory] = useState(''),
    [status, setStatus] = useState(''),
    [page, setPage] = useState(0)
  const params = new URLSearchParams({ q, page: String(page) })
  if (category) params.set('category', category)
  if (status) params.set('status', status)
  const list = useQuery({
    queryKey: ['elections', mine, user?.id, q, category, status, page],
    queryFn: () =>
      read<{ items: Election[]; total: number; pages: number }>(
        (mine ? '/users/me/elections' : '/elections') + '?' + params,
        user?.id,
      ),
    retry: false,
  })
  return (
    <section className="wrap section-space">
      <header className="section-heading section-split">
        <div>
          <h1>{mine ? 'My elections' : 'Elections'}</h1>
          <p>
            {mine
              ? 'Manage nominations, eligibility, ballots and results.'
              : 'Explore organizational elections and open nominations.'}
          </p>
        </div>
        {user?.roles.includes('CREATOR') && (
          <Link className="button" to="/elections/new">
            Create election
          </Link>
        )}
      </header>
      <div className="poll-toolbar">
        <label className="field">
          Search
          <input
            className="input"
            type="search"
            maxLength={200}
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(0)
            }}
          />
        </label>
        {!mine && (
          <>
            <label className="field">
              Category
              <select
                className="input"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value)
                  setPage(0)
                }}
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {label(c)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Status
              <select
                className="input"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value)
                  setPage(0)
                }}
              >
                <option value="">All statuses</option>
                {states.map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>
      {list.isPending ? (
        <Skeleton className="chart-skeleton" />
      ) : list.isError ? (
        <ErrorState
          message="Could not load elections."
          retry={() => void list.refetch()}
        />
      ) : !list.data.items.length ? (
        <EmptyState
          title="No elections found"
          description="Try changing your filters."
        />
      ) : (
        <>
          <p>{list.data.total} elections</p>
          <div className="poll-grid">
            {list.data.items.map((e) => (
              <article key={e.id} className="panel poll-card">
                <div className="card-meta">
                  <Badge>{label(e.category)}</Badge>
                  <Badge>{label(e.status)}</Badge>
                </div>
                <h2>{e.title}</h2>
                <p>{e.organization}</p>
                <p>
                  {e.positions.length} positions · {e.approvedCandidates}{' '}
                  approved candidates
                </p>
                <Schedule date={e.votingClose} />
                <Link className="button quiet" to={'/elections/' + e.id}>
                  {mine ? 'Manage election' : 'View election'}
                </Link>
              </article>
            ))}
          </div>
          {list.data.pages > 1 && (
            <div className="action-row poll-pagination">
              <Button disabled={!page} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <span>
                Page {page + 1} of {list.data.pages}
              </span>
              <Button
                disabled={page + 1 >= list.data.pages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  )
}

function ProfileCard({
  candidate: c,
  position,
}: {
  candidate: Candidate
  position?: string
}) {
  const { id } = useParams()

  return (
    <article className="panel poll-card">
      <div className="profile-avatar" aria-hidden>
        {c.name.slice(0, 1).toUpperCase()}
      </div>
      {c.hasPhoto && id && (
        <ElectionImage
          url={'/elections/' + id + '/candidates/' + c.id + '/photo'}
          alt={c.name}
        />
      )}
      <h3>{c.name}</h3>
      {position && <Badge>{position}</Badge>}
      {[
        ['Biography', c.biography],
        ['Qualifications', c.qualifications],
        ['Achievements', c.achievements],
        ['Manifesto', c.manifesto],
        ['Goals', c.goals],
      ].map(
        ([title, value]) =>
          value && (
            <div key={title}>
              <strong>{title}</strong>
              <p className="election-copy">{value}</p>
            </div>
          ),
      )}
      {c.campaignUrl && (
        <a
          className="text-link"
          href={c.campaignUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Campaign website
        </a>
      )}
    </article>
  )
}

function Nominate({
  e,
  path,
  reload,
}: {
  e: Election
  path: string
  reload: () => void
}) {
  const initial = {
    positionId: e.positions[0]?.id ?? '',
    name: '',
    biography: '',
    qualifications: '',
    achievements: '',
    manifesto: '',
    goals: '',
    campaignUrl: '',
  }
  const [photo, setPhoto] = useState<File>()
  const [createdId, setCreatedId] = useState<string>()
  const [form, setForm] = useState(initial),
    [busy, setBusy] = useState(false)
  return (
    <form
      className="panel wizard-fields"
      onSubmit={async (event) => {
        event.preventDefault()
        setBusy(true)
        try {
          const saved = createdId
            ? { id: createdId }
            : await post<Candidate>(path + '/nominations', form)
          setCreatedId(saved.id)
          if (photo)
            await uploadElectionImage(
              path + '/nominations/' + saved.id + '/photo',
              photo,
            )
          setCreatedId(undefined)
          setPhoto(undefined)
          toast.success('Nomination submitted.')
          setForm(initial)
          reload()
        } catch (e) {
          toast.error(err(e))
        } finally {
          setBusy(false)
        }
      }}
    >
      <h2>Apply as candidate</h2>
      <label className="field">
        Profile photograph
        <input
          type="file"
          accept="image/png,image/jpeg"
          disabled={busy}
          onChange={(e) => setPhoto(e.target.files?.[0])}
        />
      </label>
      {createdId && (
        <p role="status">
          Application saved. Retry the photo upload by submitting again.
        </p>
      )}
      <label className="field">
        Position
        <select
          className="input"
          value={form.positionId}
          onChange={(event) =>
            setForm({ ...form, positionId: event.target.value })
          }
        >
          {e.positions.map((p) => (
            <option value={p.id} key={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {(
        [
          'name',
          'biography',
          'qualifications',
          'achievements',
          'manifesto',
          'goals',
          'campaignUrl',
        ] as const
      ).map((key) => (
        <label className="field" key={key}>
          {key === 'campaignUrl' ? 'Campaign URL' : label(key)}
          {key === 'name' || key === 'campaignUrl' ? (
            <input
              className="input"
              required={key === 'name'}
              type={key === 'campaignUrl' ? 'url' : 'text'}
              maxLength={key === 'name' ? 120 : 500}
              value={form[key]}
              onChange={(ev) => setForm({ ...form, [key]: ev.target.value })}
            />
          ) : (
            <textarea
              className="input"
              maxLength={3000}
              value={form[key]}
              onChange={(ev) => setForm({ ...form, [key]: ev.target.value })}
            />
          )}
        </label>
      ))}
      <Button type="submit" disabled={busy}>
        {busy ? 'Submitting…' : 'Submit application'}
      </Button>
    </form>
  )
}

function Ballot({
  e,
  path,
  reload,
}: {
  e: Election
  path: string
  reload: () => void
}) {
  const { user } = useAuth()
  const status = useQuery({
    queryKey: ['election-status', e.id, user?.id],
    queryFn: () =>
      read<{ canVote: boolean; receipt: Receipt | null }>(
        path + '/voting-status',
        user?.id,
      ),
    enabled: !!user,
    retry: false,
  })
  const ballot = useQuery({
    queryKey: ['election-ballot', e.id, user?.id],
    queryFn: () =>
      read<{ positions: Position[]; candidates: Candidate[] }>(
        path + '/ballot',
        user?.id,
      ),
    enabled: !!status.data?.canVote,
    retry: false,
  })
  const [selected, setSelected] = useState<Record<string, string[]>>({}),
    [step, setStep] = useState(0),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [receipt, setReceipt] = useState<Receipt | null>(null)
  const attempt = useRef<{ key: string; payload: string } | null>(null)
  const inFlight = useRef(false)
  const reduced = useReducedMotion()
  const committed = receipt ?? status.data?.receipt
  if (committed)
    return (
      <motion.section
        className="panel voting-receipt"
        initial={receipt && !reduced ? { opacity: 0, y: 8 } : false}
        animate={{ opacity: 1, y: 0 }}
      >
        <h2>
          {receipt
            ? 'Your ballot has been successfully submitted!'
            : 'Ballot submitted'}
        </h2>
        <p>{committed.title}</p>
        <code className="receipt-code">{committed.id}</code>
        <div className="action-row">
          <Button
            className="quiet"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(committed.id)
                toast.success('Receipt copied.')
              } catch {
                toast.error('Select the reference to copy it.')
              }
            }}
          >
            Copy receipt
          </Button>
          <Link className="button quiet" to="/election-history">
            Election history
          </Link>
          <Link className="button quiet" to="/dashboard/user">
            Return to dashboard
          </Link>
        </div>
      </motion.section>
    )
  if (!user)
    return (
      <Link className="button" to="/login">
        Sign in to participate
      </Link>
    )
  if (status.isError || ballot.isError)
    return (
      <ErrorState
        message="Could not load your ballot."
        retry={() => {
          void status.refetch()
          if (status.data?.canVote) void ballot.refetch()
        }}
      />
    )
  if (status.isPending || (status.data.canVote && ballot.isPending))
    return <Skeleton className="chart-skeleton" />
  if (!status.data.canVote || !ballot.data)
    return (
      <p>
        {e.eligible
          ? 'Voting is currently unavailable.'
          : 'Your account is not on the eligible voter list.'}
      </p>
    )
  const current = ballot.data.positions[step]
  const choices = current ? (selected[current.id] ?? []) : []
  async function submit() {
    if (inFlight.current || !ballot.data) return
    const positions = ballot.data.positions.map((p) => ({
      positionId: p.id,
      candidateIds: selected[p.id] ?? [],
    }))
    const payload = JSON.stringify(positions)
    if (attempt.current?.payload !== payload)
      attempt.current = { payload, key: crypto.randomUUID() }
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      const result = await authorized<Receipt>({
        url: path + '/ballots',
        method: 'POST',
        headers: { 'Idempotency-Key': attempt.current.key },
        data: { positions },
      })
      setReceipt(result)
      setConfirm(false)
      reload()
    } catch (e) {
      setError(err(e))
      setConfirm(false)
      void status.refetch()
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  return (
    <section className="panel wizard-fields">
      <h2>{current ? current.name : 'Review your ballot'}</h2>
      <p>
        {current
          ? 'Position ' + (step + 1) + ' of ' + ballot.data.positions.length
          : 'Check every position before submitting.'}
      </p>
      {current ? (
        <>
          <p>
            Select {current.minimum}–{current.maximum} candidates.{' '}
            {current.minimum === 0 ? 'Leave blank to abstain.' : ''}
          </p>
          <div className="poll-choices">
            {ballot.data.candidates
              .filter((c) => c.positionId === current.id)
              .map((c) => (
                <Button
                  className={choices.includes(c.id) ? '' : 'quiet'}
                  key={c.id}
                  aria-pressed={choices.includes(c.id)}
                  disabled={
                    !choices.includes(c.id) && choices.length >= current.maximum
                  }
                  onClick={() =>
                    setSelected({
                      ...selected,
                      [current.id]: choices.includes(c.id)
                        ? choices.filter((id) => id !== c.id)
                        : [...choices, c.id],
                    })
                  }
                >
                  {c.name}
                </Button>
              ))}
          </div>
        </>
      ) : (
        <dl>
          {ballot.data.positions.map((p) => (
            <div key={p.id}>
              <dt>
                <strong>{p.name}</strong>
              </dt>
              <dd>
                {(selected[p.id] ?? [])
                  .map(
                    (id) =>
                      ballot.data?.candidates.find((c) => c.id === id)?.name,
                  )
                  .join(', ') || 'Abstain'}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      <div className="action-row">
        {step > 0 && (
          <Button
            className="quiet"
            disabled={busy}
            onClick={() => setStep(step - 1)}
          >
            Back
          </Button>
        )}
        {current ? (
          <Button
            disabled={choices.length < current.minimum}
            onClick={() => setStep(step + 1)}
          >
            Continue
          </Button>
        ) : (
          <Button disabled={busy} onClick={() => setConfirm(true)}>
            Submit ballot
          </Button>
        )}
      </div>
      <Modal
        open={confirm}
        title="Confirm your ballot"
        onClose={() => {
          if (!busy) setConfirm(false)
        }}
      >
        <p>Your ballot is final once submitted.</p>
        <div className="action-row wizard-actions">
          <Button
            className="quiet"
            disabled={busy}
            onClick={() => setConfirm(false)}
          >
            Back
          </Button>
          <Button disabled={busy} onClick={() => void submit()}>
            {busy ? 'Submitting…' : 'Confirm ballot'}
          </Button>
        </div>
      </Modal>
    </section>
  )
}

function Organizer({
  e,
  path,
  reload,
}: {
  e: Election
  path: string
  reload: () => void
}) {
  const { user } = useAuth()
  const [tab, setTab] = useState('nominations'),
    [q, setQ] = useState(''),
    [status, setStatus] = useState(''),
    [page, setPage] = useState(0)
  const [emails, setEmails] = useState(''),
    [file, setFile] = useState<File>(),
    [feedback, setFeedback] = useState(''),
    [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const reviews = useQuery({
    queryKey: ['election-reviews', e.id, user?.id, q, status, page],
    queryFn: () =>
      read<Review[]>(
        path +
          '/nominations?' +
          new URLSearchParams({ q, status, page: String(page) }),
        user?.id,
      ),
    enabled: tab === 'nominations',
    retry: false,
  })
  const voters = useQuery({
    queryKey: ['election-voters', e.id, user?.id, page],
    queryFn: () =>
      read<Voter[]>(path + '/eligible-voters?page=' + page, user?.id),
    enabled: tab === 'voters',
    retry: false,
  })
  const editable = e.rosterEditable
  async function work(fn: () => Promise<unknown>) {
    setBusy(true)
    try {
      await fn()
      reload()
      toast.success('Election updated.')
    } catch (e) {
      toast.error(err(e))
    } finally {
      setBusy(false)
    }
  }
  async function upload(preview: boolean) {
    if (!file) return
    const data = new FormData()
    data.append('file', file)
    const result = await authorized<{
      valid: number
      invalidRows: number[]
      duplicateRows: number[]
    }>({
      url: path + '/eligible-voters/import',
      method: 'POST',
      params: { preview },
      data,
    })
    setFeedback(
      result.valid +
        ' valid · invalid rows: ' +
        (result.invalidRows.join(', ') || 'none') +
        ' · duplicate rows: ' +
        (result.duplicateRows.join(', ') || 'none'),
    )
  }
  return (
    <section className="panel wizard-fields">
      <h2>Organizer workspace</h2>
      {e.status === 'DRAFT' && (
        <label className="field">
          Cover image
          <input
            type="file"
            accept="image/png,image/jpeg"
            disabled={busy}
            onChange={(ev) => {
              const cover = ev.target.files?.[0]
              if (cover)
                void work(() => uploadElectionImage(path + '/cover', cover))
            }}
          />
        </label>
      )}
      <div className="action-row">
        {e.status === 'DRAFT' && (
          <>
            <Link className="button quiet" to={path + '/edit'}>
              Edit draft
            </Link>
            <Button
              disabled={busy}
              onClick={() => void work(() => post(path + '/publish'))}
            >
              Publish election
            </Button>
          </>
        )}
        {e.status === 'NOMINATIONS_CLOSED' && (
          <Button
            disabled={busy}
            onClick={() => void work(() => post(path + '/freeze'))}
          >
            Freeze ballot and roster
          </Button>
        )}
        {e.status === 'VOTING_OPEN' && (
          <Button
            disabled={busy}
            onClick={() => void work(() => post(path + '/close'))}
          >
            Close voting
          </Button>
        )}
        {e.status === 'VOTING_CLOSED' && (
          <Button
            disabled={busy}
            onClick={() => void work(() => post(path + '/publish-results'))}
          >
            Publish results
          </Button>
        )}
        {['RESULTS_PUBLISHED', 'CANCELLED'].includes(e.status) && (
          <Button
            disabled={busy}
            onClick={() => void work(() => post(path + '/archive'))}
          >
            Archive election
          </Button>
        )}
      </div>
      {!['RESULTS_PUBLISHED', 'ARCHIVED', 'CANCELLED'].includes(e.status) && (
        <label className="field">
          Cancellation reason
          <input
            className="input"
            maxLength={500}
            value={reason}
            onChange={(ev) => setReason(ev.target.value)}
          />
          <Button
            className="quiet"
            disabled={busy || !reason.trim()}
            onClick={() => {
              if (window.confirm('Cancel this election?'))
                void work(() => post(path + '/cancel', { reason }))
            }}
          >
            Cancel election
          </Button>
        </label>
      )}
      <div className="action-row">
        <Button
          className={tab === 'nominations' ? '' : 'quiet'}
          onClick={() => {
            setTab('nominations')
            setPage(0)
          }}
        >
          Nominations
        </Button>
        <Button
          className={tab === 'voters' ? '' : 'quiet'}
          onClick={() => {
            setTab('voters')
            setPage(0)
          }}
        >
          Voters
        </Button>
      </div>
      {tab === 'nominations' ? (
        <>
          <label className="field">
            Find candidates
            <input
              className="input"
              value={q}
              maxLength={120}
              onChange={(event) => {
                setQ(event.target.value)
                setPage(0)
              }}
            />
          </label>
          <label className="field">
            Application status
            <select
              className="input"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(0)
              }}
            >
              {['', 'PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN'].map((s) => (
                <option key={s} value={s}>
                  {s ? label(s) : 'All'}
                </option>
              ))}
            </select>
          </label>
          {reviews.isError ? (
            <ErrorState
              message="Could not load nominations."
              retry={() => void reviews.refetch()}
            />
          ) : reviews.isPending ? (
            <Skeleton />
          ) : !reviews.data.length ? (
            <p>No nominations on this page.</p>
          ) : (
            reviews.data.map(({ candidate: c, rejectionReason }) => (
              <div key={c.id} className="panel wizard-fields">
                <ProfileCard
                  candidate={c}
                  position={
                    e.positions.find((p) => p.id === c.positionId)?.name
                  }
                />
                <Badge>{label(c.status)}</Badge>
                {rejectionReason && <p>{rejectionReason}</p>}
                {c.status === 'PENDING' &&
                  ['NOMINATIONS_OPEN', 'NOMINATIONS_CLOSED'].includes(
                    e.status,
                  ) && (
                    <>
                      <label className="field">
                        Rejection reason
                        <input
                          className="input"
                          maxLength={500}
                          value={reason}
                          onChange={(ev) => setReason(ev.target.value)}
                        />
                      </label>
                      <div className="action-row">
                        <Button
                          disabled={busy}
                          onClick={() =>
                            void work(() =>
                              post(path + '/nominations/' + c.id + '/approve'),
                            )
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          className="quiet"
                          disabled={busy || !reason.trim()}
                          onClick={() =>
                            void work(() =>
                              post(path + '/nominations/' + c.id + '/reject', {
                                reason,
                              }),
                            )
                          }
                        >
                          Reject
                        </Button>
                      </div>
                    </>
                  )}
              </div>
            ))
          )}
        </>
      ) : (
        <>
          {editable && (
            <>
              <label className="field">
                Eligible voter emails
                <textarea
                  className="input"
                  value={emails}
                  onChange={(ev) => setEmails(ev.target.value)}
                />
              </label>
              <Button
                className="quiet"
                disabled={busy || !emails.trim()}
                onClick={() =>
                  void work(async () => {
                    const result = await post<{
                      invalidRows: number[]
                      valid: number
                    }>(path + '/eligible-voters', {
                      emails: emails
                        .split(/[\n,]/)
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                    setFeedback(
                      result.invalidRows.length
                        ? 'Invalid rows: ' + result.invalidRows.join(', ')
                        : result.valid + ' voters added.',
                    )
                  })
                }
              >
                Add verified accounts
              </Button>
              <label className="field">
                CSV file
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(ev) => setFile(ev.target.files?.[0])}
                />
              </label>
              <div className="action-row">
                <Button
                  className="quiet"
                  disabled={!file || busy}
                  onClick={() => void work(() => upload(true))}
                >
                  Preview CSV
                </Button>
                <Button
                  disabled={!file || busy}
                  onClick={() => void work(() => upload(false))}
                >
                  Import CSV
                </Button>
              </div>
              {feedback && <p role="status">{feedback}</p>}
            </>
          )}
          {voters.isError ? (
            <ErrorState
              message="Could not load voters."
              retry={() => void voters.refetch()}
            />
          ) : voters.isPending ? (
            <Skeleton />
          ) : (
            <ul className="wizard-fields">
              {voters.data.map((v) => (
                <li className="card-meta" key={v.id}>
                  <span>
                    {v.name} · {v.email}
                  </span>
                  {editable && (
                    <Button
                      className="quiet"
                      disabled={busy}
                      onClick={() =>
                        void work(() =>
                          authorized({
                            url: path + '/eligible-voters/' + v.id,
                            method: 'DELETE',
                          }),
                        )
                      }
                    >
                      Remove
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <div className="action-row">
        <Button
          className="quiet"
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </Button>
        <span>Page {page + 1}</span>
        <Button
          className="quiet"
          disabled={
            tab === 'voters'
              ? (voters.data?.length ?? 0) < 100
              : (reviews.data?.length ?? 0) < 50
          }
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </section>
  )
}

function ResultsPanel({
  e,
  path,
  reload,
}: {
  e: Election
  path: string
  reload: () => void
}) {
  const { user } = useAuth()
  const [selections, setSelections] = useState<Record<string, string[]>>({}),
    [reason, setReason] = useState('')
  const live = useLiveResults('election', e.id, user?.id)
  const query = useQuery({
    queryKey: ['election-results', e.id, user?.id],
    queryFn: () => read<Result>(path + '/results', user?.id),
    refetchInterval: live ? false : 30000,
    retry: false,
  })
  if (query.isPending) return <Skeleton className="chart-skeleton" />
  if (query.isError)
    return (
      <ErrorState
        message="Results are unavailable."
        retry={() => void query.refetch()}
      />
    )
  const result = query.data
  return (
    <section className="panel wizard-fields">
      <h2>Election results</h2>
      <ResultReports
        title={e.title}
        headers={['Position', 'Candidate', 'Votes', 'Winner']}
        rows={result.positions.flatMap((position) =>
          position.candidates.map((candidate) => [
            position.name,
            candidate.name,
            candidate.votes,
            position.winners.includes(candidate.id) ? 'Yes' : '',
          ]),
        )}
      />
      <p role="status">
        {live ? 'Live updates connected' : 'Refreshing over REST'}
      </p>
      <p>
        {result.ballots} ballots · {result.eligible} eligible ·{' '}
        {result.turnout.toFixed(1)}% turnout
      </p>
      {result.positions.map((p) => (
        <article className="panel" key={p.id}>
          <h3>{p.name}</h3>
          <p>{p.abstentions} abstentions</p>
          <ul>
            {p.candidates.map((c) => (
              <li className="card-meta" key={c.id}>
                <span>
                  {c.name} {p.winners.includes(c.id) && <Badge>Winner</Badge>}
                </span>
                <span>
                  {c.votes} · {c.percent.toFixed(1)}%
                </span>
              </li>
            ))}
          </ul>
          {p.boundaryTie.length > 0 && (
            <>
              <p>Winning-seat tie requires a documented organizer decision.</p>
              {e.owner &&
                p.boundaryTie.map((id) => (
                  <label className="terms-field" key={id}>
                    <input
                      type="checkbox"
                      checked={(selections[p.id] ?? []).includes(id)}
                      onChange={(event) => {
                        const list = selections[p.id] ?? []
                        setSelections({
                          ...selections,
                          [p.id]: event.target.checked
                            ? [...list, id]
                            : list.filter((value) => value !== id),
                        })
                      }}
                    />
                    {p.candidates.find((c) => c.id === id)?.name}
                  </label>
                ))}
              {e.owner && (
                <>
                  <label className="field">
                    Resolution reason
                    <input
                      className="input"
                      maxLength={500}
                      value={reason}
                      onChange={(ev) => setReason(ev.target.value)}
                    />
                  </label>
                  <Button
                    disabled={
                      !reason.trim() ||
                      (selections[p.id]?.length ?? 0) !==
                        p.seats - p.winners.length
                    }
                    onClick={() =>
                      void post(path + '/positions/' + p.id + '/resolve-tie', {
                        candidateIds: selections[p.id],
                        reason,
                      })
                        .then(() => {
                          reload()
                          toast.success('Tie decision recorded.')
                        })
                        .catch((e) => toast.error(err(e)))
                    }
                  >
                    Record tie decision
                  </Button>
                </>
              )}
            </>
          )}
        </article>
      ))}
    </section>
  )
}

export function ElectionDetails() {
  const { id = '' } = useParams()
  const { user, status } = useAuth()
  const cache = useQueryClient()
  const [search, setSearch] = useSearchParams()
  const path = '/elections/' + id
  const detail = useQuery({
    queryKey: ['election-detail', id, user?.id],
    queryFn: () => read<Election>(path, user?.id),
    enabled: status !== 'loading',
    retry: false,
  })
  const candidates = useQuery({
    queryKey: ['election-candidates', id, user?.id],
    queryFn: () => read<Candidate[]>(path + '/candidates', user?.id),
    enabled: !!detail.data,
    retry: false,
  })
  function reload() {
    for (const prefix of [
      'election-detail',
      'election-reviews',
      'election-candidates',
      'election-voters',
      'election-status',
      'election-ballot',
      'election-results',
      'elections',
      'election-history',
    ])
      void cache.invalidateQueries({ queryKey: [prefix] })
  }
  if (detail.isPending)
    return (
      <div className="wrap section-space">
        <Skeleton className="chart-skeleton" />
      </div>
    )
  if (detail.isError)
    return (
      <div className="wrap section-space">
        <ErrorState
          message="This election is unavailable."
          retry={() => void detail.refetch()}
        />
      </div>
    )
  const e = detail.data
  const eligibleToViewResults =
    e.canViewResults || (e.owner && e.status === 'VOTING_CLOSED')
  return (
    <section className="wrap section-space election-details">
      <header className="section-heading">
        <Badge>{label(e.status)}</Badge>
        <h1>{e.title}</h1>
        {e.hasCover && <ElectionImage url={path + '/cover'} alt="" />}
        <p>
          {e.organization} · {label(e.category)}
        </p>
        <p className="election-copy">{e.description}</p>
      </header>
      <section className="panel wizard-fields">
        <h2>Election rules and schedule</h2>
        <p className="election-copy">{e.rules}</p>
        <p>
          Nomination deadline {new Date(e.nominationClose).toLocaleString()}
        </p>
        <p>Voting opens {new Date(e.votingOpen).toLocaleString()}</p>
        <p>
          Voting closes <Schedule date={e.votingClose} />
        </p>
        <p>Secret ballot · Plurality · Audited organizer tie resolution</p>
      </section>
      <section className="wizard-fields">
        <h2>Candidates by position</h2>
        {candidates.isError ? (
          <ErrorState
            message="Could not load candidates."
            retry={() => void candidates.refetch()}
          />
        ) : candidates.isPending ? (
          <Skeleton />
        ) : (
          e.positions.map((p) => (
            <div key={p.id} className="wizard-fields">
              <h3>
                {p.name} · {p.seats} {p.seats === 1 ? 'seat' : 'seats'}
              </h3>
              <p>
                {p.description} {p.eligibilityRules}
              </p>
              <div className="poll-grid">
                {candidates.data
                  .filter((c) => c.positionId === p.id)
                  .map((c) => (
                    <div key={c.id} className="wizard-fields">
                      <ProfileCard candidate={c} />
                      <Link
                        className="text-link"
                        to={path + '/candidates/' + c.id}
                      >
                        View candidate profile
                      </Link>
                    </div>
                  ))}
              </div>
              {!candidates.data.some((c) => c.positionId === p.id) && (
                <p>No approved candidates yet.</p>
              )}
            </div>
          ))
        )}
      </section>
      {e.canNominate && <Nominate e={e} path={path} reload={reload} />}
      <Ballot key={id + ':' + user?.id} e={e} path={path} reload={reload} />
      {eligibleToViewResults && (
        <Button className="quiet" onClick={() => setSearch({ results: '1' })}>
          {e.canViewResults ? 'View results' : 'Review results'}
        </Button>
      )}
      {eligibleToViewResults && search.get('results') === '1' && (
        <ResultsPanel e={e} path={path} reload={reload} />
      )}
      {e.status !== 'DRAFT' && (
        <ShareVotingLink
          path={'/elections/' + e.id}
          privateVote={e.privateElection}
        />
      )}
      {e.owner && e.privateElection && (
        <InvitationManager id={e.id} type="election" />
      )}
      {user && e.status !== 'DRAFT' && (
        <ReportContent id={e.id} type="election" />
      )}
      {e.owner && <Organizer e={e} path={path} reload={reload} />}
    </section>
  )
}

export function ElectionHistory() {
  const { user } = useAuth()
  const [page, setPage] = useState(0)
  const query = useQuery({
    queryKey: ['election-history', user?.id, page],
    queryFn: () =>
      read<Receipt[]>('/users/me/election-history?page=' + page, user?.id),
    retry: false,
  })
  return (
    <section className="wrap section-space">
      <header className="section-heading">
        <h1>Election history</h1>
        <p>Participation receipts for your account.</p>
      </header>
      {query.isPending ? (
        <Skeleton />
      ) : query.isError ? (
        <ErrorState
          message="Could not load receipts."
          retry={() => void query.refetch()}
        />
      ) : !query.data.length ? (
        <EmptyState
          title="No election receipts"
          description="Your submitted ballots will appear here."
        />
      ) : (
        <div className="poll-grid">
          {query.data.map((r) => (
            <article className="panel poll-card" key={r.id}>
              <h2>{r.title}</h2>
              <code className="receipt-code">{r.id}</code>
              <Link className="button quiet" to={'/elections/' + r.electionId}>
                View election
              </Link>
            </article>
          ))}
        </div>
      )}
      {(page > 0 || (query.data?.length ?? 0) === 25) && (
        <div className="action-row poll-pagination">
          <Button disabled={!page} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span>Page {page + 1}</span>
          <Button
            disabled={(query.data?.length ?? 0) < 25}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </section>
  )
}

export function ElectionCandidateProfile() {
  const { id = '', candidateId = '' } = useParams()
  const { user, status } = useAuth()
  const path = '/elections/' + id
  const candidate = useQuery({
    queryKey: ['election-candidate', id, candidateId, user?.id],
    queryFn: () =>
      read<Candidate>(path + '/candidates/' + candidateId, user?.id),
    enabled: status !== 'loading',
    retry: false,
  })
  const election = useQuery({
    queryKey: ['election-detail', id, user?.id],
    queryFn: () => read<Election>(path, user?.id),
    enabled: status !== 'loading',
    retry: false,
  })
  return (
    <section className="wrap section-space election-details">
      <Link className="text-link" to={path}>
        Back to election
      </Link>
      <h1>Candidate profile</h1>
      {candidate.isPending ? (
        <Skeleton />
      ) : candidate.isError ? (
        <ErrorState
          message="This candidate profile is unavailable."
          retry={() => void candidate.refetch()}
        />
      ) : (
        <ProfileCard
          candidate={candidate.data}
          position={
            election.data?.positions.find(
              (p) => p.id === candidate.data.positionId,
            )?.name
          }
        />
      )}
    </section>
  )
}
