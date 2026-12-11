import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useBeforeUnload, useBlocker, useParams, Link } from 'react-router'
import { motion, useReducedMotion } from 'motion/react'
import { toast } from 'sonner'
import { Button, ErrorState, Modal, Skeleton } from '@/components/ui/primitives'
import { authorized, problem } from '@/services/auth'
import { useAuth } from '@/hooks/use-auth'

type Position = {
  name: string
  description: string
  eligibilityRules: string
  seats: number
  minimum: number
  maximum: number
}
type Draft = {
  title: string
  organization: string
  category: string
  description: string
  rules: string
  privateElection: boolean
  allowMultipleNominations: boolean
  nominationOpen: string
  nominationClose: string
  votingOpen: string
  votingClose: string
}
type Existing = Draft & {
  id: string
  status: string
  revision: number
  positions: Position[]
}
const steps = [
  'Information',
  'Organization',
  'Positions',
  'Nominations',
  'Eligibility',
  'Schedule',
  'Review',
]
const initial: Draft = {
  title: '',
  organization: '',
  category: 'STUDENT_COUNCIL',
  description: '',
  rules: '',
  privateElection: false,
  allowMultipleNominations: false,
  nominationOpen: '',
  nominationClose: '',
  votingOpen: '',
  votingClose: '',
}
const newPosition: Position = {
  name: '',
  description: '',
  eligibilityRules: '',
  seats: 1,
  minimum: 1,
  maximum: 1,
}
const categories = {
  STUDENT_COUNCIL: 'Student council',
  COLLEGE_CLUB: 'College club',
  CORPORATE: 'Corporate committee',
  ASSOCIATION: 'Association',
  COMMUNITY: 'Community',
  CUSTOM: 'Custom',
}
const dates = {
  nominationOpen: 'Nominations open',
  nominationClose: 'Nominations close',
  votingOpen: 'Voting opens',
  votingClose: 'Voting closes',
} as const
function local(value: string) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
}
function ready(d: Draft) {
  return (
    !!d.title.trim() &&
    !!d.organization.trim() &&
    Object.keys(dates).every((k) => !!d[k as keyof typeof dates])
  )
}
function validPositions(positions: Position[]) {
  return (
    positions.length > 0 &&
    positions.every(
      (p) =>
        p.name.trim() &&
        p.seats >= 1 &&
        p.minimum >= 0 &&
        p.minimum <= p.maximum &&
        p.maximum <= p.seats &&
        p.maximum >= 1,
    ) &&
    new Set(positions.map((p) => p.name.trim().toLowerCase())).size ===
      positions.length
  )
}
function Editor({ existing }: { existing?: Existing }) {
  const [draft, setDraft] = useState<Draft>(() =>
    existing
      ? (Object.fromEntries(
          Object.keys(initial).map((k) => [k, existing[k as keyof Draft]]),
        ) as Draft)
      : initial,
  )
  const [positions, setPositions] = useState<Position[]>(
    existing
      ? existing.positions.map(
          ({
            name,
            description,
            eligibilityRules,
            seats,
            minimum,
            maximum,
          }) => ({
            name,
            description,
            eligibilityRules,
            seats,
            minimum,
            maximum,
          }),
        )
      : [{ ...newPosition }],
  )
  const [id, setId] = useState(existing?.id)
  const [saved, setSaved] = useState(() => JSON.stringify({ draft, positions }))
  const [step, setStep] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [confirm, setConfirm] = useState(false),
    [published, setPublished] = useState(false)
  const version = useRef(existing?.revision),
    dragged = useRef<number | null>(null),
    inFlight = useRef(false),
    failed = useRef('')
  const reduced = useReducedMotion()
  const cache = useQueryClient()
  const raw = JSON.stringify({ draft, positions })
  const dirty = raw !== saved
  const blocker = useBlocker(dirty && !published)
  useBeforeUnload((e) => {
    if (dirty && !published) {
      e.preventDefault()
      e.returnValue = ''
    }
  })
  useEffect(() => {
    if (blocker.state === 'blocked') {
      if (window.confirm('Leave with unsaved changes?')) blocker.proceed()
      else blocker.reset()
    }
  }, [blocker])
  async function save(
    payload: { draft: Draft; positions: Position[] },
    target?: string,
  ) {
    const d = payload.draft
    const result = await authorized<Existing>({
      url: target ? '/elections/' + target : '/elections',
      method: target ? 'PATCH' : 'POST',
      data: { ...d, revision: version.current },
    })
    setId(result.id)
    version.current = result.revision
    await authorized({
      url: '/elections/' + result.id + '/positions',
      method: 'PUT',
      data: { positions: payload.positions, revision: version.current },
    })
    const updated = await authorized<Existing>({
      url: '/elections/' + result.id,
    })
    version.current = updated.revision
    setSaved(JSON.stringify(payload))
    void cache.invalidateQueries({ queryKey: ['elections'] })
    return result.id
  }
  useEffect(() => {
    if (!id || !dirty || busy || published || failed.current === raw) return
    const value = JSON.parse(raw) as { draft: Draft; positions: Position[] }
    if (!ready(value.draft) || !validPositions(value.positions)) return
    const timer = setTimeout(() => {
      if (inFlight.current) return
      inFlight.current = true
      setBusy(true)
      void save(value, id)
        .catch((e) => {
          failed.current = raw
          setError(problem(e).detail ?? 'Autosave failed.')
        })
        .finally(() => {
          setBusy(false)
          inFlight.current = false
        })
    }, 850)
    return () => clearTimeout(timer)
    // The serialized form snapshot is the input to the autosave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, dirty, busy, raw, published])
  function change<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft({ ...draft, [key]: value })
    setError('')
  }
  function move(from: number, to: number) {
    if (to < 0 || to >= positions.length) return
    const next = [...positions]
    next.splice(to, 0, ...next.splice(from, 1))
    setPositions(next)
  }
  function validate(s: number) {
    if (s === 0 && !draft.title.trim()) return 'Enter an election title.'
    if (s === 1 && !draft.organization.trim())
      return 'Enter the organization name.'
    if (s === 2 && !validPositions(positions))
      return 'Use unique position names and valid selection limits.'
    if (
      s === 5 &&
      (!ready(draft) ||
        !(
          draft.nominationOpen < draft.nominationClose &&
          draft.nominationClose <= draft.votingOpen &&
          draft.votingOpen < draft.votingClose
        ))
    )
      return 'Set all four dates in chronological order.'
    return ''
  }
  async function commit(publish: boolean) {
    const issue = [0, 1, 2, 5].map(validate).find(Boolean)
    if (issue) {
      setError(issue)
      setConfirm(false)
      return
    }
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      const target = await save({ draft, positions }, id)
      if (publish) {
        await authorized({
          url: '/elections/' + target + '/publish',
          method: 'POST',
        })
        setPublished(true)
        setConfirm(false)
      }
      toast.success(publish ? 'Election published.' : 'Draft saved.')
    } catch (e) {
      failed.current = raw
      setError(problem(e).detail ?? 'Could not save the election.')
      setConfirm(false)
    } finally {
      setBusy(false)
      inFlight.current = false
    }
  }
  if (existing && existing.status !== 'DRAFT')
    return <ErrorState message="Only drafts can be edited." />
  if (published)
    return (
      <motion.section
        className="wrap section-space poll-success panel"
        initial={reduced ? false : { opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
      >
        <h1>Election published</h1>
        <p>Review nominations and freeze the ballot before voting.</p>
        <Link className="button" to={'/elections/' + id}>
          Manage election
        </Link>
      </motion.section>
    )
  return (
    <section className="wrap section-space">
      <header className="section-heading">
        <h1>{existing ? 'Edit election' : 'Create election'}</h1>
        <p>
          Configure an organizational election with a secret, multi-position
          ballot.
        </p>
      </header>
      <ol className="wizard-progress election-progress">
        {steps.map((name, i) => (
          <li key={name} aria-current={i === step ? 'step' : undefined}>
            <span>{i + 1}</span>
            {name}
          </li>
        ))}
      </ol>
      <div className="wizard-layout">
        <div className="panel">
          <motion.div
            className="wizard-fields"
            key={step}
            initial={reduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <h2>{steps[step]}</h2>
            {step === 0 && (
              <>
                <label className="field">
                  Election title
                  <input
                    className="input"
                    value={draft.title}
                    maxLength={200}
                    onChange={(e) => change('title', e.target.value)}
                  />
                </label>
                <label className="field">
                  Description
                  <textarea
                    className="input"
                    value={draft.description}
                    maxLength={3000}
                    onChange={(e) => change('description', e.target.value)}
                  />
                </label>
                <label className="field">
                  Election rules
                  <textarea
                    className="input"
                    value={draft.rules}
                    maxLength={3000}
                    onChange={(e) => change('rules', e.target.value)}
                  />
                </label>
              </>
            )}
            {step === 1 && (
              <>
                <label className="field">
                  Organization
                  <input
                    className="input"
                    value={draft.organization}
                    maxLength={160}
                    onChange={(e) => change('organization', e.target.value)}
                  />
                </label>
                <label className="field">
                  Category
                  <select
                    className="input"
                    value={draft.category}
                    onChange={(e) => change('category', e.target.value)}
                  >
                    {Object.entries(categories).map(([k, v]) => (
                      <option value={k} key={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {step === 2 && (
              <>
                {positions.map((p, index) => (
                  <section
                    className="panel wizard-fields"
                    key={index}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault()
                      if (dragged.current !== null) move(dragged.current, index)
                      dragged.current = null
                    }}
                  >
                    <div className="card-meta">
                      <span
                        draggable
                        onDragStart={(e) => {
                          dragged.current = index
                          e.dataTransfer.setData('text/plain', String(index))
                        }}
                        onDragEnd={() => {
                          dragged.current = null
                        }}
                      >
                        Position {index + 1} · Drag to reorder
                      </span>
                    </div>
                    {(
                      [
                        'name',
                        'description',
                        'eligibilityRules',
                        'seats',
                        'minimum',
                        'maximum',
                      ] as const
                    ).map((field) => (
                      <label className="field" key={field}>
                        {field === 'eligibilityRules'
                          ? 'Candidate eligibility rules'
                          : field[0].toUpperCase() + field.slice(1)}
                        <input
                          className="input"
                          type={
                            typeof p[field] === 'number' ? 'number' : 'text'
                          }
                          min={field === 'minimum' ? 0 : 1}
                          max={20}
                          maxLength={field === 'name' ? 100 : 1000}
                          value={p[field]}
                          onChange={(e) => {
                            const value =
                              typeof p[field] === 'number'
                                ? Number(e.target.value)
                                : e.target.value
                            setPositions(
                              positions.map((item, i) =>
                                i === index
                                  ? { ...item, [field]: value }
                                  : item,
                              ),
                            )
                          }}
                        />
                      </label>
                    ))}
                    <div className="action-row">
                      <Button
                        className="quiet"
                        disabled={!index}
                        onClick={() => move(index, index - 1)}
                      >
                        Move up
                      </Button>
                      <Button
                        className="quiet"
                        disabled={index === positions.length - 1}
                        onClick={() => move(index, index + 1)}
                      >
                        Move down
                      </Button>
                      <Button
                        className="quiet"
                        onClick={() =>
                          setPositions(positions.filter((_, i) => i !== index))
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </section>
                ))}
                <Button
                  className="quiet"
                  disabled={positions.length >= 20}
                  onClick={() =>
                    setPositions([...positions, { ...newPosition }])
                  }
                >
                  Add position
                </Button>
              </>
            )}
            {step === 3 && (
              <label className="terms-field">
                <input
                  type="checkbox"
                  checked={draft.allowMultipleNominations}
                  onChange={(e) =>
                    change('allowMultipleNominations', e.target.checked)
                  }
                />{' '}
                Allow candidates to apply for multiple positions
              </label>
            )}
            {step === 4 && (
              <>
                <label className="terms-field">
                  <input
                    type="checkbox"
                    checked={draft.privateElection}
                    onChange={(e) =>
                      change('privateElection', e.target.checked)
                    }
                  />{' '}
                  Private election
                </label>
                <p>
                  Every voter must be listed. Manage eligible voters from the
                  organizer workspace after saving the draft. Ballots are
                  secret.
                </p>
              </>
            )}
            {step === 5 && (
              <>
                {Object.entries(dates).map(([field, title]) => (
                  <label className="field" key={field}>
                    {title}
                    <input
                      className="input"
                      type="datetime-local"
                      value={local(draft[field as keyof typeof dates])}
                      onChange={(e) =>
                        change(
                          field as keyof typeof dates,
                          e.target.value
                            ? new Date(e.target.value).toISOString()
                            : '',
                        )
                      }
                    />
                  </label>
                ))}
                <p>
                  Results require organizer publication after closing.
                  Winning-seat ties require an audited decision.
                </p>
              </>
            )}
            {step === 6 && (
              <p>
                Review the preview, then publish to open nominations at the
                scheduled time. Positions cannot be changed after publication.
              </p>
            )}
          </motion.div>
          {error && (
            <p role="alert" className="field-error">
              {error}
            </p>
          )}
          <div className="action-row wizard-actions">
            {step > 0 && (
              <Button
                className="quiet"
                onClick={() => {
                  setStep(step - 1)
                  setError('')
                }}
              >
                Back
              </Button>
            )}
            <Button
              className="quiet"
              disabled={busy}
              onClick={() => void commit(false)}
            >
              Save draft
            </Button>
            {step < 6 ? (
              <Button
                onClick={() => {
                  const issue = validate(step)
                  if (issue) setError(issue)
                  else {
                    setStep(step + 1)
                    setError('')
                  }
                }}
              >
                Continue
              </Button>
            ) : (
              <Button disabled={busy} onClick={() => setConfirm(true)}>
                Publish election
              </Button>
            )}
          </div>
          <p role="status">
            {busy
              ? 'Saving…'
              : dirty
                ? 'Unsaved changes'
                : id
                  ? 'Draft saved'
                  : ''}
          </p>
          {id && (
            <Link className="text-link" to={'/elections/' + id}>
              Organizer workspace
            </Link>
          )}
        </div>
        <aside className="panel wizard-preview wizard-fields">
          <p className="eyebrow">Election preview</p>
          <h2>{draft.title || 'Your election title'}</h2>
          <p>{draft.organization}</p>
          <p className="election-copy">{draft.description}</p>
          <ul>
            {positions.map((p, i) => (
              <li key={i}>
                {p.name || 'Unnamed position'} · {p.seats} seat(s)
              </li>
            ))}
          </ul>
          {draft.votingOpen && (
            <p>Voting opens {new Date(draft.votingOpen).toLocaleString()}</p>
          )}
        </aside>
      </div>
      <Modal
        open={confirm}
        title="Publish this election?"
        onClose={() => setConfirm(false)}
      >
        <p>
          Publishing freezes position definitions. The candidate list and voter
          roster can be finalized after nominations close.
        </p>
        <div className="action-row wizard-actions">
          <Button className="quiet" onClick={() => setConfirm(false)}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={() => void commit(true)}>
            Confirm publication
          </Button>
        </div>
      </Modal>
    </section>
  )
}

export function ElectionWizard() {
  const { id } = useParams(),
    { user } = useAuth()
  const query = useQuery({
    queryKey: ['election-edit', id, user?.id],
    queryFn: () => authorized<Existing>({ url: '/elections/' + id }),
    enabled: !!id,
    retry: false,
  })
  if (id && query.isPending)
    return (
      <div className="wrap section-space">
        <Skeleton className="chart-skeleton" />
      </div>
    )
  if (id && query.isError)
    return (
      <div className="wrap section-space">
        <ErrorState
          message="Could not open the draft."
          retry={() => void query.refetch()}
        />
      </div>
    )
  return <Editor key={id ?? 'new'} existing={query.data} />
}
