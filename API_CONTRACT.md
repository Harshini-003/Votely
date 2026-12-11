# API contract

Draft contract for `/api/v1`. Use JSON and UTC ISO 8601 timestamps. IDs and cursors are opaque strings. Collections use `limit` (1–100, default 25) and `cursor`, returning `items` and `nextCursor`. Mutating draft requests require the version returned by the previous read via `If-Match`. Add an OpenAPI document alongside implementation.

| Method and path | Access and behavior |
| --- | --- |
| POST /auth/register, /auth/verify-email, /auth/login | Registration and verification use purpose-scoped tokens. Login returns access token and sets refresh cookie. |
| POST /auth/refresh, /auth/logout | Refresh cookie with CSRF protection. Rotate or revoke the session. |
| POST /auth/forgot-password, /auth/reset-password | Generic recovery responses. Valid one-time reset revokes sessions. |
| GET /health | Public API liveness check. Returns `{"status":"UP"}`. Actuator health independently checks MySQL in the database-backed profile. |
| GET /me | Authenticated identity and roles. |
| GET /contests, /contests/{id} | Public discovery and authorized private reads. Return window, format, options and allowed actions. |
| POST /contests, PATCH /contests/{id} | Creator or scoped election manager. Create and modify drafts, including options. |
| POST /contests/{id}/transitions | Owner or scoped election manager. Body includes action PUBLISH, OPEN, CLOSE, CANCEL or RELEASE_RESULTS. |
| POST /contests/{id}/invites, POST /invites/redeem | Manager issues invite and intended authenticated recipient redeems. |
| POST /contests/{id}/votes, GET /contests/{id}/me/receipt | Verified eligible voter submits a ballot or checks their own participation. |
| GET /contests/{id}/results, /contests/{id}/analytics | Viewers permitted by result policy. |
| POST /organizations, GET /organizations/{id} | Admin creates organization. Scoped members and authorized administrators read. |
| PUT /organizations/{id}/members/{userId}, PUT /contests/{id}/eligibility | Authorized manager updates membership or replaces the draft roster. |
| GET /notifications, PATCH /notifications/{id}, PUT /me/notification-preferences | Only the authenticated recipient manages their inbox and preferences. |
| POST /ai/poll-drafts, POST /contests/{id}/ai-summary | Creator or scoped manager. Summary requires released results and authorization. |
| POST /contests/{id}/reports, GET /reports/{id}, GET /reports/{id}/download | Managers request CSV or PDF. Check ownership, scope and current result access before status and download. |
| GET /admin/audit, GET /admin/accounts, PATCH /admin/accounts/{id} | Admin only. Return limited metadata and audit privileged changes. |

Use bearer access tokens for protected REST endpoints. Use 201 for synchronous creation, 202 for queued work and 204 for successful empty responses. For errors, return `application/problem+json` with `type`, `title`, `status`, `code`, `traceId` and optional field violations. Use 400 for malformed input, 401 for missing or invalid authentication, 403 for denied actions on visible resources, 404 for concealed resources, 409 for lifecycle or duplicate-vote conflicts, 412 for stale versions, 422 for invalid choices and 429 for rate limiting.

A ballot request uses `{"optionIds":["opt_1","opt_2"]}`. Order is significant for ranked voting and ignored for approval. A successful vote returns `{"contestId":"contest_1","participated":true}` with 201. Repeat votes return 409 with code `ALREADY_VOTED`. The receipt never includes choice details. Results return the format, total ballots, result version and permitted option counts or ranked rounds with exhaustion and outcome. Analytics follow the same visibility and suppression policy.

Use STOMP over `/ws`. Authenticate STOMP CONNECT with the access token and validate the browser origin. Authorize subscriptions to `/topic/contests/{id}/results`. The server sends contest ID and result version after commit. Block client publication, recheck permissions before delivery, and disconnect expired sessions. Reconnecting clients fetch the latest authorized REST snapshot.


## Phase 3 authentication implementation

Use GET /api/v1/auth/csrf to obtain the header token, then send it as X-CSRF-TOKEN with the matching cookie on auth POST requests. Login and refresh return accessToken, expiresIn and user and set a scoped HttpOnly refresh cookie. Logout and password reset return 204. Registration, resend and forgot-password return a generic 202 response. Email verification uses a single-use token in the JSON body. Profile data is available at GET /api/v1/users/me and editable via PATCH with name and theme. POST /api/v1/users/me/change-password requires the current password. GET /api/v1/users/me/sessions lists active sessions and POST /api/v1/users/me/sessions/sign-out-others revokes other families. POST /api/v1/admin/users/{id}/creator requires ADMIN.


## Phase 4 poll APIs

| Method and path | Access and behavior |
| --- | --- |
| GET /api/v1/categories | Public category list |
| GET /api/v1/polls | Public discovery of active and closed polls |
| GET /api/v1/polls/{id} | Read a visible poll. Owners can also see their own drafts and scheduled or archived polls. |
| POST /api/v1/polls | CREATOR creates a draft |
| PATCH /api/v1/polls/{id} | CREATOR owner updates a draft using its current revision |
| POST /api/v1/polls/{id}/publish, /close, /archive | CREATOR owner advances the lifecycle |
| DELETE /api/v1/polls/{id} | CREATOR owner deletes an unpublished draft |
| GET /api/v1/users/me/polls | CREATOR lists owned polls |
| POST /api/v1/polls/{id}/images | CREATOR owner uploads a multipart file on an image draft |
| GET /api/v1/polls/{id}/images/{key} | Same visibility checks as poll details |

