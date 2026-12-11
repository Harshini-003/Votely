# Verification plan

Use synthetic users and a dedicated disposable MySQL 8.0 test schema. If an integration dependency is unavailable, record the exact check that remains pending. Docker can be introduced later with user approval.

| Layer | Checks |
| --- | --- |
| Build | Clean npm install from lockfile and production bundle. Maven Wrapper verification on JDK 25 using release 21. Verify Java 21 runtime before release. |
| Unit | Lifecycle boundaries, JWT claims, role and result policies, vote validation, instant runoff transfers and exhaustion, tie handling, CSV safety and AI response validation. |
| Integration | Apply Flyway to empty schema and test forward upgrades. Verify dedicated grants, foreign keys, rollback, repeat voting, race between close and vote, and parallel voting by the same or different accounts. Confirm accepted ballot and participation totals reconcile. |
| API and security | Validate response shapes, privacy, status codes, tenant isolation, scoped roles, revoked sessions, refresh replay, CSRF, result release, and WebSocket subscription and delivery permissions. Exercise unauthorized report and notification access. |
| Browser | Sign up, create a poll, vote, see the receipt and results, run an organization election and download a report. Check guest, voter, creator, manager and admin flows. Check narrow layouts, keyboard voting and ranked ordering, focus, accessible charts, both themes and reduced motion. |
| Operations | Benchmark vote submission and results refresh with representative data. Confirm failed jobs can retry. Restore a backup to a separate schema and reconcile counts and audit records. Check logs for secrets and ballot details. |

Use JUnit and Spring integration tests, a real MySQL test instance, a Vite-compatible unit runner and browser automation. Use synchronized concurrent requests for duplicate-vote tests and inspect stored rows after completion. Use a test clock for time boundaries.

Before release, require passing core browser flows, a successful backup restore, no unresolved high-severity authorization or integrity issues, and recorded checks against agreed accessibility and performance targets. Record command, environment, outcome and any pending verification in PROGRESS.md per phase.


## Phase 3 authentication verification

Run the frontend checks and Maven Wrapper verify. The authentication suite uses MockMvc and real persistence on H2 by default and can run against a dedicated MySQL schema ending in _test through VOTELY_TEST_DB_URL. Mail is mocked in the suite. For browser verification enable the local mailbox and use a separate database with synthetic accounts. Verify registration, email confirmation, sign-in, reload, role guards, profile updates, credential change and logout.


## Phase 5 voting verification

Run the authentication and voting integration suite against a dedicated MySQL test schema with VOTELY_TEST_DB_URL. H2 can provide a fast compatibility check. MySQL is the source of evidence for concurrent duplicate votes, simultaneous distinct voters and a close-versus-vote race. Browser verification uses the isolated browser schema, Vite, and the opt-in local mailbox. Check personal receipts, reload and a fresh sign-in, private eligibility, closure and mobile layout.


## Phase 6 election scenario

The isolated MySQL suite exercises a private four-position Student Council election, roster CSV preview and import, candidate approvals, freeze, invalid cross-position selections, concurrent ballots, retries, voting closure, hidden aggregates, tie resolution and publication. Run frontend checks separately. Keep the main votely schema out of test configuration.

## Release checks

- Use Java 21 for the default test profile and JDK 25 for the isolated MySQL verification. Run Maven Wrapper clean verify for each profile.
- Review socket authorization and changed access, then verify an actual Edge connection to the published election.
- Verify invitation rejection for a different account and a replay. Test notification access from another account.
- Verify suspended sessions remain revoked after account reactivation.
- Run formatting, ESLint, the typed production build, frontend tests, and dependency audit.
- Verify publishable screenshots contain synthetic data only and review staged files before a GitHub push.
