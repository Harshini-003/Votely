import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/components/ui/primitives'
import { Reveal } from '@/components/ui/reveal'
import { getCategories, listPolls, types } from '@/features/polls/poll-api'
import { Schedule } from '@/features/polls/poll-view'

export function Explore() {
  const [filters, setFilters] = useState({
    q: '',
    category: '',
    status: '',
    sort: 'latest',
    page: 0,
  })
  const categories = useQuery({
    queryKey: ['poll-categories'],
    queryFn: getCategories,
  })
  const result = useQuery({
    queryKey: ['public-polls', filters],
    queryFn: () =>
      listPolls(false, { ...filters, status: filters.status || undefined }),
  })
  function change(key: 'q' | 'category' | 'status' | 'sort', value: string) {
    setFilters({ ...filters, [key]: value, page: 0 })
  }
  return (
    <section className="wrap section-space">
      <header className="section-heading">
        <h1>Explore polls</h1>
        <p>Find public questions and see what’s open.</p>
      </header>
      <div className="poll-toolbar">
        <label className="field">
          Search polls
          <input
            className="input"
            type="search"
            value={filters.q}
            maxLength={200}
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
            {categories.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Availability
          <select
            className="input"
            value={filters.status}
            onChange={(e) => change('status', e.target.value)}
          >
            <option value="">All published</option>
            <option value="ACTIVE">Active polls</option>
            <option value="CLOSED">Closed polls</option>
          </select>
        </label>
        <label className="field">
          Sort
          <select
            className="input"
            value={filters.sort}
            onChange={(e) => change('sort', e.target.value)}
          >
            <option value="latest">Latest polls</option>
            <option value="closing">Closing date</option>
          </select>
        </label>
      </div>
      {categories.isError && (
        <ErrorState
          message="Could not load categories."
          retry={() => void categories.refetch()}
        />
      )}
      {result.isPending ? (
        <Skeleton className="chart-skeleton" />
      ) : result.isError ? (
        <ErrorState
          message="Could not load polls."
          retry={() => void result.refetch()}
        />
      ) : result.data.items.length ? (
        <div className="poll-grid">
          {result.data.items.map((p, i) => (
            <Reveal
              key={p.id}
              delay={(i % 3) * 0.04}
              className="panel poll-card"
            >
              <div className="card-meta">
                <Badge>
                  {categories.data?.find((c) => c.id === p.categoryId)?.name ??
                    p.categoryId}
                </Badge>
                <span>{p.status}</span>
              </div>
              <h2>{p.question}</h2>
              <p>{p.description}</p>
              <p>
                {types[p.type]} · {p.creator}
              </p>
              <Schedule date={p.closesAt} />
              <Link className="button quiet" to={'/polls/' + p.id}>
                View poll
              </Link>
            </Reveal>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No polls found"
          description="Try changing your search or filters."
        />
      )}
      {result.data && result.data.pages > 1 && (
        <div className="action-row poll-pagination">
          <Button
            disabled={!filters.page}
            onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
          >
            Previous
          </Button>
          <span>
            Page {filters.page + 1} of {result.data.pages}
          </span>
          <Button
            disabled={filters.page + 1 >= result.data.pages}
            onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
          >
            Next
          </Button>
        </div>
      )}
    </section>
  )
}
