# MySQL data design

Use MySQL 8.0 with InnoDB, utf8mb4, foreign keys, and UTC timestamps. Expose opaque IDs. Flyway owns the schema, and Hibernate validates it. Use separate dedicated migration and runtime accounts with schema-scoped grants.

| Tables | Keys and responsibility |
| --- | --- |
| users, user_roles | Unique normalized email. Unique user-role pair. Store password hash and account status. |
| refresh_sessions, account_tokens | Unique token digest and expiry. Track refresh family, rotation and revocation. Account tokens are single-use and purpose-scoped. |
| organizations, memberships | Unique organization-user pair. Membership role grants scoped permissions. |
| contests, contest_options | Owner and optional organization foreign keys. Contest includes kind, visibility, schedule, format, version and result policy. Each option belongs to one contest. Candidate description is option metadata. |
| contest_invites, contest_eligibility | Unique contest-user grant. Invite tokens use unique digests, expiry and redemption state. Election eligibility is frozen at publish. |
| participations | Unique `(contest_id, user_id)` enforces one committed vote per account. Store no choice or ballot reference. A receipt confirms participation only. |
| ballots, ballot_choices | Ballot has random ID and contest ID without a user reference or a precise cast timestamp. Composite foreign keys enforce that ballot and option belong to the same contest. Unique ballot-option and unique ballot-rank prevent duplicates. |
| outbox, notifications | Unique event and delivery keys. Store retry state and next-attempt indexes. Notifications belong to a user and carry no choices. |
| report_jobs, audit_events | Record scope, actor, outcome and minimal metadata. Index by scope and time, and restrict reads and retention operations. |

## Recording a vote

In one transaction acquire a shared lock on the contest row, check the current state and window, verify eligibility and validate choices. Lifecycle updates acquire an exclusive lock on that same row. Insert participation, a randomly identified ballot with its choices, and a minimal outbox record. Commit all rows together. A violated participation uniqueness constraint produces the duplicate-vote conflict after rollback. A failed write leaves no participation or ballot behind. An authenticated receipt lookup resolves an ambiguous response after retry.

Validate choice cardinality, contiguous ranked positions and election policy in the service. Model choices with nullable rank for unranked formats and positive rank for ranked formats. Use composite foreign keys and unique constraints for invariants the database can enforce. Index result queries by contest, participation by user for history, and contest visibility and start time for discovery. Use physical or logical deletions only under the retention policy, with constraints that preserve election counts and audit history.

Separate ballot storage from identity. User-visible analytics use ballot aggregates and approved turnout data. Time-based participation reports use coarse buckets and suppress small groups. MySQL administrators and operators with access to transactional internals are inside the confidentiality trust boundary.


## Phase 3 schema

Flyway V2 creates users, roles, user_roles, refresh_tokens, email_verification_tokens, password_reset_tokens and authentication_audit_logs. The role catalog is VOTER, CREATOR and ADMIN. Registration records terms acceptance and inserts VOTER. A unique normalized email index prevents duplicate registration. Refresh rows share a session-family ID. Challenge and refresh tokens are stored as SHA-256 digests. Per-account locks serialize session rotation, verification, and password changes.


## Phase 4 poll management

Flyway V3 adds categories, polls, poll_options, poll_settings, poll_eligible_voters, and poll_images. The poll row stores creator, timestamps, visibility, lifecycle and an optimistic revision. Options are ordered within a poll. Eligibility stores account IDs and the API exposes the corresponding email addresses only to the owner. Image metadata is scoped to one draft and references private filesystem PNGs by generated ID. Draft deletion cascades to related poll rows. Published ballots and settings are locked to preserve later vote history.


## Phase 5 voting schema

V4 adds voter_participation, votes and vote_selections. Participation has a unique poll-and-voter key and holds the receipt, submission time and idempotency digest. Ballots have independent identifiers. Anonymous ballot rows omit the voter ID and have no receipt reference. Selections use composite foreign keys to enforce that the ballot and option belong to the same poll. Poll settings record anonymity, the selection minimum and whether manually controlled results are released.


## Phase 6 election schema

V5 adds elections, election_positions, election_nominations, election_eligible_voters, election_participation, election_ballots, election_ballot_selections, election_audit_logs, election_tie_resolutions and election_tie_winners. A nomination becomes the candidate record when approved. A composite key binds a selection to its election, position and candidate. The participation row owns the receipt and is separate from anonymous ballot content. V6 adds filesystem image keys for election covers and candidate photographs.

## Live analytics and workspaces

- V7 adds a poll participation range index.
- V8 records privileged account-status decisions.
- V9 adds notification delivery keys, inbox timestamps, and preferences.
- V10 stores hashed invitation tokens, expiration, revocation and redemption.
- V11 links users to saved polls.
- V12 records content reports and moderator review decisions.
