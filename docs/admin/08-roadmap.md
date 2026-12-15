# Release checklist

| Stage | Evidence required                                                                                      |
| ----- | ------------------------------------------------------------------------------------------------------ |
| A0    | Product, design, data flow, privacy and runbooks reviewed                                              |
| A0.1  | Owner-only Access policy saved, application audience recorded                                          |
| A1    | Separate Next build and non-root container, loopback binding verified                                  |
| A2    | Signed identity, first enrollment, second key, expiry and fresh action proof verified                  |
| A3    | Exact tunnel route, proxied DNS, browser challenge and public app regression checks                    |
| A4    | Account and session projections exclude protected fields, keyboard and small-screen navigation checked |
| A5    | Snapshots repeat safely, missing dates are visible and counts agree with the database                  |
| A6    | Test closed, invitation, gated public, capacity and returning-user behavior                            |
| A7    | Verify session termination, suspension, restoration, deletion request, cancellation and purge journal  |
| A8    | Check last backup, disk, current health, relay failures and scheduled jobs after a complete cycle      |
| A9    | Run local CI and Docker smoke tests, review production logs and record the actual deployed revisions   |

## Local release evidence · 15 December 2026

- Development revision `134d47e3` passed lint, type checks, the production Admin build and both Admin Playwright scenarios. A virtual authenticator exercised enrollment, login, action confirmation, suspension, restoration and an invitation using the restricted PostgreSQL role. Automated accessibility scans covered the lock screen, overview, account detail and registration controls. Real Dashlane enrollment remains a production check.
- The combined verification command encountered machine-load timeouts. Separate workspace test runs, Android bundle generation, schema checks and Docker checks completed. The consumer browser rerun had 180 passes, one skip and one failure counting animations on back navigation. That case passed three isolated reruns. Keep it under observation during the release check.
- The four development images were built from Git. A disposable Compose project verified provisioning, repeat seeding, denial without Access, consumer health after removing Admin and offline execution of the purge job. The database contained no live accounts. Verify real backup age, job completion and DNS after rollout.
- Server release revision `56003d90` passed consumer type checking, 32 targeted consumer tests and four Admin tests. Build the production images from the selected release revision. Do not mix the local verification tags with production images.

The [production deployment](10-domain-cloudflare.md) is complete. Remaining checks are owner PIN delivery, Dashlane registration, a fresh sign-in, read-only overview and directory access, a spare credential, and review of the first overnight maintenance cycle. Use synthetic data for lifecycle tests.

## Future work

A team release requires a permissions matrix, per-actor history and delegation review. Billing needs independent purchase verification and reporting, separated from budget data. Support cases, feature flags, acquisition and opt-in client diagnostics each need their own data purpose and lifecycle. Keep those navigation entries hidden until they provide a working service.