Listings return items, total, page and pages. Use q, status, sort, page and size, plus category for discovery. Page indexes start at zero. Sort values are latest, closing and updated. Poll edits send the complete draft representation, including configuration and options. Stale revisions and transition conflicts use 409. Private or inaccessible resources use 404. Image uploads accept PNG/JPEG up to 5 MB and 3000 pixels per side. Only a public or authorized result is returned for image requests. Schedule timestamps are UTC ISO 8601.


## Phase 5 voting APIs

| Method and path | Access and behavior |
| --- | --- |
| POST /api/v1/polls/{id}/votes | Authenticated eligible account. Send Idempotency-Key as a UUID and optionIds as an array of stable option UUIDs. New submissions return 201 and exact retries return 200 with the same receipt. |
| GET /api/v1/polls/{id}/voting-status | Authenticated visible poll status, limits, the caller’s receipt and whether results are available. |
| GET /api/v1/users/me/voting-history | Own participation, with q, category, from, to, page and size filters. Dates are ISO timestamps with an exclusive end. |
| GET /api/v1/users/me/vote-receipts/{id} | Own receipt and submission timestamp. |
| GET /api/v1/polls/{id}/results | Authorized aggregate tallies under the poll’s result policy. |
| POST /api/v1/polls/{id}/publish-results | Creator owner releases manually controlled results after closure. |

Submissions that conflict with previous participation or the poll window return 409. Invalid selections return 422. Concealed polls and other users’ receipts return 404. A receipt contains no option IDs. No individual ballots are exposed through the API.


## Phase 6 election APIs

| Path under /api/v1 | Methods and behavior |
| --- | --- |
| /elections | GET public discovery with q, category, status and page. POST creates a creator-owned draft. |
| /elections/{id} | GET visible details. PATCH updates a draft with its current revision. |
| /elections/{id}/positions | GET visible definitions. POST adds a draft position. PUT replaces draft positions with revision control. |
| /elections/{id}/nominations | POST submits. GET returns owner reviews or the caller’s applications. PATCH an application and POST its withdraw, approve or reject action. |
| /elections/{id}/candidates | GET approved candidates or a specific approved profile. |
| /elections/{id}/cover | GET visible cover. POST uploads a cover for an owned draft. |
| /elections/{id}/nominations/{nominationId}/photo | POST uploads a photograph for the caller’s pending nomination. |
| /elections/{id}/candidates/{id}/photo | GET an authorized candidate photograph. |
| /elections/{id}/eligible-voters | GET or POST owner roster. DELETE removes an entry before freeze. POST to /import with multipart CSV and preview flag. |
| /elections/{id}/ballot, /voting-status | GET authorized ballot and personal receipt status. |
| /elections/{id}/ballots | POST requires Idempotency-Key UUID and positions containing positionId and candidateIds. Returns 201 on commit or 200 for a matching retry. |
| /elections/{id}/publish, /freeze, /close, /cancel, /archive | POST owner lifecycle operations. Cancellation requires a reason. |
| /elections/{id}/results, /publish-results | GET authorized aggregates and POST owner release. |
| /elections/{id}/positions/{positionId}/resolve-tie | POST owner decision with candidateIds and a reason. |
| /users/me/elections, /users/me/election-history | GET personal management list and own participation receipts. |

Ballots include every position. An empty candidateIds array is an abstention when that position’s minimum is zero. Candidate percentages use valid ballots as the denominator. Multiple selections can therefore sum beyond 100%.

## Live results, workspaces and sharing

| Method | Path under /api/v1 | Access |
| --- | --- | --- |
| GET | /polls/{id}/results?from=&to= | Existing result policy. UTC participation window capped at 90 days. |
| GET | /users/me/voter-workspace | Signed-in user. Eligible and saved activities are scoped to the account. |
| GET, PUT, DELETE | /users/me/saved-polls/{id} | Signed-in user with poll visibility for reads and saves. |
| GET | /users/me/notifications | Signed-in user. Returns the latest inbox, unread count and preferences. |
| PUT | /users/me/notifications/{id}/read | Notification owner. |
| PUT | /users/me/notifications/read-all and /preferences | Signed-in user. |
| GET, POST | /users/me/invitations | Organizer of the private poll or election. |
| DELETE | /users/me/invitations/{id} | Invitation creator. |
| POST | /users/me/invitations/claim | Invited voter. Requires a valid unexpired token and current eligibility. |
| POST | /users/me/content-reports | Signed-in user with resource access. |
| GET | /admin/overview, /admin/users, /admin/audit, /admin/content-reports | Administrator. |
| PUT | /admin/users/{id}/status and /admin/content-reports/{id} | Administrator. Account restrictions apply. |
| POST | /assistant/poll-draft | Creator. Source distinguishes provider and template suggestions. |

WebSocket clients connect to /ws/results and send one JSON message with type (poll or election), id, and token. The server emits refresh text after validating permissions. A client must fetch result values separately.
