# Votely delivery checklist

Updated 2026-12-12. Phase numbers follow the latest end-to-end brief.

| Work | Evidence and open items |
| --- | --- |
| Phases 1–5 · Foundation, product UI, identity and polls | Earlier integration and browser evidence is in PROGRESS.md. Final backend regression suite passed on isolated MySQL. |
| Phase 6 · Elections | Four-position election integration passed on MySQL. Edge verified the organizer wizard, authorized results and voter election history. Candidate-photo upload, multi-seat scenarios and full browser walkthrough need additional coverage. |
| Phase 7 · Live analytics | Authenticated WebSocket, REST fallback, poll rating means and UTC participation filters, bars and area charts, position totals, turnout and winners implemented. Creator comparisons use authorized results. Result views include bars, an exclusive-choice donut, and a participation area chart. A longer multi-election comparison remains pending. |
| Phase 8 · Dashboards | Live account and activity data, eligible activities, saved polls, account status, creator grants, report review and audit view implemented. A platform-level content takedown policy is pending. |
| Phase 9 · Sharing and notices | Public links and locally generated QR codes. Account-bound invitations, inbox, notification preferences and scheduled in-app reminders implemented. SMTP voting notifications and fuller browser coverage are pending. |
| Phase 10 · Assistant and reports | Optional provider for draft suggestions, verified deterministic fallback, aggregate summaries and client-generated CSV/PDF. External provider verification and provider-backed result summaries are pending. |
| Phase 11 · Security and QA | Frontend audit, source check, MySQL regression suite, role checks and Edge smoke passed. Java dependency advisories and their scope are in SECURITY_PLAN.md. The full browser checklist and backup/restore drill remain. |
| Phase 12 · Release | Repository, documentation, screenshots, and CI are published. GitHub run status is reported separately from local evidence. |

The Windows launcher uses secure prompts. The main MySQL schema requires those local credentials. Local integration and Edge used the isolated MySQL instance on port 33306. Docker and a hosted demo remain unverified.
