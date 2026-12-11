import { NotificationCenter, useInbox } from './notifications'
import { lazy, Suspense, useRef, useState } from 'react'
import {
  Bell,
  ChevronDown,
  CircleUserRound,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Shield,
  Vote,
} from 'lucide-react'
import { Link, NavLink, useParams } from 'react-router'
import { ThemeButton } from '@/components/layout/shell'
import { Button, EmptyState, Modal, Skeleton } from '@/components/ui/primitives'
import { useAuth } from '@/hooks/use-auth'
import { useQuery } from '@tanstack/react-query'
import { listPolls } from '@/features/polls/poll-api'
import { history } from '@/features/polls/voting-api'
import { authorized } from '@/services/auth'

type ElectionListing = {
  items: { id: string; title: string; status: string }[]
  total: number
}

const AdminDashboard = lazy(() =>
  import('./admin-dashboard').then(({ AdminDashboard }) => ({
    default: AdminDashboard,
  })),
)
const PollComparison = lazy(() =>
  import('@/features/analytics/poll-comparison').then(({ PollComparison }) => ({
    default: PollComparison,
  })),
)
const roles = [
  { key: 'user', label: 'User', icon: LayoutDashboard },
  { key: 'creator', label: 'Creator', icon: Vote },
  { key: 'admin', label: 'Admin', icon: Shield },
] as const

