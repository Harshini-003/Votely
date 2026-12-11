import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Modal,
  Skeleton,
} from '@/components/ui/primitives'
import {
  listPolls,
  pollAction,
  statuses,
  types,
} from '@/features/polls/poll-api'
import type { Poll, Status } from '@/features/polls/poll-api'
import { Schedule } from '@/features/polls/poll-view'
import { useAuth } from '@/hooks/use-auth'
import { problem } from '@/services/auth'
import { toast } from 'sonner'

type Action = 'publish' | 'close' | 'archive' | 'delete'
const actions: Partial<Record<Status, Action[]>> = {
  DRAFT: ['publish', 'delete'],
  ACTIVE: ['close'],
  CLOSED: ['archive'],
}

export function MyPolls() {
  const cache = useQueryClient()
  const { user } = useAuth()
  const [style, setStyle] = useState<'grid' | 'table'>('grid')
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(0)
  const [pending, setPending] = useState<{ poll: Poll; action: Action } | null>(
    null,
  )
  const [busy, setBusy] = useState(false)
  const result = useQuery({
    queryKey: ['my-polls', user?.id, q, status, page],
    queryFn: () =>
      listPolls(true, {
        q,
        status: status || undefined,
        page,
        sort: 'updated',
      }),
  })
  const totals = useQuery({
    queryKey: ['my-polls', user?.id, 'totals'],
    queryFn: async () =>
      Promise.all(
        ['', ...statuses].map((value) =>
          listPolls(true, { status: value || undefined, size: 1 }).then(
            (data) => data.total,
          ),
        ),
      ),
  })
  function controls(poll: Poll) {
    return (
      <div className="action-row">
        <Link className="text-link" to={'/polls/' + poll.id}>
          Preview
        </Link>
        {poll.status === 'DRAFT' && (
          <Link className="text-link" to={'/polls/' + poll.id + '/edit'}>
            Edit
          </Link>
        )}
        {actions[poll.status]?.map((action) => (
          <Button
            className="quiet"
            key={action}
            onClick={() => setPending({ poll, action })}
          >
            {action[0].toUpperCase() + action.slice(1)}
          </Button>
        ))}
      </div>
    )
  }
  async function confirm() {
    if (!pending) return
    setBusy(true)
    try {
      await pollAction(pending.poll.id, pending.action)
      setPending(null)
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['my-polls'] }),
        cache.invalidateQueries({ queryKey: ['public-polls'] }),
        cache.invalidateQueries({ queryKey: ['poll', pending.poll.id] }),
      ])
      toast.success('Poll updated.')
    } catch (e) {
      toast.error(problem(e).detail)
    } finally {
      setBusy(false)
    }
  }
  const rows = result.data?.items ?? []
  return (
    <section className="wrap section-space">
      <div className="section-heading section-split">
        <div>
          <h1>My polls</h1>
          <p>Manage your drafts and published polls.</p>
        </div>
        <Link className="button" to="/polls/new">
          Create poll
        </Link>
      </div>
      <div className="poll-metrics">
        {['Total', ...statuses].map((label, i) => (
          <section className="panel metric" key={label}>
            <strong>{totals.data?.[i] ?? '—'}</strong>
            <span>{label}</span>
          </section>
        ))}
      </div>
      <div className="poll-toolbar">
        <label className="field">
          Search
          <input
            className="input"
            type="search"
            value={q}
            maxLength={200}
            onChange={(e) => {
              setPage(0)
              setQ(e.target.value)
            }}
          />
        </label>
        <label className="field">
          Status
          <select
            className="input"
            value={status}
            onChange={(e) => {
              setPage(0)
              setStatus(e.target.value)
            }}
          >
            <option value="">All polls</option>
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Layout
          <select
            className="input"
            value={style}
            onChange={(e) => setStyle(e.target.value as 'grid' | 'table')}
          >
            <option value="grid">Grid</option>
            <option value="table">Table</option>
          </select>
        </label>
      </div>
      {totals.isError && (
        <ErrorState
          message="Could not load poll totals."
          retry={() => void totals.refetch()}
        />
      )}
      {result.isPending ? (
        <Skeleton className="chart-skeleton" />
      ) : result.isError ? (
        <ErrorState
          message="Could not load your polls."
          retry={() => void result.refetch()}
        />
      ) : !rows.length ? (
        <EmptyState
          title="No matching polls"
          description="Create a draft or choose another filter."
        />
      ) : style === 'grid' ? (
        <div className="poll-grid">
          {rows.map((p) => (
            <article className="panel poll-card" key={p.id}>
              <Badge>{p.status}</Badge>
              <h2>{p.question || 'Untitled draft'}</h2>
              <p>{types[p.type]}</p>
              <Schedule date={p.closesAt} />
              {controls(p)}
            </article>
          ))}
        </div>
      ) : (
        <div className="panel workspace-table poll-table">
          <table>
            <caption className="sr-only">My polls</caption>
            <thead>
              <tr>
                <th scope="col">Question</th>
                <th scope="col">Status</th>
                <th scope="col">Closes</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <th scope="row">{p.question || 'Untitled draft'}</th>
                  <td>{p.status}</td>
                  <td>
                    <Schedule date={p.closesAt} />
                  </td>
                  <td>{controls(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {result.data && result.data.pages > 1 && (
        <div className="action-row poll-pagination">
          <Button disabled={!page} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span>
            Page {page + 1} of {result.data.pages}
          </span>
          <Button
            disabled={page + 1 >= result.data.pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
      <Modal
        open={!!pending}
        title={pending ? 'Confirm ' + pending.action : 'Confirm action'}
        onClose={() => {
          if (!busy) setPending(null)
        }}
      >
        <p>{pending?.poll.question || 'Untitled draft'}</p>
        {pending?.action === 'delete' && (
          <p>This permanently removes the unpublished draft.</p>
        )}
        <div className="action-row wizard-actions">
          <Button
            className="quiet"
            disabled={busy}
            onClick={() => setPending(null)}
          >
            Cancel
          </Button>
          <Button disabled={busy} onClick={() => void confirm()}>
            {busy ? 'Working…' : 'Confirm'}
          </Button>
        </div>
      </Modal>
    </section>
  )
}
