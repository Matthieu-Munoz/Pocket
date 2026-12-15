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

## Future work

A team release requires a permissions matrix, per-actor history and delegation review. Billing needs independent purchase verification and reporting, separated from budget data. Support cases, feature flags, acquisition and opt-in client diagnostics each need their own data purpose and lifecycle. Keep those navigation entries hidden until they provide a working service.