function DraftPreview() {
  return (
    <section className="panel draft-panel">
      <h2>Poll management</h2>
      <div className="action-row wizard-actions">
        <Link className="button" to="/polls/new">
          Create a poll
        </Link>
        <Link className="button quiet" to="/my-polls">
          My polls
        </Link>
        <Link className="button quiet" to="/elections/new">
          Create an election
        </Link>
      </div>
    </section>
  )
}
export function Dashboard() {
  const { user } = useAuth()
  const inbox = useInbox(user?.id)
  const { role } = useParams()
  const active = roles.find(({ key }) => key === role) ?? roles[0]
  const [collapsed, setCollapsed] = useState(false)
  const [query, setQuery] = useState('')
  const [compare, setCompare] = useState(false)
  const [notifications, setNotifications] = useState(false)
  const profile = useRef<HTMLDetailsElement>(null)
  const creator = active.key === 'creator'
  const admin = active.key === 'admin'
  const polls = useQuery({
    queryKey: ['workspace-polls', user?.id, creator],
    queryFn: () => listPolls(creator, { size: 10 }),
    enabled: !!user && !admin,
  })
  const elections = useQuery({
    queryKey: ['workspace-elections', user?.id, creator],
    queryFn: () =>
      authorized<ElectionListing>({
        url: creator ? '/users/me/elections' : '/elections',
        params: { size: 10 },
      }),
    enabled: !!user && !admin,
  })
  const votes = useQuery({
    queryKey: ['workspace-history', user?.id],
    queryFn: () => history({ size: 1 }),
    enabled: !!user && !admin && !creator,
  })
  const voterActivities = useQuery({
    queryKey: ['voter-activities', user?.id],
    queryFn: () =>
      authorized<{
        eligiblePolls: { id: string; title: string; status: string }[]
        eligibleElections: { id: string; title: string; status: string }[]
        savedPolls: { id: string; title: string; status: string }[]
      }>({ url: '/users/me/voter-workspace' }),
    enabled: !!user && !admin && !creator,
  })
  const rows = [
    ...(polls.data?.items ?? []).map((poll) => ({
      id: poll.id,
      title: poll.question,
      status: poll.status,
      path: '/polls/' + poll.id,
    })),
    ...(elections.data?.items ?? []).map((election) => ({
      id: election.id,
      title: election.title,
      status: election.status,
      path: '/elections/' + election.id,
    })),
  ].filter((row) =>
    row.title.toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <div
      className={'workspace wrap' + (collapsed ? ' workspace-collapsed' : '')}
    >
      <aside className="workspace-sidebar" id="workspace-sidebar">
        <div className="workspace-side-title">
          <span>Workspaces</span>
        </div>
        <nav aria-label="Workspaces" className="workspace-nav">
          {roles
            .filter(
              ({ key }) =>
                key === 'user' ||
                user?.roles.includes(key === 'admin' ? 'ADMIN' : 'CREATOR'),
            )
            .map(({ key, label, icon: Icon }) => (
              <NavLink
                key={key}
                to={'/dashboard/' + key}
                aria-label={label + ' dashboard'}
              >
                <Icon size={20} aria-hidden />
                <span>{label}</span>
              </NavLink>
            ))}
        </nav>
      </aside>
      <div className="workspace-main">
        <header className="workspace-top">
          <Button
            className="icon-button"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            aria-controls="workspace-sidebar"
          >
            {collapsed ? (
              <PanelLeftOpen size={19} />
            ) : (
              <PanelLeftClose size={19} />
            )}
          </Button>
          <label className="search-field">
            <Search size={17} />
            <span className="sr-only">Search loaded polls and elections</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              type="search"
              placeholder="Search voting activities"
            />
          </label>
          <Button
            className="icon-button"
            onClick={() => setNotifications(true)}
            aria-label={
              inbox.data?.unread
                ? 'Notifications, ' + inbox.data.unread + ' unread'
                : 'Show notifications'
            }
          >
            <Bell size={18} />
            {!!inbox.data?.unread && (
              <span aria-hidden>{inbox.data.unread}</span>
            )}
          </Button>
          <ThemeButton />
          <details
            className="profile-dropdown"
            ref={profile}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && event.currentTarget.open) {
                event.stopPropagation()
                event.currentTarget.open = false
                event.currentTarget.querySelector('summary')?.focus()
              }
            }}
          >
            <summary aria-label="Account profile">
              <CircleUserRound size={20} />
              <ChevronDown size={14} />
            </summary>
            <div className="profile-popover">
              <strong>{user?.name}</strong>
              <p>{user?.email}</p>
              <Link
                to="/profile"
                onClick={() => {
                  if (profile.current) profile.current.open = false
                }}
              >
                Manage profile
              </Link>
            </div>
          </details>
        </header>
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span aria-hidden>/</span>
          <span aria-current="page">{active.label}</span>
        </nav>
        <header className="section-heading workspace-heading">
          <p className="eyebrow">Workspace</p>
          <h1>{active.label} dashboard</h1>
          <Link className="text-link" to="/election-history">
            Election history
          </Link>
          {active.key === 'creator' && (
            <Link className="text-link" to="/my-elections">
              My elections
            </Link>
          )}
          <Link className="text-link" to="/voting-history">
            My voting history
          </Link>
        </header>
        {admin && user ? (
          <Suspense fallback={<Skeleton className="chart-skeleton" />}>
            <AdminDashboard userId={user.id} />
          </Suspense>
        ) : (
          <>
            <div className="metric-grid">
              {polls.data && (
                <section className="panel metric">
                  <strong>{polls.data.total}</strong>
                  <span>{creator ? 'My polls' : 'Public polls'}</span>
                </section>
              )}
              {elections.data && (
                <section className="panel metric">
                  <strong>{elections.data.total}</strong>
                  <span>{creator ? 'My elections' : 'Visible elections'}</span>
                </section>
              )}
              {votes.data && (
                <section className="panel metric">
                  <strong>{votes.data.participated}</strong>
                  <span>Polls voted in</span>
                </section>
              )}
            </div>
            {creator && <DraftPreview />}
            {creator && user && (
              <>
                <Button
                  className="quiet"
                  aria-expanded={compare}
                  onClick={() => setCompare(!compare)}
                >
                  Compare polls
                </Button>
                {compare && (
                  <Suspense fallback={<Skeleton className="chart-skeleton" />}>
                    <PollComparison userId={user.id} />
                  </Suspense>
                )}
              </>
            )}
            {!creator && voterActivities.isError && (
              <p role="alert">Unable to load your voting list.</p>
            )}
            {voterActivities.data &&
              [
                {
                  title: 'Eligible polls',
                  path: '/polls/',
                  items: voterActivities.data.eligiblePolls,
                },
                {
                  title: 'Eligible elections',
                  path: '/elections/',
                  items: voterActivities.data.eligibleElections,
                },
                {
                  title: 'Saved polls',
                  path: '/polls/',
                  items: voterActivities.data.savedPolls,
                },
              ].map(({ title, path, items }) => (
                <section className="panel workspace-table" key={title}>
                  <h2>{title}</h2>
                  {items.length ? (
                    <ul>
                      {items.map((item) => (
                        <li key={item.id}>
                          <Link to={path + item.id}>{item.title}</Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>There are no items in this list.</p>
                  )}
                </section>
              ))}
            <section className="panel workspace-table">
              <h2>Recent polls and elections</h2>
              {(polls.isPending || elections.isPending) && (
                <Skeleton className="chart-skeleton" />
              )}
              {(polls.isError || elections.isError) && (
                <p role="alert">Some voting activities could not be loaded.</p>
              )}
              {rows.length ? (
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Activity</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((item) => (
                      <tr key={item.id}>
                        <th scope="row">
                          <Link to={item.path}>{item.title}</Link>
                        </th>
                        <td>
                          {item.status.toLowerCase().replaceAll('_', ' ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                !polls.isPending &&
                !elections.isPending &&
                !polls.isError &&
                !elections.isError && (
                  <EmptyState
                    title="No matching activities"
                    description="Explore polls or elections to see what is available."
                  />
                )
              )}
              <div className="action-row">
                <Link
                  className="button quiet"
                  to={creator ? '/my-polls' : '/explore'}
                >
                  {creator ? 'Manage polls' : 'Explore polls'}
                </Link>
                <Link
                  className="button quiet"
                  to={creator ? '/my-elections' : '/elections'}
                >
                  {creator ? 'Manage elections' : 'Explore elections'}
                </Link>
              </div>
            </section>
          </>
        )}
        <Modal
          open={notifications}
          title="Notifications"
          onClose={() => setNotifications(false)}
        >
          {user && (
            <NotificationCenter
              userId={user.id}
              onFollow={() => setNotifications(false)}
            />
          )}
        </Modal>
      </div>
    </div>
  )
}
