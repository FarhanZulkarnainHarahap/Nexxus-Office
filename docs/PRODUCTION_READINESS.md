# Production Readiness

_Last updated: 2026-11-27_

**Verdict: not ready for public production. Ready for a private, invited-user deployment once 9router is connected and the backup/restore drill passes.**

## Checklist

| Area | Item | Status |
|---|---|---|
| **Build** | API and web production builds | Pass |
| | Typecheck, lint, tests (44 API + 20 web) | Pass |
| | `npm audit --omit=dev` (high and above) | Pass (0 findings) |
| | CI workflow | Written; **not yet run** (no push) |
| **Config** | Env validation (fails fast; rejects example secrets in production) | Done |
| | Secrets only in server env files (mode 600); provider key never reaches the browser | Done |
| | `NEXT_PUBLIC_*` baked in at build time for the real origin | Documented |
| **Data** | Migrations (`prisma migrate deploy`, forward-only) | Done |
| | Backups (DB + files + checksums + retention) | Script done; **drill not run** |
| | Off-host backup copy | Owner to set up |
| **Security** | Auth, CSRF header, refresh rotation, rate limits, tenant isolation, upload validation | Done (see `SECURITY_AUDIT.md`) |
| | HTTPS, HSTS, security headers | Nginx template done; **not deployed** |
| | Password reset, email verification, MFA | **Missing** |
| | CSP, upload malware scan | **Missing** |
| | External security review | **Not done** |
| **Reliability** | Health and readiness endpoints | Done |
| | Graceful shutdown; orphaned-task recovery; dead-letter queue; task timeouts | Done |
| | systemd restart policies and memory limits | Template done |
| | Monitoring and alerting (uptime, queue depth, error rate) | **Missing.** `/ready` and `/system/queues` exist to poll. |
| **AI** | Provider abstraction (9router) with honest failure states | Done |
| | Live provider verified | **Done** (9router, capability probe, one real task) |
| | Token budget and delegation limits | Done |
| | Code execution sandbox | Not available (by design for now) |
| **Product** | All management pages | Done |
| | Distinct production characters | **Missing** (VRoid step for the owner) |
| | Real-GPU performance verified | **Not measured** |
| **Runtime** | Node version | 20 (EOL) locally and in images. **Upgrade to 22 LTS** (CI tests the API on 22). |

## Minimum steps for a private deployment

1. ~~Connect 9router and pass Test provider~~ (done).
2. Push to GitHub; CI is green, including `nginx -t`.
3. Upgrade images to Node 22 if CI passes on 22.
4. Do a backup → restore drill into a scratch database.
5. Deploy per `DEPLOYMENT.md` behind HTTPS with `ALLOW_REGISTRATION=false` (create accounts before switching it off, or via the seed).
6. Set up an off-host backup copy and an uptime check on `/api/v1/ready`.

## Additionally for public production

- Password reset, email verification and MFA.
- A Content-Security-Policy and upload malware scanning.
- An external security review.
- Monitoring and alerting.
- A real-GPU performance pass.
- An E2E suite in CI.
