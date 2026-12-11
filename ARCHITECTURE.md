# Architecture

## Topology

Browser → React SPA → Spring Boot REST and WebSocket → MySQL. Use a same-origin reverse proxy in production and a Vite proxy in development for `/api` and `/ws`. Deploy one backend instance initially. A future multi-instance deployment needs shared event distribution and coordinated jobs before release.

Plan a modular monolith with identity, organizations, contests, voting, results, notifications, reporting, AI assistance and administration. Controllers validate request shapes, services enforce policies and transactions, and repositories handle persistence. Use explicit request and response DTOs to keep database entities and internal fields out of serialized responses.

## Dependency baseline

| Layer | Selected versions |
| --- | --- |
| Frontend | React and React DOM 19.2.9, Vite 8.4.0 with React plugin 6.3.0, TypeScript 5.9.3, Tailwind and its Vite plugin 4.3.5, Motion 12.43.0, Lucide React 0.577.0, Recharts 3.11.3 with react-is matching React |
| Backend | Spring Boot 3.5.16 baseline with Boot-managed Spring Security, Spring Data JPA, WebSocket, Flyway core and MySQL module, and MySQL Connector/J |
| Build and data | Node 24.14.0, npm 11.9.0, Java release 21, development JDK 25.0.2, Maven Wrapper targeting Maven 3.9.12, MySQL 8.0 |

Phase 1 pins the resolved frontend versions in package-lock.json and the Maven distribution in the Wrapper configuration. The local backend binds to 127.0.0.1:8081 in dev and preview, and Vite proxies requests to that address. Java 25 support is documented for Spring Boot 3.5.16. The local compiler and runtime probe is tracked separately in PROGRESS.md. [Spring Boot requirements](https://docs.spring.io/spring-boot/3.5/system-requirements.html) · [Vite 8 requirements](https://vite.dev/blog/announcing-vite8.html)

## Rules that span modules

- Model polls and elections as contests. Contest lifecycle is DRAFT → SCHEDULED or OPEN → CLOSED, with cancellation available before closure. The server checks voting windows using UTC and rejects votes at or after the closing instant even if a scheduled job runs late. Roster, options, format and policy are immutable after publish.
- Public polls are discoverable. Private polls require an accepted invitation or scoped membership. Voting always requires a verified account. Organization elections require frozen eligibility.
- Polls support LIVE or AFTER_CLOSE results. Elections default to AFTER_CLOSE, with an explicit release by the election manager after closure. Visibility rules apply to every aggregation, subscription and export. Cancelled contests suppress results.
- Approval means choosing distinct options up to the configured cap. Ranked choice uses instant runoff with a majority of continuing ballots, transfer and exhaustion. An unresolved tie at an elimination boundary or in the final round yields a tie outcome for review. No automatic winner is chosen in that case.
- Use MySQL as the source of truth. Commit participation, ballot, choices and any minimal result invalidation outbox record together. Clients fetch authorized aggregates over REST after an invalidation. Background workers use stable delivery keys and bounded retries for durable work.
- The AI integration accepts minimal creator-provided prompts or approved aggregates. Validate its outputs and require creator review before publishing. Reports use the same result projection as the dashboard.


## Phase 6 election boundaries

The election module shares Spring Security, account IDs, validated image storage and the shared-lock ballot pattern with polls. It uses a separate aggregate because a single election receipt can cover multiple positions. Nominations have an owner approval workflow. Publishing fixes position definitions. The organizer explicitly freezes the approved candidate list and roster before voting opens. The scheduler advances published windows, and each sensitive operation checks the current time under its election lock.

## Live results and workspaces

The browser subscribes to /ws/results using a JWT in the first frame. The socket accepts only the configured frontend origin, validates resource visibility before subscribing, and checks the session and result policy before sending a refresh event. The refresh contains no identifiers or result values. Results views then refetch an authorized REST endpoint. The live hub is in-process and does not fan out across instances.

Admin, voter workspace, and creator views call scoped APIs. Notifications and invitations are persisted. Optional draft assistance has explicit configuration and a deterministic response when the provider cannot respond.
