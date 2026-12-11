# Progress

## 2026-12-01 · Planning complete

Created the nine planning documents and defined 12 implementation phases. At the end of planning, Phase 1 awaited the user's instruction and the workspace contained only planning documents.

| Area | Evidence |
| --- | --- |
| Workspace | PowerShell confirmed `C:\Users\Harshini TS\Votely`. .NET directory enumeration found no entries before document creation. |
| Windows and VS Code | Windows 11 build 26300. `code.cmd --version` returned 1.139.1 x64 and emitted a Crashpad access-denied message. Editor launch was not tested. |
| Frontend tooling | `node --version` returned 24.14.0 and `npm.cmd --version` returned 11.9.0. |
| Java | `java -version` and `javac -version` returned 25.0.2. A temporary program compiled with `javac --release 21`, produced class-file major version 65, and ran on Java 25. A Java 21 runtime check and the application build remain pending. |
| Maven | `mvn.cmd --version` reported Maven 3.9.12 with JDK 25.0.2 and emitted an access-denied message. Wrapper and project build remain pending. |
| Git | `git --version` returned 2.52.0.windows.1. Git status and root discovery failed because Git could not change to the parent directory. Repository status remains unverified. |
| MySQL | `Get-Service MySQL80` reported Running. MySQL client binary reports 8.0.45, and `Test-NetConnection localhost -Port 3306` succeeded. Workbench binary reports 8.0.46. Authenticated server version, app account grants and persistence remain pending. |
| Docker | `where.exe docker` did not find Docker on PATH. Docker configuration is deferred. |

For each phase, append the date, deliverables, commands and results, fixes, and pending checks. Keep this log free of secrets or real voter data.

## 2026-12-01 · Phase 1 foundation

- Created the React and TypeScript workspace under frontend with the welcome route, theme switching, accessible UI primitives, Vite proxy, and a development connection indicator driven by the health response. Configured Tailwind, React Router, Motion, Lucide, Recharts, Axios, TanStack Query, React Hook Form, Zod, Sonner, ESLint, Prettier, Vitest and Testing Library.
- Created the Java workspace under backend with the official Maven Wrapper, modular packages, Spring Security, Actuator, global problem responses, and a Flyway baseline. Local development and preview use port 8081 because a separate process is listening on 8080.
- Created README.md, the environment templates and .gitignore. Updated the design tokens and health contract. The normal backend reads dedicated runtime and migration credentials from process environment variables. The explicit loopback preview profile serves health without database dependencies.
- Selected exact frontend versions are in frontend/package-lock.json. Main versions are React 19.2.9, Vite 8.4.0, TypeScript 5.9.3, Tailwind 4.3.5 and Vitest 4.1.12. The backend uses Spring Boot 3.5.16, Flyway 11.7.2, MySQL Connector/J 9.7.0, Wrapper 3.3.4 and Maven 3.9.12. The compiler targets Java release 21 on JDK 25.0.2.
- MySQL80 is running and localhost:3306 is reachable. Dedicated account login, a database-backed application start, and first-run and restart migration checks require local account setup. See README.md for Workbench SQL and password prompts.
- Repository discovery with a workspace-scoped parent search returned no Git repository. Source scan found only environment templates and no private-key, token or credential-bearing JDBC URL signatures. No commits were created.

| Check | Result |
| --- | --- |
| Frontend dependency reproducibility | `npm.cmd ci --prefer-offline --no-audit --no-fund --cache ..\.npm-cache` installed 342 packages from the lockfile. |
| Frontend static checks | `npm.cmd run format:check`, `npm.cmd run lint` and `npm.cmd run typecheck` passed. |
| Frontend tests and bundle | `npm.cmd test` passed two tests. `npm.cmd run build` produced the production bundle. The development health panel is loaded only in development. |
| Backend build and tests | `mvnw.cmd -B -ntp -o -Dmaven.repo.local=../.mvn-cache verify` succeeded using JDK 25.0.2. Two backend tests passed and the application class file was major version 65 (Java 21). Mockito emitted a dynamic-agent warning. |
| Live HTTP | Vite home returned 200. Votely API and Actuator health on port 8081 returned 200 with UP. The Vite proxy returned 200 with UP. The protected polls path returned 401 directly and through Vite. |
| Browser preview | Headless Edge rendered the welcome route at 390px without horizontal overflow, displayed Backend connected, persisted the theme toggle and reported no runtime exceptions. |
| MySQL and Flyway | TCP reachability verified. Authenticated connection and migration verification pending dedicated credentials configured locally. |
| PowerShell launcher | The README startup command with -Preview launched Spring Boot through Maven Wrapper and returned HTTP 200 with UP on temporary verification port 8082. |

