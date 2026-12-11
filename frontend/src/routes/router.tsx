import { Link, createBrowserRouter } from 'react-router'
import { RequireAccount } from '@/components/layout/account-session'
import { Shell } from '@/components/layout/shell'
import { EmptyState, Skeleton } from '@/components/ui/primitives'

function Draft({ kind }: { kind: 'Privacy' | 'Terms' }) {
  return (
    <section className="wrap section-space section-heading">
      <p className="eyebrow">Draft placeholder</p>
      <h1>{kind}</h1>
      <p>
        {kind === 'Privacy'
          ? 'The privacy policy will describe what Votely collects, who can see it, and how long it is retained.'
          : 'The terms will describe acceptable use, account responsibilities, and how organizations may use Votely.'}
      </p>
      <Link className="button quiet" to="/">
        Return home
      </Link>
    </section>
  )
}

export const router = createBrowserRouter([
  {
    element: <Shell />,
    HydrateFallback: () => (
      <div className="wrap section-space">
        <Skeleton className="chart-skeleton" />
      </div>
    ),
    children: [
      {
        index: true,
        lazy: async () => ({
          Component: (await import('@/pages/welcome')).Welcome,
        }),
      },
      {
        path: 'explore',
        lazy: async () => ({
          Component: (await import('@/pages/explore')).Explore,
        }),
      },
      ...[
        'login',
        'register',
        'forgot-password',
        'reset-password',
        'resend-verification',
      ].map((path) => ({
        path,
        lazy: async () => {
          const { Auth } = await import('@/pages/auth')
          return { Component: () => <Auth mode={path} /> }
        },
      })),
      {
        path: 'verify-email',
        lazy: async () => ({
          Component: (await import('@/pages/auth')).VerifyEmail,
        }),
      },
      {
        path: 'unauthorized',
        lazy: async () => ({
          Component: (await import('@/pages/profile')).Unauthorized,
        }),
      },
      {
        element: <RequireAccount />,
        children: [
          {
            path: 'election-history',
            lazy: async () => ({
              Component: (await import('@/pages/elections')).ElectionHistory,
            }),
          },
          {
            path: 'voting-history',
            lazy: async () => ({
              Component: (await import('@/pages/voting-history')).VotingHistory,
            }),
          },
          {
            path: 'vote-receipts/:id',
            lazy: async () => ({
              Component: (await import('@/pages/voting-history'))
                .VoteReceiptPage,
            }),
          },
          {
            path: 'profile',
            lazy: async () => ({
              Component: (await import('@/pages/profile')).Profile,
            }),
          },
        ],
      },
      {
        element: <RequireAccount dashboard />,
        children: [
          {
            path: 'dashboard/:role',
            lazy: async () => ({
              Component: (await import('@/pages/dashboard')).Dashboard,
            }),
          },
        ],
      },
      {
        path: 'polls/:id',
        lazy: async () => ({
          Component: (await import('@/pages/poll-details')).PollDetails,
        }),
      },
      {
        element: <RequireAccount creator />,
        children: [
          {
            path: 'polls/new',
            lazy: async () => ({
              Component: (await import('@/pages/poll-wizard')).PollWizard,
            }),
          },
          {
            path: 'polls/:id/edit',
            lazy: async () => ({
              Component: (await import('@/pages/poll-wizard')).PollWizard,
            }),
          },
          {
            path: 'my-polls',
            lazy: async () => ({
              Component: (await import('@/pages/my-polls')).MyPolls,
            }),
          },
        ],
      },
      {
        path: 'elections',
        lazy: async () => ({
          Component: (await import('@/pages/elections')).ElectionsPage,
        }),
      },
      {
        path: 'elections/:id/candidates/:candidateId',
        lazy: async () => ({
          Component: (await import('@/pages/elections'))
            .ElectionCandidateProfile,
        }),
      },
      {
        path: 'elections/:id',
        lazy: async () => ({
          Component: (await import('@/pages/elections')).ElectionDetails,
        }),
      },
      {
        element: <RequireAccount creator />,
        children: [
          {
            path: 'elections/new',
            lazy: async () => ({
              Component: (await import('@/pages/election-wizard'))
                .ElectionWizard,
            }),
          },
          {
            path: 'elections/:id/edit',
            lazy: async () => ({
              Component: (await import('@/pages/election-wizard'))
                .ElectionWizard,
            }),
          },
          {
            path: 'my-elections',
            lazy: async () => {
              const { ElectionsPage } = await import('@/pages/elections')
              return { Component: () => <ElectionsPage mine /> }
            },
          },
        ],
      },
      {
        path: 'invite',
        lazy: async () => ({
          Component: (await import('@/features/sharing/invitations'))
            .AcceptInvitation,
        }),
      },
      { path: 'privacy', element: <Draft kind="Privacy" /> },
      { path: 'terms', element: <Draft kind="Terms" /> },
      {
        path: '*',
        element: (
          <div className="wrap section-space">
            <EmptyState
              title="Page not found"
              description="The page you requested is unavailable."
            />
            <Link className="button quiet" to="/">
              Return home
            </Link>
          </div>
        ),
      },
    ],
  },
])
