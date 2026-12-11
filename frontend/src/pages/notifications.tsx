import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { toast } from 'sonner'
import {
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/components/ui/primitives'
import { authorized, problem } from '@/services/auth'

type Notification = {
  id: string
  message: string
  link: string
  read: boolean
  createdAt: string
}
type Inbox = { items: Notification[]; unread: number; reminders: boolean }
const path = '/users/me/notifications'

export function useInbox(userId?: string) {
  return useQuery({
    queryKey: ['notifications', userId],
    queryFn: () => authorized<Inbox>({ url: path }),
    enabled: !!userId,
    refetchInterval: 60000,
  })
}

export function NotificationCenter({
  userId,
  onFollow,
}: {
  userId: string
  onFollow: () => void
}) {
  const cache = useQueryClient()
  const inbox = useInbox(userId)
  async function update(suffix: string, data?: object) {
    try {
      await authorized<void>({ url: path + suffix, method: 'PUT', data })
      await cache.invalidateQueries({ queryKey: ['notifications', userId] })
    } catch (error) {
      toast.error(problem(error).detail ?? 'Unable to update notifications.')
    }
  }
  if (inbox.isPending) return <Skeleton className="chart-skeleton" />
  if (inbox.isError)
    return (
      <ErrorState
        message="Could not load notifications."
        retry={() => void inbox.refetch()}
      />
    )
  return (
    <div className="wizard-fields">
      <label className="terms-field">
        <input
          type="checkbox"
          checked={inbox.data.reminders}
          onChange={(event) =>
            void update('/preferences', { reminders: event.target.checked })
          }
        />
        Voting reminders
      </label>
      <Button
        className="quiet"
        disabled={!inbox.data.unread}
        onClick={() => void update('/read-all')}
      >
        Mark all as read
      </Button>
      {inbox.data.items.length ? (
        <ul className="wizard-fields">
          {inbox.data.items.map((item) => (
            <li key={item.id} className="panel">
              <Link to={item.link} onClick={onFollow}>
                {item.message}
              </Link>
              <p>
                <time dateTime={item.createdAt}>
                  {new Date(item.createdAt).toLocaleString()}
                </time>
              </p>
              {!item.read && (
                <Button
                  className="quiet"
                  onClick={() => void update('/' + item.id + '/read')}
                >
                  Mark as read
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title="No notifications"
          description="Voting reminders and election updates will appear here."
        />
      )}
    </div>
  )
}