## 2026-12-01 · Phase 2 public site and interface previews

- Replaced the temporary welcome screen with a responsive landing page, original SVG mark, theme controls, feature roadmap, workflow, poll discovery, analytics, FAQ, about section, and footer with privacy and terms drafts.
- Added the Explore page, four account forms, and user, creator, and admin workspace previews. Forms validate locally. Sample ballots and creator drafts are held in React state. Admin actions and account sessions are pending.
- Added shared ballot, poll card, chart, reveal and navigation components. Motion and CSS cover entrance transitions, hover and press feedback, menus, accordions, dialogs, counters, bars, confetti and reduced-motion preferences.
- Updated DESIGN_SYSTEM.md, README.md and PROJECT_PLAN.md to reflect the design and move identity to Phase 3. Existing backend configuration and dependencies were preserved. The development health indicator still checks Spring Boot on port 8081 through the Vite proxy.
- Pending integrations include identity and role authorization, poll APIs and persistence, eligibility, live results, analytics and notifications. The legal pages are drafts. The Phase 1 authenticated database and migration checks remain pending local setup.

| Check | Result |
| --- | --- |
| Phase 1 baseline | Ran the existing Vite production build before changing the frontend. It completed successfully. |
| Final frontend checks | npm run format:check, npm run lint, npm run typecheck, npm test and npm run build passed. Four Vitest tests passed. |
| Browser layout | Headless Edge rendered all 11 requested routes at 360, 768, 1024 and 1440 pixels with no horizontal overflow. Reviewed screenshots of the hero, account form and workspace, and inspected the chart tooltip in Edge. |
| Browser interactions | Verified sample vote and reset, filter/search/sort, keyboard focus, mobile menu, FAQ, section navigation, theme persistence, reduced motion, modal focus restoration, form errors, workspace controls, creator draft, chart hover tooltip and Vite health proxy. Fixed a duplicate header found during client navigation and confirmed one header remains. |
| Bundle | Routes, poll discovery and analytics are split into separate chunks. The main JavaScript chunk is approximately 478 kB minified and 151 kB gzip. |

## 2026-12-01 · Phase 3 authentication and MySQL

- Resumed the existing V2 migrations, Spring authentication, account pages and route guards. Fixed a Java Profile type collision, Web Locks typing, stale frontend tests, a timezone-dependent expiry fixture and preview health when SMTP is unset. Added focused frontend tests for roles, restoration and logout.
- Added environment-aware PowerShell launch prompts, an opt-in local mailbox, and operator provisioning guidance. Updated the API, schema, security and test documentation. The workspace has no Git metadata, so inspection used the source files and build outputs.
- Maven Wrapper verify passed 11 tests on JDK 25 with Java release 21 using MySQL 8.0.45 on an isolated loopback instance. V1 and V2 applied and validated, and the suite covered concurrent registration, BCrypt, verification, password recovery, replay, role restrictions and revocation.
- Started the backend on 8081 through start-dev.ps1 -LocalMail and the frontend on 5173. Edge at 390px verified registration, local mailbox verification, sign-in, reload, voter denial on the admin page, profile editing, password change, sign-in with the new password, logout and protected-route redirect. A MySQL query confirmed the verified synthetic browser account had a BCrypt hash.
- Remaining environment checks are authenticated startup on the user-managed votely schema at port 3306 and actual SMTP delivery. Neither was configured in this session. The legal pages remain drafts, and polling screens retain sample data.

| Final check | Result |
| --- | --- |
| Frontend | npm.cmd run format:check, npm.cmd run lint, npm.cmd run typecheck, npm.cmd test -- --maxWorkers=1, and npm.cmd run build passed. Eight tests passed. The parallel test run timed out under concurrent verification load. The production build emitted a 543 kB entry chunk warning. |
| Default database | Maven Wrapper verify passed all 11 tests on in-memory H2. |
| MySQL | Maven Wrapper verify with VOTELY_TEST_DB_URL passed all 11 tests against a dedicated MySQL 8.0.45 test schema. The browser schema independently showed both successful migrations and the expected seven authentication tables. |

## 2026-12-01 · Phase 4 prerequisite check

