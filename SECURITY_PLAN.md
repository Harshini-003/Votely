# Security plan

VOTELY supports organizational elections. Certified government election use is outside scope. The trust model includes authorized database operators, and ballot separation limits application access without providing cryptographic anonymity.

| Risk | Planned control |
| --- | --- |
| Account takeover | Adaptive password hashing, email verification, rate limits and generic recovery responses. Hash purpose-specific, expiring recovery and verification tokens. |
| Token theft and replay | Short-lived signed JWTs in browser memory with explicit issuer, audience, expiry and algorithm validation. Rotate opaque refresh cookies with Secure in production, HttpOnly and SameSite. Store token digests. Detect reuse and revoke the session family. Check current account and session status on protected requests. |
| CSRF and browser injection | Validate origin and CSRF tokens for cookie-authenticated state changes. Use same-origin production routing, restrictive CORS if needed, CSP, safe rendering and HTTPS. Protect the WebSocket handshake and message permissions. |
| Privilege escalation and tenant leaks | Deny by default. Resolve membership and ownership from server data on each protected action. Global Admin has specific administrative capabilities. Creator rights and organization manager rights are separately scoped. Use the same checks for results, reports and subscriptions. |
| Double votes or draft tampering | Use MySQL uniqueness constraints, contest locking, one transaction per vote and draft version checks. Freeze published ballot rules and election eligibility. |
| Ballot and tally disclosure | Separate identity from choices, limit privileged access, encrypt transport and backups, restrict result visibility and suppress small-cohort analytics. Exclude choices, secrets and precise vote timing from logs, audit events and AI payloads. |
| Sensitive configuration | Load database credentials, signing material, email and AI keys from environment variables. Use dedicated least-privilege runtime and migration MySQL accounts, and store production secrets in a secret store. |
| Unsafe imports, exports and AI output | Limit input size and validate content. Neutralize spreadsheet formulas in CSV and escape rendered report content. Review AI output before publishing and use approved aggregates for summaries. |

Maintain a restricted append-only application audit trail for administrative and lifecycle changes with actor, scope, action, outcome and request ID. Define retention, access review, key rotation, incident response and restoration procedures by Phase 12. Review backups and MySQL operational logs under the same confidentiality boundary as the database.


## Phase 3 controls

Spring Security verifies JWT signature, issuer, audience, expiry and active session membership. Its authorization authorities come from current MySQL roles. Authentication POSTs use CSRF cookies, header tokens and origin checks. BCrypt uses a configurable work factor and enforces its 72-byte limit. The development mailbox is opt-in and stores local test messages with usable links. SMTP is configured independently. Request limits are process-local. Deployments with multiple replicas need shared limits and durable email delivery before production use.


## Phase 5 ballot integrity and privacy

Voting holds a shared poll-row lock. Closing, editing and publishing use exclusive locks. The database enforces one participation row per voter and poll. The participation insert, ballot and option inserts commit together. On a concurrent duplicate, the service checks the committed participation in a new transaction before returning the original receipt or a conflict. A keyed digest distinguishes payloads without storing their options on the participation row. Rotating the signing key invalidates old digest comparisons, while the receipt still remains available via history.

Anonymous ballots omit identity and have no link to a receipt in the schema. Privileged operators may infer links from transaction metadata, and aggregates from small groups may identify choices. This is application-level privacy for organizational voting. No cryptographic anonymity or governmental election certification is claimed. Vote requests are rate limited per authenticated account in each process. Audit and application logging omit ballot selections.


## Phase 6 elections

Election rows use shared ballot locks and exclusive organizer locks. Participation is unique per eligible account and election. Credential- and selection-free responses cover receipts, history and organizer audits. Eligible accounts can see private election content. The creator can review draft and closed results without receiving individual selections or voter submission times. Declared ties require an owner decision with an audit reason. Order by case-insensitive candidate name and ID for ballot display. Database operators can still correlate transaction data. The secret ballot design supplies application-level privacy for organizational use.

## Live updates, reports and organizer tools

Socket authorization reuses the REST result rules and checks the current JWT session. A message is scoped to one authorized result view. The event contains no totals, choices, identity or resource identifiers. CSV exports escape quotation marks and neutralize leading formula characters. Client-generated reports reuse the authorized aggregates. Invitation secrets are opaque, hashed on the server, and restricted to eligible accounts and a 48-hour window.

## Dependency review on 2026-12-12

The packaged-library audit used the OSV Maven API. Updated Jackson to 2.21.7, embedded Tomcat to 10.1.59, and Log4j to 2.25.5 within the existing Spring Boot 3.5 stack. [OSV batch query documentation](https://google.github.io/osv.dev/post-v1-querybatch/)

Spring Framework 6.2.19 remains subject to advisories covering HTML EscapedErrors rendering, server-sent event fragment rendering, and XSLT views. This application returns JSON REST responses, uses WebSocket refresh events, and has no server-rendered XSLT views. There was no public Spring Framework 6.2.20 BOM in Maven Central at verification time. [EscapedErrors advisory](https://github.com/advisories/GHSA-549f-4rpc-3rw9), [SSE advisory](https://github.com/advisories/GHSA-j9f9-w8pj-32f8), [XSLT advisory](https://github.com/advisories/GHSA-pc63-qcmh-9cmg)
