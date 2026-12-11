import { ReportContent } from '@/features/sharing/report-content'
import { SavePollButton } from '@/features/polls/save-poll-button'
import { ShareVotingLink } from '@/features/sharing/share-link'
import { InvitationManager } from '@/features/sharing/invitations'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { Badge, ErrorState, Skeleton } from '@/components/ui/primitives'
import { useAuth } from '@/hooks/use-auth'
import { pollDetail, getCategories, types } from '@/features/polls/poll-api'
import { Schedule } from '@/features/polls/poll-view'
import { VotingPanel } from '@/features/polls/voting-panel'

export function PollDetails() {
  const { id = '' } = useParams()
  const auth = useAuth()
  const query = useQuery({
    queryKey: ['poll', id, auth.user?.id],
    queryFn: () => pollDetail(id),
    enabled: auth.status !== 'loading',
    retry: false,
  })
  const categories = useQuery({
    queryKey: ['poll-categories'],
    queryFn: getCategories,
  })
  return (
    <section className="wrap section-space poll-detail">
      <Link className="text-link" to="/explore">
        Explore polls
      </Link>
      {query.isPending ? (
        <Skeleton className="chart-skeleton" />
      ) : query.isError ? (
        <ErrorState
          message="This poll could not be opened."
          retry={() => void query.refetch()}
        />
      ) : (
        <article className="panel">
          <div className="card-meta">
            <Badge>
              {categories.data?.find((c) => c.id === query.data.poll.categoryId)
                ?.name ?? query.data.poll.categoryId}
            </Badge>
            <Badge>{query.data.poll.status}</Badge>
          </div>
          <header className="section-heading">
            <h1>{query.data.poll.question || 'Untitled draft'}</h1>
            <p>{query.data.poll.description}</p>
            <p>
              {types[query.data.poll.type]} · {query.data.poll.creator} ·{' '}
              {query.data.poll.visibility === 'PRIVATE' ? 'Private' : 'Public'}
            </p>
          </header>
          <p>
            Opens{' '}
            {query.data.poll.opensAt
              ? new Date(query.data.poll.opensAt).toLocaleString()
              : 'upon publication'}
          </p>
          <p>
            Closes <Schedule date={query.data.poll.closesAt} />
          </p>
          {query.data.poll.status !== 'DRAFT' && (
            <ShareVotingLink
              path={'/polls/' + id}
              privateVote={query.data.poll.visibility === 'PRIVATE'}
            />
          )}
          {query.data.owner && query.data.poll.visibility === 'PRIVATE' && (
            <InvitationManager id={id} type="poll" />
          )}
          {auth.user && query.data.poll.status !== 'DRAFT' && (
            <SavePollButton id={id} userId={auth.user.id} />
          )}
          {auth.user && query.data.poll.status !== 'DRAFT' && (
            <ReportContent id={id} type="poll" />
          )}
          <VotingPanel key={id + (auth.user?.id ?? '')} detail={query.data} />
        </article>
      )}
    </section>
  )
}