- Reviewed planning documents, authentication endpoints and tests, and Flyway V1/V2. No Git repository is present in the workspace.
- MySQL TCP check at localhost:3306 passed. Phase 3's isolated MySQL and Edge verification is recorded above. The user-managed votely schema still needs authenticated verification. The current session has no configured runtime or migration credentials for that schema.
- Phase 4 implementation is on hold at the database prerequisite. See the README Windows launch instructions to enter credentials locally. No Phase 4 migrations or application changes were made.

- Verification confirmed on 2026-12-02. Maven Wrapper clean verify passed all 11 backend tests on the default H2 path. The initial sandboxed run failed reading a cached Micrometer JAR. The clean retry completed with BUILD SUCCESS.

## 2026-12-02 · Phase 4 checkpoints
- 4A: Added V3 poll, category, option, settings, eligibility and image metadata tables plus JPA entities and repositories. Earlier migrations are untouched.
- 4B: Added creator and ownership checks, draft revision tracking, public discovery, private eligibility, image decoding and lifecycle transitions. Compilation and integration checks pending.
- 4C: Added five-step creator wizard, keyboard and drag reordering, draft autosave, image selection, scheduling and live ballot preview.
- 4D: Connected Explore and poll details to backend APIs, including pagination, categories and status filters.
- 4E: Added creator My Polls, status totals, grid/table modes and confirmed lifecycle actions.

- 4F: Frontend formatting, lint, TypeScript, production build and 9 tests passed (npm.cmd test -- --maxWorkers=1). Vite reported an approximately 545 kB entry chunk warning.
- 4F: Maven Wrapper clean verify with VOTELY_TEST_DB_URL passed all 12 tests on isolated MySQL 8.0.45. Tests covered Phase 3 authentication plus owner-only updates, draft revisions, private eligibility, scheduled visibility, publication, close/archive, image rejection and authenticated image retrieval. Flyway V3 applied in test and browser schemas. A previous packaging run hit a Windows JAR lock. Releasing the server process and rebuilding resolved it.
- Local configuration: The user-managed schema on port 3306 still requires its local credentials and JWT key. Verification uses isolated schemas. The normal startup instructions remain in README.md.

- 4F: Edge completed real registration and local email verification, then authenticated a synthetic creator against the isolated MySQL browser schema. Verified manual draft save, debounced autosave, publication, details, public search, and My Polls. Checked for horizontal overflow on details, Explore and My Polls at 390px, with creation exercised at 1200px.

## 2026-12-02 · Phase 5 checkpoints
- 5A: Added V4 ballot, selection and participation schema with unique poll/voter and receipt constraints, composite poll/option keys, and anonymous voting settings. Prior migrations remain intact.
- 5B/5C: Implemented authenticated voting status and submission, shared/exclusive lifecycle coordination, atomic ballot writes, per-voter rate limits, database-enforced duplicate prevention and idempotent receipt recovery.
- 5D/5E: Connected poll details to voting, added creator privacy and minimum-selection controls, voting confirmation and history, owner-scoped receipts and policy-gated aggregate results.

- 5F: Edge ran on Vite 5173 and Spring Boot 8081 backed by isolated MySQL 8.0.45. Registered and verified synthetic accounts, created and published a private poll, voted from two eligible accounts, checked distinct receipts and verified persistence after reload and a fresh login. Verified history, a 390px receipt layout, rejection after closing, concealment from guests, and denial of another voter’s receipt. The database contained exactly two anonymous ballots.
- Local configuration: The user-managed votely schema on 3306 remains unverified because this session has no local runtime credentials. The existing launcher prompts for credentials without echoing passwords.

- 5F: Maven Wrapper clean verify with VOTELY_TEST_DB_URL passed all 14 backend tests. Flyway validated V1–V4 on MySQL 8.0.45. This includes the Phase 3/4 regression suite, all five poll types, same-voter and distinct-voter races, close-versus-submit, idempotency, receipt ownership and hidden results. A simulated failure at the selection insert rolled back the actual MySQL participation and ballot inserts.
- 5F: npm formatting, lint, TypeScript, production build, and npm.cmd test -- --maxWorkers=1 passed. All 14 tests passed. Vite reported an approximately 546 kB entry bundle warning.

