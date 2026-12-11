import { useQueries, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { getCategories, listPolls } from '@/features/polls/poll-api'
import { getResults } from '@/features/polls/voting-api'
import { ErrorState, Skeleton } from '@/components/ui/primitives'

export function PollComparison({ userId }: { userId: string }) {
  const [category, setCategory] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const categories = useQuery({
    queryKey: ['poll-categories'],
    queryFn: getCategories,
  })
  const polls = useQuery({
    queryKey: ['comparison-polls', userId],
    queryFn: () => listPolls(true, { size: 50 }),
  })
  const choices = (polls.data?.items ?? []).filter(
    (poll) =>
      poll.status !== 'DRAFT' && (!category || poll.categoryId === category),
  )
  const results = useQueries({
    queries: selected.map((id) => ({
      queryKey: ['poll-results', id, userId, {}],
      queryFn: () => getResults(id),
      retry: false,
    })),
  })
  return (
    <section className="panel workspace-table wizard-fields">
      <h2>Compare polls</h2>
      <p>Select up to four published polls from your latest 50.</p>
      <label className="field">
        Category
        <select
          className="input"
          value={category}
          onChange={(event) => {
            setCategory(event.target.value)
            setSelected([])
          }}
        >
          <option value="">All categories</option>
          {categories.data?.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {polls.isPending && <Skeleton className="chart-skeleton" />}
      {polls.isError && (
        <ErrorState
          message="Could not load your polls."
          retry={() => void polls.refetch()}
        />
      )}
      {polls.data && !choices.length && (
        <p>No published polls match this filter.</p>
      )}
      {choices.length > 0 && (
        <fieldset className="wizard-fields">
          <legend>Polls to compare</legend>
          {choices.map((poll) => (
            <label className="terms-field" key={poll.id}>
              <input
                type="checkbox"
                checked={selected.includes(poll.id)}
                disabled={selected.length >= 4 && !selected.includes(poll.id)}
                onChange={(event) => {
                  setSelected(
                    event.target.checked
                      ? [...selected, poll.id]
                      : selected.filter((id) => id !== poll.id),
                  )
                }}
              />
              {poll.question}
            </label>
          ))}
        </fieldset>
      )}
      {selected.length > 0 && (
        <table>
          <caption>Authorized results for selected polls</caption>
          <thead>
            <tr>
              <th scope="col">Poll</th>
              <th scope="col">Ballots</th>
              <th scope="col">Turnout</th>
              <th scope="col">Average rating</th>
            </tr>
          </thead>
          <tbody>
            {selected.map((id, index) => {
              const result = results[index]
              const counts = result.data
              return (
                <tr key={id}>
                  <th scope="row">
                    {choices.find((poll) => poll.id === id)?.question ?? 'Poll'}
                  </th>
                  {counts ? (
                    <>
                      <td>{counts.ballots}</td>
                      <td>
                        {counts.eligible
                          ? ((100 * counts.ballots) / counts.eligible).toFixed(
                              1,
                            ) + '%'
                          : 'Unavailable'}
                      </td>
                      <td>
                        {counts.averageRating?.toFixed(2) ?? 'Unavailable'}
                      </td>
                    </>
                  ) : (
                    <td colSpan={3}>
                      {result.isPending
                        ? 'Loading results'
                        : 'Results unavailable'}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}
