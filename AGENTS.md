# VOTELY workspace instructions

VOTELY — Every Voice Matters is an organizational voting and polling product. Read [the roadmap](PROJECT_PLAN.md) and [progress log](PROGRESS.md) before changing code. Implement only the phase the user requests.

1. Inspect existing files and applicable instructions. Check current behavior before changing it.
2. Implement the requested deliverables through their normal entry points. Reuse existing code and keep changes scoped to the phase.
3. Run the relevant checks in [TEST_PLAN.md](TEST_PLAN.md). Diagnose failures, fix them within scope, and rerun. Record skipped checks and their reasons.
4. Update PROGRESS.md with the date, deliverables, exact commands, outcomes, and open items. Report only what the evidence supports and explain it in beginner-friendly English.

Use PowerShell on Windows, `npm.cmd` and the checked-in `mvnw.cmd` once available. Build Java with release 21 and verify on JDK 25 and Java 21 as described in the test plan. Do not install system software, change system settings, or modify unrelated files without user approval. Docker is deferred.

Use dedicated non-root MySQL accounts and environment variables for configuration. Keep secrets, real voter data, and ballot choices out of source, logs, fixtures, and progress reports. Protect tenant boundaries and ballot privacy at every entry point. Use new Flyway migrations for schema changes once a migration has been applied to a shared environment.
