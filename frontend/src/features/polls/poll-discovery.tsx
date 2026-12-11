import { useState } from 'react'
import { CalendarClock, Search, Users } from 'lucide-react'
import { Badge, Button, EmptyState, Modal } from '@/components/ui/primitives'
import { BallotDemo } from '@/features/polls/ballot-demo'
import {
  categories,
  samplePolls,
  sampleTotal,
} from '@/features/polls/sample-polls'
import type { SamplePoll } from '@/features/polls/sample-polls'

function PollCard({ poll, onVote }: { poll: SamplePoll; onVote: () => void }) {
  return (
    <article className="poll-card panel">
      <div className="card-meta">
        <Badge>{poll.category}</Badge>
        <span className="open-status">Open · Demo</span>
      </div>
      <h2>{poll.question}</h2>
      <p>{poll.description}</p>
      <div className="card-meta poll-meta">
        <span>
          <Users size={16} /> {sampleTotal(poll)} sample votes
        </span>
        <span>
          <CalendarClock size={16} /> {poll.closes}
        </span>
      </div>
      <Button className="quiet" onClick={onVote}>
        Try voting<span className="sr-only"> on {poll.question}</span>
      </Button>
    </article>
  )
}

export function PollDiscovery({ compact = false }: { compact?: boolean }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [sort, setSort] = useState('trending')
  const [active, setActive] = useState<SamplePoll | null>(null)
  const filtered = samplePolls.filter(
    (poll) =>
      (category === 'All' || poll.category === category) &&
      [poll.question, poll.description, poll.category]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  if (sort === 'trending')
    filtered.sort((a, b) => sampleTotal(b) - sampleTotal(a))
  else if (sort === 'closing')
    filtered.sort((a, b) => a.closingHours - b.closingHours)
  else filtered.reverse()
  const visible = compact ? filtered.slice(0, 3) : filtered
  return (
    <>
      <div className="discovery-tools">
        <label className="search-field">
          <Search size={18} />
          <span className="sr-only">Search polls</span>
          <input
            type="search"
            placeholder="Search polls"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label className="sort-field">
          <span>Sort by</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="trending">Trending polls</option>
            <option value="latest">Latest polls</option>
            <option value="closing">Closing soon</option>
          </select>
        </label>
      </div>
      <div className="category-row" aria-label="Poll categories" role="group">
        {['All', ...categories].map((item) => (
          <button
            type="button"
            key={item}
            aria-pressed={category === item}
            onClick={() => setCategory(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <p className="sr-only" role="status">
        {visible.length} sample polls shown
      </p>
      {visible.length ? (
        <div className="poll-grid">
          {visible.map((poll) => (
            <PollCard
              key={poll.id}
              poll={poll}
              onVote={() => setActive(poll)}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title="No matching polls"
          description="Try a different search or category."
        />
      )}
      <Modal
        open={active !== null}
        title="Sample ballot"
        onClose={() => setActive(null)}
      >
        {active && (
          <BallotDemo key={active.id} poll={active} showQuestion={false} />
        )}
      </Modal>
    </>
  )
}
