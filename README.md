# Votely — Every Voice Matters

Votely is a full-stack voting workspace for student councils, clubs, and other organizations. It brings poll creation, voter eligibility, multi-position secret ballots, results, and auditable decisions into one application.

- **Voter:** Discover polls and elections, save polls, vote when eligible, and retrieve private receipts.
- **Creator:** Publish five poll formats, organize multi-position elections, review nominations, import an eligible voter roster, and publish results.
- **Administrator:** Inspect platform health, search accounts, grant creator access, suspend accounts, and review content reports and security activity.

React, TypeScript, Vite, Tailwind, Motion, and Recharts power the browser. Spring Boot, Spring Security, JWT, JPA, JDBC, Flyway, and MySQL power the backend.

![Votely landing page](docs/screenshots/landing.png)

[Organizer wizard](docs/screenshots/election-wizard.png) · [Election results](docs/screenshots/election-results.png) · [Administration](docs/screenshots/administration.png) · [Mobile election history](docs/screenshots/mobile-election-history.png)

## Architecture

```mermaid
flowchart LR
    Browser["React browser"] -->|REST and JWT| Spring["Spring Boot API"]
    Browser <-->|Authorized refresh events| WS["WebSocket handler"]
    WS -->|Check current visibility| Spring
    Spring -->|JPA and transactional SQL| DB[("MySQL")]
    Flyway -->|Versioned migrations| DB
    Spring -.->|Optional draft suggestions| Provider["Configured AI provider"]
```

Ballot submissions save participation and choices in one transaction. Unique database keys protect against a second committed ballot from the same voter. Secret election choices have no voter foreign key. Authorized result views fetch aggregates from REST when the socket sends a refresh event. Date filters apply to poll participation, and election results group counts by position.

[Architecture](ARCHITECTURE.md) · [Database design](DATABASE_DESIGN.md) · [API contract](API_CONTRACT.md) · [Security](SECURITY_PLAN.md) · [Tests](TEST_PLAN.md) · [Progress](PROGRESS.md) · [Delivery checklist](TASKS.md)

## Run on Windows

