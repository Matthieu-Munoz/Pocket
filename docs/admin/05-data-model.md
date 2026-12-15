# Database and API

The Drizzle custom migration 0012 creates a private PostgreSQL schema. The separate grants script is required on each newly provisioned cluster. The dashboard login must have no privileged memberships. The migration owner owns the views and the narrowly scoped account function.

| Object                                                 | Purpose                                                                                          |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| policy, approvals                                      | Single registration policy, revision, operator-controlled public gate and normalized emails      |
| suspensions                                            | Persistent suspension independent of deletion                                                    |
| people, devices, connections, storage, purges, summary | Metadata projections and aggregate counts                                                        |
| account_command                                        | Validate the selected account and session, lock the user, change state and end affected sessions |
| credentials, challenges, enrollment, sessions          | Public keys, short-lived proofs, activation digest and server session digests                    |
| daily, counters, jobs                                  | Snapshots, bounded operational measurements and last job evidence                                |
| audit                                                  | Actor digest, server time, operation, reason code, outcome and nullable user reference           |

The signup transaction and registration edits share an advisory lock. Registration changes also check the loaded revision. A stale editor receives HTTP 409. Verified commands and successful audit entries commit together. Successful purges clear audit target references.

All paths below start with `/api/admin/` on the admin hostname.

| Method and path                     | Contract                                                                                 |
| ----------------------------------- | ---------------------------------------------------------------------------------------- |
| GET auth/state                      | After Access verification, expose enrollment and session state only                      |
| POST auth/begin, auth/finish        | Begin a login, enrollment or action assertion and consume its bound challenge            |
| POST auth/logout                    | Revoke the local session and clear its cookie                                            |
| GET or POST auth/keys               | List credential IDs and creation dates, authorize adding or removing a key               |
| GET overview, metrics               | Inclusive ISO dates in from and to                                                       |
| POST users                          | Search body with q, state and optional before cursor. Keep addresses out of browser URLs |
| GET users/{id}                      | Selected metadata and recent actions                                                     |
| POST users/{id}/actions             | Account operation, target, reason and passkey proof                                      |
| GET or POST registration, approvals | Read configuration or submit a confirmed change                                          |
| GET system, audit                   | Service probes or history with optional before cursor                                    |

Failures use 400 for malformed operations, 401 for a missing session, 403 for denied access, 404 for missing resources, 409 for conflicting changes and 503 for unavailable dependencies. Database errors are never sent to the browser.
