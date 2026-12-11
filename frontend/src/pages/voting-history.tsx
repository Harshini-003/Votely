import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import {
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/components/ui/primitives'
import { getCategories } from '@/features/polls/poll-api'
import { getReceipt, history } from '@/features/polls/voting-api'
import { ReceiptCard } from '@/features/polls/voting-panel'
import { useAuth } from '@/hooks/use-auth'

function dateBoundary(value: string, next = false) {
  if (!value) return undefined
  const date = new Date(value + 'T00:00')
  if (next) date.setDate(date.getDate() + 1)
  return date.toISOString()
}

export function VotingHistory() {
  const { user } = useAuth()
  const [filters, setFilters] = useState({
    q: '',
    category: '',
    from: '',
    to: '',
    page: 0,
  })
  const categories = useQuery({
    queryKey: ['poll-categories'],
    queryFn: getCategories,
  })
  const result = useQuery({
    queryKey: ['voting-history', user?.id, filters],
    queryFn: () =>
      history({
        ...filters,
        from: dateBoundary(filters.from),
        to: dateBoundary(filters.to, true),
      }),
    retry: false,
  })
  function change(key: 'q' | 'category' | 'from' | 'to', value: string) {
    setFilters({ ...filters, [key]: value, page: 0 })
  }
  return (
    <section className="wrap section-space">
      <header className="section-heading">
        <h1>My voting history</h1>
        <p>Find your participation records and receipts.</p>
      </header>
      <div className="poll-metrics voting-metrics">
        {[
          ['Participated', result.data?.participated],
          ['Active', result.data?.active],
          ['Closed', result.data?.closed],
        ].map(([label, value]) => (
          <div className="panel metric" key={label}>
            <strong>{value ?? '—'}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className="poll-toolbar">
        <label className="field">
          Search polls
          <input
            className="input"
            type="search"
            maxLength={200}
            value={filters.q}
            onChange={(e) => change('q', e.target.value)}
          />
        </label>
        <label className="field">
          Category
          <select
            className="input"
            value={filters.category}
            onChange={(e) => change('category', e.target.value)}
          >
            <option value="">All categories</option>
            {categories.data?.map((category) => (
              <option value={category.id} key={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          From
          <input
            className="input"
            type="date"
            value={filters.from}
            onChange={(e) => change('from', e.target.value)}
          />
        </label>
        <label className="field">
          Through
          <input
            className="input"
            type="date"
            value={filters.to}
            onChange={(e) => change('to', e.target.value)}
          />
        </label>
      </div>
      {result.isPending ? (
        <Skeleton className="chart-skeleton" />
      ) : result.isError ? (
        <ErrorState
          message="Could not load voting history. Check the selected date range."
          retry={() => void result.refetch()}
        />
      ) : !result.data.items.length ? (
        <EmptyState
          title="No participation found"
          description="Try another filter or explore open polls."
        />
      ) : (
        <div className="poll-grid">
          {result.data.items.map(({ receipt, status, canViewResults }) => (
            <article className="panel poll-card" key={receipt.id}>
              <p>{status}</p>
              <h2>{receipt.question}</h2>
              <p>{new Date(receipt.submittedAt).toLocaleString()}</p>
              <Link
                className="text-link receipt-code"
                to={'/vote-receipts/' + receipt.id}
              >
                {receipt.id}
              </Link>
              <div className="action-row">
                {status !== 'ARCHIVED' && (
                  <Link
                    className="button quiet"
                    to={'/polls/' + receipt.pollId}
                  >
                    View poll
                  </Link>
                )}
                {canViewResults && status !== 'ARCHIVED' && (
                  <Link
                    className="button quiet"
                    to={'/polls/' + receipt.pollId + '?results=1'}
                  >
                    View results
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {result.data && result.data.total > 12 && (
        <div className="action-row poll-pagination">
          <Button
            disabled={!filters.page}
            onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
          >
            Previous
          </Button>
          <span>
            Page {filters.page + 1} of {Math.ceil(result.data.total / 12)}
          </span>
          <Button
            disabled={(filters.page + 1) * 12 >= result.data.total}
            onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
          >
            Next
          </Button>
        </div>
      )}
    </section>
  )
}

export function VoteReceiptPage() {
  const { id = '' } = useParams()
  const { user } = useAuth()
  const query = useQuery({
    queryKey: ['vote-receipt', user?.id, id],
    queryFn: () => getReceipt(id),
    retry: false,
  })
  return (
    <div className="wrap section-space poll-detail">
      <h1>Voting receipt</h1>
      {query.isPending ? (
        <Skeleton className="chart-skeleton" />
      ) : query.isError ? (
        <ErrorState
          message="This receipt could not be opened."
          retry={() => void query.refetch()}
        />
      ) : (
        <ReceiptCard receipt={query.data} />
      )}
    </div>
  )
}
