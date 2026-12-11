import { PollAssistant } from '@/features/polls/poll-assistant'
import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  useBeforeUnload,
  useBlocker,
  Link,
  useNavigate,
  useParams,
} from 'react-router'
import { motion, useReducedMotion } from 'motion/react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  ImagePlus,
  Plus,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button, ErrorState, Modal, Skeleton } from '@/components/ui/primitives'
import {
  getCategories,
  pollAction,
  pollDetail,
  savePoll,
  types,
  uploadImage,
} from '@/features/polls/poll-api'
import type { Detail, Draft, PollType } from '@/features/polls/poll-api'
import { Choices } from '@/features/polls/poll-view'
import { useAuth } from '@/hooks/use-auth'
import { problem } from '@/services/auth'

const steps = ['Type', 'Content', 'Settings', 'Schedule', 'Review']
const initial: Draft = {
  question: '',
  description: '',
  categoryId: 'general',
  type: 'SINGLE',
  visibility: 'PUBLIC',
  resultVisibility: 'AFTER_CLOSE',
  maxSelections: 1,
  minSelections: 1,
  anonymous: true,
  opensAt: null,
  closesAt: null,
  options: [{ label: '' }, { label: '' }],
  eligibleEmails: [],
}
function snapshot(d: Draft): Draft {
  return {
    ...d,
    options: d.options
      .filter((o) => o.label.trim())
      .map(({ label, imageKey }) => ({ label, imageKey })),
    eligibleEmails: d.eligibleEmails.filter(Boolean),
  }
}
function localInput(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
}
function validate(d: Draft, step: number) {
  if (step === 1) {
    if (!d.question.trim()) return 'Enter the poll question.'
    if (
      !['STAR', 'YES_NO'].includes(d.type) &&
      (d.options.length < 2 || d.options.some((o) => !o.label.trim()))
    )
      return 'Complete at least two answer options.'
    if (
      !['STAR', 'YES_NO'].includes(d.type) &&
      new Set(d.options.map((o) => o.label.trim().toLowerCase())).size !==
        d.options.length
    )
      return 'Give each option a unique label.'
    if (d.type === 'IMAGE' && d.options.some((o) => !o.imageKey))
      return 'Upload an image for every option.'
  }
  if (step === 2) {
    if (
      d.visibility === 'PRIVATE' &&
      (!d.eligibleEmails.length ||
        d.eligibleEmails.some((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)))
    )
      return 'Enter valid email addresses for eligible voters.'
    if (
      d.type === 'MULTIPLE' &&
      (d.maxSelections < 2 ||
        d.maxSelections > d.options.length ||
        (d.minSelections ?? 1) < 1 ||
        (d.minSelections ?? 1) > d.maxSelections)
    )
      return 'Set a valid maximum number of selections.'
  }
  if (
    step === 3 &&
    d.closesAt &&
    new Date(d.closesAt).getTime() <=
      Math.max(Date.now(), d.opensAt ? new Date(d.opensAt).getTime() : 0)
  )
    return 'Closing time must be in the future and after opening.'
  return ''
}
function Wizard({ existing }: { existing?: Detail }) {
  const [draft, setDraft] = useState<Draft>(() =>
    existing
      ? {
          question: existing.poll.question,
          description: existing.poll.description,
          categoryId: existing.poll.categoryId,
          type: existing.poll.type,
          visibility: existing.poll.visibility,
          resultVisibility: existing.resultVisibility,
          maxSelections: existing.maxSelections,
          minSelections: existing.minSelections ?? 1,
          anonymous: existing.anonymous ?? true,
          opensAt: existing.poll.opensAt,
          closesAt: existing.poll.closesAt,
          options: existing.options,
          eligibleEmails: existing.eligibleEmails,
        }
      : initial,
  )
  const [id, setId] = useState(existing?.poll.id)
  const revision = useRef(existing?.poll.revision)
  const [baseline, setBaseline] = useState(() => JSON.stringify(draft))
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const failed = useRef('')
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [published, setPublished] = useState('')
  const dragged = useRef<number | null>(null)
  const categories = useQuery({
    queryKey: ['poll-categories'],
    queryFn: getCategories,
  })
  const reduced = useReducedMotion()
  const cache = useQueryClient()
  const navigate = useNavigate()
  const raw = JSON.stringify(draft)
  const dirty = raw !== baseline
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
  function change<K extends keyof Draft>(key: K, value: Draft[K]) {
    setError('')
    setDraft((current) => ({ ...current, [key]: value }))
  }
  async function persist(current: Draft, pollId?: string) {
    const response = await savePoll(
      { ...snapshot(current), revision: revision.current },
      pollId,
    )
    revision.current = response.poll.revision
    setId(response.poll.id)
    setBaseline(JSON.stringify(current))
    void cache.invalidateQueries({ queryKey: ['my-polls'] })
    return response.poll.id
  }
  useEffect(() => {
    if (!id || !dirty || busy || failed.current === raw) return
    const timeout = setTimeout(() => {
      if (busyRef.current) return
      busyRef.current = true
      setBusy(true)
      const current = JSON.parse(raw) as Draft
      void savePoll({ ...snapshot(current), revision: revision.current }, id)
        .then((response) => {
          revision.current = response.poll.revision
          setBaseline(raw)
        })
        .catch((e) => {
          failed.current = raw
          setError(problem(e).detail ?? 'Autosave failed.')
        })
        .finally(() => {
          busyRef.current = false
          setBusy(false)
        })
    }, 750)
    return () => clearTimeout(timeout)
  }, [id, dirty, raw, busy])
  async function work(action: () => Promise<void>) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      failed.current = raw
      setError(problem(e).detail ?? 'Unable to save the poll.')
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }
  function move(from: number, to: number) {
    if (to < 0 || to >= draft.options.length) return
    const options = [...draft.options]
    options.splice(to, 0, ...options.splice(from, 1))
    change('options', options)
  }
  function next() {
    const issue = validate(draft, step)
    if (issue) setError(issue)
    else {
      setError('')
      setStep(step + 1)
    }
  }
  if (existing && existing.poll.status !== 'DRAFT')
    return <ErrorState message="Only unpublished drafts can be edited." />
  if (published)
    return (
      <div className="panel poll-success" role="status">
        <motion.div
          initial={reduced ? false : { scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
        >
          {!reduced && (
            <div className="publish-confetti" aria-hidden>
              {Array.from({ length: 10 }, (_, i) => (
                <motion.i
                  key={i}
                  initial={{ x: 0, y: 0, opacity: 1 }}
                  animate={{
                    x: (i - 4.5) * 20,
                    y: i % 2 ? -52 : 36,
                    rotate: i * 37,
                    opacity: 0,
                  }}
                  transition={{ duration: 0.66 }}
                />
              ))}
            </div>
          )}
          <Check size={40} />
          <h1>Poll published</h1>
          <Link className="button" to={'/polls/' + published}>
            View poll
          </Link>
        </motion.div>
      </div>
    )
  return (
    <section className="wrap section-space">
      <header className="section-heading">
        <h1>{existing ? 'Edit poll' : 'Create a poll'}</h1>
        <p>Build a ballot, define who can see it, and choose when it opens.</p>
      </header>
      <ol className="wizard-progress">
        {steps.map((name, index) => (
          <li key={name} aria-current={index === step ? 'step' : undefined}>
            <span>{index + 1}</span>
            {name}
          </li>
        ))}
      </ol>
      <div className="wizard-layout">
        <div className="panel">
          <motion.div
            key={step}
            initial={reduced ? false : { opacity: 0, x: 9 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: reduced ? 0 : 0.2 }}
            className="wizard-fields"
          >
            <h2>
              {
                [
                  'Choose a poll type',
                  'Write your question',
                  'Configure participation',
                  'Set a schedule',
                  'Review and publish',
                ][step]
              }
            </h2>
            {step === 0 && (
              <div className="type-list">
                {Object.entries(types).map(([value, label]) => (
                  <Button
                    key={value}
                    className={draft.type === value ? '' : 'quiet'}
                    aria-pressed={draft.type === value}
                    onClick={() => {
                      change('type', value as PollType)
                      if (value !== 'IMAGE')
                        change(
                          'options',
                          draft.options.map(({ label }) => ({ label })),
                        )
                      change('maxSelections', value === 'MULTIPLE' ? 2 : 1)
                      change('minSelections', 1)
                    }}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            )}
            {step === 1 && (
              <>
                <label className="field">
                  Question
                  <input
                    className="input"
                    maxLength={200}
                    value={draft.question}
                    onChange={(e) => change('question', e.target.value)}
                  />
                </label>
                <PollAssistant
                  apply={(suggestion) => {
                    setDraft((current) => ({
                      ...current,
                      question: suggestion.question,
                      type: suggestion.type,
                      options: suggestion.options.map((label) => ({ label })),
                      minSelections: 1,
                      maxSelections: suggestion.type === 'MULTIPLE' ? 2 : 1,
                    }))
                  }}
                />
                <label className="field">
                  Description
                  <textarea
                    className="input"
                    rows={3}
                    maxLength={2000}
                    value={draft.description}
                    onChange={(e) => change('description', e.target.value)}
                  />
                </label>
                <label className="field">
                  Category
                  <select
                    className="input"
                    value={draft.categoryId}
                    onChange={(e) => change('categoryId', e.target.value)}
                  >
                    <option value="general">General</option>
                    {categories.data
                      ?.filter((c) => c.id !== 'general')
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </label>
                {!['STAR', 'YES_NO'].includes(draft.type) && (
                  <>
                    <div className="wizard-options">
                      {draft.options.map((option, index) => (
                        <div
                          className="wizard-option"
                          key={index}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault()
                            if (dragged.current !== null)
                              move(dragged.current, index)
                            dragged.current = null
                          }}
                        >
                          <span
                            draggable
                            onDragStart={() => {
                              dragged.current = index
                            }}
                            onDragEnd={() => {
                              dragged.current = null
                            }}
                            title="Drag to reorder"
                          >
                            <GripVertical size={17} />
                          </span>
                          <input
                            className="input"
                            aria-label={'Option ' + (index + 1)}
                            maxLength={150}
                            value={option.label}
                            onChange={(e) =>
                              change(
                                'options',
                                draft.options.map((o, i) =>
                                  i === index
                                    ? { ...o, label: e.target.value }
                                    : o,
                                ),
                              )
                            }
                          />
                          <Button
                            className="icon-button"
                            aria-label={'Move option ' + (index + 1) + ' up'}
                            disabled={index === 0}
                            onClick={() => move(index, index - 1)}
                          >
                            <ArrowUp size={16} />
                          </Button>
                          <Button
                            className="icon-button"
                            aria-label={'Move option ' + (index + 1) + ' down'}
                            disabled={index === draft.options.length - 1}
                            onClick={() => move(index, index + 1)}
                          >
                            <ArrowDown size={16} />
                          </Button>
                          <Button
                            className="icon-button"
                            aria-label={'Remove option ' + (index + 1)}
                            onClick={() =>
                              change(
                                'options',
                                draft.options.filter((_, i) => i !== index),
                              )
                            }
                          >
                            <Trash2 size={16} />
                          </Button>
                          {draft.type === 'IMAGE' && (
                            <label className="field poll-upload">
                              <span>
                                <ImagePlus size={16} />{' '}
                                {option.imageKey
                                  ? 'Replace image'
                                  : 'Upload image'}
                              </span>
                              <input
                                aria-label={'Image for option ' + (index + 1)}
                                type="file"
                                accept="image/png,image/jpeg"
                                disabled={busy}
                                onChange={(e) => {
                                  const file = e.target.files?.[0]
                                  if (!file) return
                                  if (
                                    file.size > 5 * 1024 * 1024 ||
                                    !['image/png', 'image/jpeg'].includes(
                                      file.type,
                                    )
                                  ) {
                                    setError('Choose a PNG or JPEG up to 5 MB.')
                                    return
                                  }
                                  void work(async () => {
                                    const savedId = await persist(draft, id)
                                    const uploaded = await uploadImage(
                                      savedId,
                                      file,
                                    )
                                    setDraft((previous) => ({
                                      ...previous,
                                      options: previous.options.map((o, i) =>
                                        i === index
                                          ? {
                                              ...o,
                                              imageKey: uploaded.imageKey,
                                            }
                                          : o,
                                      ),
                                    }))
                                  })
                                }}
                              />
                            </label>
                          )}
                        </div>
                      ))}
                    </div>
                    <Button
                      className="quiet"
                      disabled={draft.options.length >= 12}
                      onClick={() =>
                        change('options', [...draft.options, { label: '' }])
                      }
                    >
                      <Plus size={16} /> Add option
                    </Button>
                  </>
                )}
              </>
            )}
            {step === 2 && (
              <>
                <label className="field">
                  Privacy
                  <select
                    className="input"
                    value={draft.visibility}
                    onChange={(e) =>
                      change(
                        'visibility',
                        e.target.value as Draft['visibility'],
                      )
                    }
                  >
                    <option value="PUBLIC">Public</option>
                    <option value="PRIVATE">
                      Private · Eligible voters only
                    </option>
                  </select>
                </label>
                {draft.visibility === 'PRIVATE' && (
                  <label className="field">
                    Eligible voter emails
                    <textarea
                      className="input"
                      defaultValue={draft.eligibleEmails.join('\n')}
                      placeholder="One verified account per line"
                      onChange={(e) =>
                        change(
                          'eligibleEmails',
                          e.target.value
                            .split(/[\n,]/)
                            .map((s) => s.trim())
                            .filter(Boolean),
                        )
                      }
                    />
                  </label>
                )}
                <label className="field">
                  Result visibility
                  <select
                    className="input"
                    value={draft.resultVisibility}
                    onChange={(e) =>
                      change(
                        'resultVisibility',
                        e.target.value as Draft['resultVisibility'],
                      )
                    }
                  >
                    <option value="AFTER_VOTING">After voting</option>
                    <option value="AFTER_CLOSE">After closing</option>
                    <option value="MANUAL">Creator publishes results</option>
                    <option value="CREATOR_ONLY">Creator only</option>
                  </select>
                </label>
                {draft.type === 'MULTIPLE' && (
                  <label className="field">
                    Maximum selections
                    <input
                      className="input"
                      type="number"
                      min={2}
                      max={draft.options.length}
                      value={draft.maxSelections}
                      onChange={(e) =>
                        change('maxSelections', Number(e.target.value))
                      }
                    />
                  </label>
                )}
              </>
            )}
            {step === 2 && (
              <>
                <label className="field">
                  Ballot privacy
                  <select
                    className="input"
                    value={
                      draft.anonymous === false ? 'attributed' : 'anonymous'
                    }
                    onChange={(e) =>
                      change('anonymous', e.target.value === 'anonymous')
                    }
                  >
                    <option value="anonymous">Anonymous ballot</option>
                    <option value="attributed">Attributed ballot</option>
                  </select>
                </label>
                {draft.type === 'MULTIPLE' && (
                  <label className="field">
                    Minimum selections
                    <input
                      className="input"
                      type="number"
                      min={1}
                      max={draft.maxSelections}
                      value={draft.minSelections ?? 1}
                      onChange={(e) =>
                        change('minSelections', Number(e.target.value))
                      }
                    />
                  </label>
                )}
              </>
            )}
            {step === 3 && (
              <>
                <p>
                  Dates use your local timezone. Leave opening blank to open
                  immediately.
                </p>
                <label className="field">
                  Opens at
                  <input
                    className="input"
                    type="datetime-local"
                    value={localInput(draft.opensAt)}
                    onChange={(e) =>
                      change(
                        'opensAt',
                        e.target.value
                          ? new Date(e.target.value).toISOString()
                          : null,
                      )
                    }
                  />
                </label>
                <label className="field">
                  Closes at
                  <input
                    className="input"
                    type="datetime-local"
                    value={localInput(draft.closesAt)}
                    onChange={(e) =>
                      change(
                        'closesAt',
                        e.target.value
                          ? new Date(e.target.value).toISOString()
                          : null,
                      )
                    }
                  />
                </label>
              </>
            )}
            {step === 4 && (
              <>
                <p>
                  {types[draft.type]} ·{' '}
                  {draft.visibility === 'PUBLIC' ? 'Public' : 'Private'}
                </p>
                <p>
                  Opens{' '}
                  {draft.opensAt
                    ? new Date(draft.opensAt).toLocaleString()
                    : 'immediately'}
                  .
                </p>
                <p>Authenticated eligible accounts can vote after opening.</p>
              </>
            )}
          </motion.div>
          {error && (
            <p className="field-error" role="alert">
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
              onClick={() =>
                void work(async () => {
                  await persist(draft, id)
                  toast.success('Draft saved.')
                })
              }
            >
              Save draft
            </Button>
            {step < 4 ? (
              <Button onClick={next}>Continue</Button>
            ) : (
              <Button
                disabled={busy}
                onClick={() => {
                  const issue = [1, 2, 3]
                    .map((i) => validate(draft, i))
                    .find(Boolean)
                  if (issue) setError(issue)
                  else setConfirm(true)
                }}
              >
                Publish
              </Button>
            )}
            <Button
              className="quiet"
              onClick={() => void navigate('/my-polls')}
            >
              My polls
            </Button>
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
        </div>
        <aside className="panel wizard-preview">
          <p className="eyebrow">Live ballot preview</p>
          <h2>{draft.question || 'Your question appears here'}</h2>
          <p>{draft.description}</p>
          <Choices
            key={draft.type}
            id={id}
            type={draft.type}
            options={draft.options}
            max={draft.maxSelections}
          />
        </aside>
      </div>
      <Modal
        open={confirm}
        title="Publish poll?"
        onClose={() => setConfirm(false)}
      >
        <p>The question and ballot options will be locked after publication.</p>
        <div className="action-row wizard-actions">
          <Button className="quiet" onClick={() => setConfirm(false)}>
            Cancel
          </Button>
          <Button
            disabled={busy}
            onClick={() =>
              void work(async () => {
                setConfirm(false)
                const saved = await persist(draft, id)
                await pollAction(saved, 'publish')
                await cache.invalidateQueries({ queryKey: ['my-polls'] })
                await cache.invalidateQueries({ queryKey: ['public-polls'] })
                setPublished(saved)
                toast.success('Poll published.')
              })
            }
          >
            Confirm publication
          </Button>
        </div>
      </Modal>
    </section>
  )
}
export function PollWizard() {
  const { id } = useParams()
  const { user } = useAuth()
  const query = useQuery({
    queryKey: ['poll-edit', id, user?.id],
    queryFn: () => pollDetail(id!),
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
          message="Could not load this draft."
          retry={() => void query.refetch()}
        />
      </div>
    )
  return <Wizard key={id ?? 'new'} existing={query.data} />
}