After configuring MySQL below, run this command from the project root in PowerShell.

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\start-votely.ps1 -LocalMail
```

Press Ctrl+C in the launcher window to stop its jobs. Use the following commands if you prefer separate terminals.

In the first PowerShell terminal, from the project root:

```powershell
Set-Location .\backend
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\start-dev.ps1
```

Append `-Preview` to the command for a loopback-only UI preview without MySQL. The execution policy flag applies to that PowerShell process. In preview the health checks confirm the backend process only.

In a second terminal, from the project root:

```powershell
Set-Location .\frontend
npm.cmd ci
npm.cmd run dev
```

Open [Votely](http://localhost:5173), [backend health](http://127.0.0.1:8081/api/v1/health), or [Actuator health](http://127.0.0.1:8081/actuator/health). The development screen checks the backend through the Vite proxy. For deployment, serve the frontend and proxy `/api` and `/ws` under the same origin.

## Configure local MySQL

Run the following in MySQL Workbench using a local account authorized to create databases and grant privileges. Confirm the server port with the first query. Replace the two distinct password placeholders locally before running the account statements. If an account already exists, keep its current password and review its grants before running any changes. The application uses dedicated accounts.

```sql
SELECT VERSION(), @@port;
CREATE DATABASE IF NOT EXISTS votely CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'votely_app'@'localhost' IDENTIFIED BY '<local runtime password>';
CREATE USER 'votely_migrate'@'localhost' IDENTIFIED BY '<local migration password>';
GRANT SELECT, INSERT, UPDATE, DELETE ON votely.* TO 'votely_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES ON votely.* TO 'votely_migrate'@'localhost';
```

The startup script prompts for both passwords without echoing them in PowerShell and passes them as process environment variables. Spring Boot reads the variables documented in [the environment template](.env.example). The template does not load automatically. For a manual launch, set the variables in the same PowerShell session used to run Maven. Flyway manages its history table and records a baseline migration. Actuator checks database health in the normal profile.

To verify the dedicated runtime account from PowerShell, use the installed MySQL client. The bare `--password` option prompts locally.

```powershell
& 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe' --host=localhost --port=3306 --user=votely_app --password --database=votely --execute='SELECT CURRENT_USER(), VERSION(), @@port;'
```

## Run checks

```powershell
Set-Location .\frontend
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
Set-Location ..\backend
.\mvnw.cmd verify
```

Backend verification runs preview health tests and authentication integration tests. The authentication suite defaults to in-memory H2. Set VOTELY_TEST_DB_URL to a dedicated MySQL schema ending in _test and set the runtime and migration account variables to run the same suite against MySQL. The tests create synthetic accounts. Verify your local application separately by checking Actuator and reviewing Flyway history after two starts. Expect successful versions 1 through 12.

```sql
SELECT installed_rank, version, description, success
FROM votely.flyway_schema_history
ORDER BY installed_rank;
```

## Authentication configuration

Configure the MySQL accounts above, then generate a signing key once and store it securely for reuse between restarts. Run this in your local PowerShell when creating the key.

```powershell
$bytes = New-Object byte[] 32
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
$env:JWT_SIGNING_KEY = [Convert]::ToBase64String($bytes)
```

The launcher uses process variables supplied ahead of time and prompts privately for missing credentials. To use a local mailbox, run the following from the workspace root.

```powershell
Set-Location .\backend
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\start-dev.ps1 -LocalMail
```

Open [registration](http://localhost:5173/register). Use a test email, then open the latest message in backend/.votely-mail in your editor and follow the verification link. The outbox contains usable links, so keep it private and clear test messages when finished. For SMTP delivery, set SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD and SMTP_FROM before starting. Use an HTTPS FRONTEND_URL for production. Development cookies allow loopback HTTP.

The first administrator can be provisioned by a database operator after independently confirming the verified user identity. Use the specific account ID in a controlled SQL session.

```sql
INSERT INTO votely.user_roles (user_id, role_name)
SELECT id, 'ADMIN' FROM votely.users
WHERE id = '<confirmed UUID>' AND status = 'ACTIVE' AND email_verified = TRUE;
```

Administrators can grant CREATOR through the protected API. Keep an operator audit record of manual administrator grants. Public registration always assigns VOTER.


## Poll management

Start Votely with the existing two PowerShell commands above. The normal backend applies Flyway V3 and uses the authenticated database. After an administrator grants CREATOR, sign in and open http://localhost:5173/my-polls or http://localhost:5173/polls/new. Public discovery is at http://localhost:5173/explore. Use verified registered emails when adding eligible voters to a private poll.

Set POLL_IMAGE_DIRECTORY to a writable private folder to override backend/.votely-poll-images. Store this folder alongside database backups because poll image metadata refers to those files. Poll details show voting controls for eligible accounts.


## Vote and review participation

Start the backend and frontend using the PowerShell commands above. Flyway applies V4. Sign in with a verified account, open an active poll, and confirm a selection. View your receipts at http://localhost:5173/voting-history. Private polls require an explicit eligibility entry. Results follow the creator’s chosen policy. VOTE_REQUESTS_PER_MINUTE can override the process-local limit of 30 attempts per account. Votely is intended for organizational voting.


## Elections

Flyway V5 and V6 add organizational elections and image metadata. Use the Windows launch commands above. Open http://localhost:5173/elections for discovery or http://localhost:5173/my-elections as a creator. Save a draft before managing the eligible voter roster and cover. CSV imports use a single email column with a header and at most 1,000 rows. After nominations close, finalize approvals and freeze the ballot and roster. Voting opens according to the schedule. Publish results after closing and recording any winning-seat tie decision. Candidate and cover images use the existing private POLL_IMAGE_DIRECTORY store.

## Deployment

Build the browser with `npm ci` and `npm run build` from `frontend`. Build the backend with the Maven Wrapper `verify` command from `backend` and run the packaged JAR with Java 21 or later. Set the required environment variables and keep MySQL private. Serve the frontend build and reverse proxy `/api` and `/ws` to the backend under one HTTPS origin, with SPA fallback to `index.html`. Set `FRONTEND_URL` to that origin and keep the development mail and preview profiles disabled.

Configure `VOTELY_AI_ENDPOINT`, `VOTELY_AI_API_KEY`, and `VOTELY_AI_MODEL` for optional poll draft assistance. The endpoint accepts an HTTPS chat-completion request. When the provider is unavailable, Votely labels its deterministic suggestion as a template. The provider receives the topic the creator enters. Result data and voter records stay in Votely.

## Scope and limitations

- Votely serves organizational, education, and community voting. It provides no government-election certification or cryptographic anonymity guarantee. Database and infrastructure operators may infer participation through timing and operational records.
- Election organizers can inspect aggregates after voting closes to resolve ties and authorize publication. Other viewers need authorized publication and access to the election.
- Invitations are short-lived links for eligible accounts already on a private roster. Revoking a link invalidates its token. Roster access is managed separately.
- The admin report queue records review decisions. A platform-wide content takedown policy is pending.
- The development mailbox supports account verification and recovery. Voting notifications are delivered in-app. SMTP delivery of voting notifications is pending.
- PDF exports use a limited built-in font. CSV preserves all Unicode text.
- Integration tests use an isolated MySQL schema. Main-schema credentials, a hosted deployment, and an external AI provider require their corresponding configuration.

## Portfolio summary

Built Votely, a full-stack organizational voting platform with transactional ballots, Spring Security authorization, private election workflows, live aggregate updates, and role-based React workspaces.

## Local demonstration data

To generate fictional accounts, polls, and a four-position election with published results, provision an isolated MySQL database named `votely_demo_test`. Set `VOTELY_TEST_DB_URL` and the dedicated account variables in the same terminal, then run `./seed-votely-demo.ps1` from the project root. Run it before starting the app or another Maven build. It runs the existing MySQL integration fixtures and adds records with unique identifiers on each run. Use only this isolated schema when demonstrating the fixture accounts.