## Phase 6 checkpoint
- 6A: Added V5 election schema, JPA election and lock-aware repository.
- 6B–6D: Added election drafting, positions and lifecycle, nominations and owner review, and voter roster management with CSV preview.
- 6F–6G: Added transactional multi-position secret ballots, idempotent receipts, aggregate plurality results and audited tie decisions. Build and workflow verification pending.
- 6E: Connected election discovery, detail, 7-step organizer editor, nomination and voter management, multi-position ballot and results views. Verification pending.

## 2026-12-12 · End-to-end completion checkpoint

- Phase 6: Fixed dependency access through Spring's transaction proxies. Creator edits now use the backend roster freeze state. Maven Wrapper clean verify passed 15 tests on isolated MySQL 8.0.45, including four-position ballots, roster import, nomination approvals, concurrent duplicate retries, result concealment, tie resolution, and private receipt history. The real browser workflow is still due.
- Phase 7: Added authenticated WebSocket refresh events with current visibility checks, REST fallback, poll rating averages, private turnout, and bounded daily participation. The clean isolated MySQL build passed 17 tests, including two socket subscription tests, after correcting a poll results regression.
- Phase 8: Replaced workspace sample statistics with persisted data. Added admin user search, account status changes, session revocation, audit view, and Flyway V8. The isolated database applied V7 and V8. Dedicated admin workflow tests and browser verification are pending.
- Phase 9: Added persistent notification APIs and scheduled delivery, 48-hour account-bound private invitations, public QR links, and dashboard inbox. Migrations V9 and V10 and the integrated workflows are pending verification.
- Frontend checkpoint: npm.cmd run format:check, npm.cmd run lint, npm.cmd run build, and npm.cmd test -- --maxWorkers=1 passed 15 tests before the invitation, inbox, and report UI changes. The build measured a 547.71 kB entry chunk before the final performance work.
- Release prep: Added a PowerShell startup launcher and CI workflow. PowerShell parsing passed. Main MySQL TCP 3306 responded, but credentials were unavailable in this session. Gh CLI confirmed the Harshini-003 account when run with network access.

## 2026-12-12 · Release verification

- Backend: Maven Wrapper clean verify passed all 18 tests on Java 21.0.8 with H2 and all 18 tests on JDK 25.0.2 with isolated MySQL 8.0.45. Flyway applied V11 and V12 on the isolated schema, ending at V12. Tests include the election ballot concurrency scenario, scoped reports, invitation ownership and replay, account suspension, and saved polls.
- Frontend: npm.cmd run format:check, npm.cmd run lint, npm.cmd run build, and npm.cmd test -- --maxWorkers=1 passed. All 17 tests passed. The entry JavaScript chunk is 232.68 kB (75.56 kB gzip), with 188.94 kB React and 132.04 kB Motion shared chunks. No build chunk exceeded the 500 kB warning limit. npm.cmd audit --audit-level=high reported zero vulnerabilities.
- Edge: verified the landing page, real sign-in for all roles, admin database health, creator election wizard, authorized WebSocket connection on an election results page, and voter history at 390px. The same synthetic election remained available after the application restart. Screenshots are in docs/screenshots.
- Release assets: workflow YAML and PowerShell syntax parsed. Publication candidate paths were checked against cache and secret exclusion rules and common credential signatures.
- Remaining: Main MySQL credentials were unavailable. Live provider and SMTP delivery, full browser coverage of every action, an automated Java dependency audit, and the Docker daemon remain unverified. Some requested analytics and notification capabilities are narrower than the full brief, as listed in TASKS.md.

- Release follow-up: Verified the PowerShell launcher on isolated MySQL with both endpoints available. Edge downloaded CSV with the expected aggregate header and PDF with a valid file signature. The demo seed script passed all 14 fixture tests against the isolated schema.
- GitHub: Initial CI run 48850990026 passed frontend, Java 21, Java 25, and isolated MySQL jobs. The dependency review is configured for pull requests.

- Security follow-up: Updated Jackson, Tomcat, and Log4j to their available patched versions. Re-audited all 80 packaged Maven coordinates against OSV. Only three Spring Framework 6.2.19 advisories remain, each involving server-side rendering components unused by Votely. Details are recorded in SECURITY_PLAN.md.
- The patched backend passed 18 tests on Java 21 and 18 on JDK 25 with isolated MySQL. Creator poll comparison and the exclusive-choice donut are included in the release build.
- Final Edge smoke also verified the creator poll comparison, published result chart, local QR generation, CSV/PDF downloads, and authenticated election WebSocket on the patched build. The production entry chunk measured 232.69 kB (75.57 kB gzip), and all 17 frontend tests passed.
