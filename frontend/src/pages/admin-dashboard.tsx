import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useDeferredValue, useState } from 'react'
import { toast } from 'sonner'
import {
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
} from '@/components/ui/primitives'
import { authorized, problem } from '@/services/auth'

type Overview = {
  users: number
  activeUsers: number
  publishedPolls: number
  publishedElections: number
  databaseAvailable: boolean
}
type User = {
  id: string
  name: string
  email: string
  status: 'ACTIVE' | 'DISABLED'
  verified: boolean
  creator: boolean
  admin: boolean
}
type Audit = {
  action: string
  actorId: string | null
  targetId: string | null
  at: string
}

export function AdminDashboard({ userId }: { userId: string }) {
  const cache = useQueryClient()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [changing, setChanging] = useState<string | null>(null)
  const search = useDeferredValue(q)
  const overview = useQuery({
    queryKey: ['admin', userId, 'overview'],
    queryFn: () => authorized<Overview>({ url: '/admin/overview' }),
  })
  const users = useQuery({
    queryKey: ['admin', userId, 'users', search, status, page],
    queryFn: () =>
      authorized<{ items: User[]; total: number }>({
        url: '/admin/users',
        params: { q: search, status, page },
      }),
  })
  const audit = useQuery({
    queryKey: ['admin', userId, 'audit'],
    queryFn: () => authorized<Audit[]>({ url: '/admin/audit' }),
  })
  const reports = useQuery({
    queryKey: ['admin', userId, 'reports'],
    queryFn: () =>
      authorized<
        {
          id: string
          type: string
          resourceId: string
          reason: string
          status: string
        }[]
      >({ url: '/admin/content-reports' }),
  })
  async function reviewReport(id: string, decision: 'DISMISSED' | 'REVIEWED') {
    setChanging(id)
    try {
      await authorized<void>({
        url: '/admin/content-reports/' + id,
        method: 'PUT',
        data: { decision },
      })
      await cache.invalidateQueries({ queryKey: ['admin', userId, 'reports'] })
    } catch {
      toast.error('Could not update the report.')
    } finally {
      setChanging(null)
    }
  }
  async function setAccountStatus(account: User) {
    const next = account.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'
    if (
      !window.confirm(
        (next === 'DISABLED' ? 'Suspend ' : 'Reactivate ') + account.name + '?',
      )
    )
      return
    setChanging(account.id)
    try {
      await authorized<void>({
        url: '/admin/users/' + account.id + '/status',
        method: 'PUT',
        data: { status: next },
      })
      await cache.invalidateQueries({ queryKey: ['admin', userId] })
      toast.success(
        next === 'DISABLED' ? 'Account suspended' : 'Account reactivated',
      )
    } catch (error) {
      toast.error(problem(error).detail ?? 'Unable to change account status.')
    } finally {
      setChanging(null)
    }
  }
  async function grantCreator(account: User) {
    if (!window.confirm('Grant creator access to ' + account.name + '?')) return
    setChanging(account.id)
    try {
      await authorized<void>({
        url: '/admin/users/' + account.id + '/creator',
        method: 'POST',
      })
      await cache.invalidateQueries({ queryKey: ['admin', userId] })
      toast.success('Creator access granted')
    } catch (error) {
      toast.error(problem(error).detail ?? 'Unable to grant creator access.')
    } finally {
      setChanging(null)
    }
  }
  return (
    <>
      {overview.isPending && <Skeleton className="chart-skeleton" />}
      {overview.isError && (
        <ErrorState
          message="Could not load platform overview."
          retry={() => void overview.refetch()}
        />
      )}
      {overview.data && (
        <div className="metric-grid">
          {[
            ['Accounts', overview.data.users],
            ['Active accounts', overview.data.activeUsers],
            ['Published polls', overview.data.publishedPolls],
            ['Published elections', overview.data.publishedElections],
            [
              'Database',
              overview.data.databaseAvailable ? 'Connected' : 'Unavailable',
            ],
          ].map(([name, value]) => (
            <section className="panel metric" key={name}>
              <strong>{value}</strong>
              <span>{name}</span>
            </section>
          ))}
        </div>
      )}
      <section className="panel workspace-table">
        <h2>Accounts</h2>
        <div className="action-row">
          <label className="field">
            Search by name or email
            <input
              className="input"
              type="search"
              value={q}
              maxLength={150}
              onChange={(event) => {
                setQ(event.target.value)
                setPage(0)
              }}
            />
          </label>
          <label className="field">
            Account status
            <select
              className="input"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(0)
              }}
            >
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="DISABLED">Suspended</option>
            </select>
          </label>
        </div>
        {users.isPending && <Skeleton className="chart-skeleton" />}
        {users.isError && (
          <ErrorState
            message="Could not load accounts."
            retry={() => void users.refetch()}
          />
        )}
        {users.data &&
          (users.data.items.length ? (
            <>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Email</th>
                    <th scope="col">Role</th>
                    <th scope="col">Status</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.data.items.map((account) => (
                    <tr key={account.id}>
                      <th scope="row">{account.name}</th>
                      <td>{account.email}</td>
                      <td>
                        {account.admin
                          ? 'Admin'
                          : account.creator
                            ? 'Creator'
                            : 'Voter'}
                      </td>
                      <td>
                        {account.status === 'DISABLED'
                          ? 'Suspended'
                          : account.verified
                            ? 'Active'
                            : 'Email unverified'}
                      </td>
                      <td>
                        {!account.admin &&
                          !account.creator &&
                          account.verified &&
                          account.status === 'ACTIVE' && (
                            <Button
                              className="quiet"
                              disabled={changing !== null}
                              onClick={() => void grantCreator(account)}
                            >
                              Grant creator
                            </Button>
                          )}
                        {!account.admin && (
                          <Button
                            className="quiet"
                            disabled={changing !== null}
                            onClick={() => void setAccountStatus(account)}
                          >
                            {account.status === 'ACTIVE'
                              ? 'Suspend'
                              : 'Reactivate'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="action-row">
                <Button
                  className="quiet"
                  disabled={!page}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </Button>
                <Button
                  className="quiet"
                  disabled={(page + 1) * 25 >= users.data.total}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </Button>
              </div>
            </>
          ) : (
            <EmptyState
              title="No matching accounts"
              description="Change the search or status filter."
            />
          ))}
      </section>
      <section className="panel workspace-table">
        <h2>Reported content</h2>
        {reports.isPending && <Skeleton className="chart-skeleton" />}
        {reports.isError && (
          <ErrorState
            message="Could not load content reports."
            retry={() => void reports.refetch()}
          />
        )}
        {reports.data?.length ? (
          <ul className="wizard-fields">
            {reports.data.map((report) => (
              <li key={report.id}>
                <p>{report.reason}</p>
                <small>
                  {report.type} | {report.resourceId} | {report.status}
                </small>
                {report.status === 'OPEN' && (
                  <div className="action-row">
                    <Button
                      className="quiet"
                      disabled={changing !== null}
                      onClick={() => void reviewReport(report.id, 'REVIEWED')}
                    >
                      Mark reviewed
                    </Button>
                    <Button
                      className="quiet"
                      disabled={changing !== null}
                      onClick={() => void reviewReport(report.id, 'DISMISSED')}
                    >
                      Dismiss
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          reports.data && <p>No content reports.</p>
        )}
      </section>
      <section className="panel workspace-table">
        <h2>Recent security activity</h2>
        {audit.isPending && <Skeleton className="chart-skeleton" />}
        {audit.isError && (
          <ErrorState
            message="Could not load security activity."
            retry={() => void audit.refetch()}
          />
        )}
        {audit.data && (
          <table>
            <thead>
              <tr>
                <th scope="col">Event</th>
                <th scope="col">Time</th>
              </tr>
            </thead>
            <tbody>
              {audit.data.map((event, index) => (
                <tr key={event.action + event.at + index}>
                  <th scope="row">
                    {event.action.toLowerCase().replaceAll('_', ' ')}
                  </th>
                  <td>{new Date(event.at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}
