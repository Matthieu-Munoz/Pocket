# Pocket Admin

A private, French-language console for the operator of [Pocket](https://pocket-app.fr). The production target is [admin.pocket-app.fr](https://admin.pocket-app.fr). Deployment needs both an Access application and an independently enrolled passkey.

## Delivery status · 15 December 2026

The nine dashboard sections, WebAuthn and Access checks, registration controls, lifecycle commands, daily reporting, deployment and recovery tools are implemented locally. The hostname is pending publication. No live Access policy, audience, DNS, tunnel route, database rollout, cron entry or owner passkey was created during local verification.

The development branch `codex/pocket-admin` starts at `43451b0e` and includes Android version reporting. The server release branch `codex/pocket-admin-release` starts at the observed VPS revision `d3e4c186` and keeps the existing Android build. Recheck the deployed revision and migration numbering before releasing. These branches carry the same migration. Apply it only once. Bring the Android change into a future mobile build through the development branch.

See [release evidence](08-roadmap.md) before publishing.

## Start here

| Question                       | Guide                                                                                                                 |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| What can I do?                 | [Product](01-product.md) · [Interface](02-design.md)                                                                  |
| What does a number mean?       | [Metrics](03-metrics.md)                                                                                              |
| How does it work?              | [Architecture](04-architecture.md) · [Data model](05-data-model.md)                                                   |
| What should stay private?      | [Privacy and security](06-privacy-security.md)                                                                        |
| How do I deploy or recover it? | [Operations](07-operations.md) · [Cloudflare](10-domain-cloudflare.md) · [Authentication](11-admin-authentication.md) |
| What is left?                  | [Roadmap](08-roadmap.md) · [Research](09-research.md)                                                                 |

## Local verification

From the repository root with Node 26, pnpm 12 and Docker, run the following.

```sh
pnpm install --frozen-lockfile
scripts/swarm/test-db.sh up
pnpm --filter @pocket/admin test
pnpm --filter @pocket/admin build
pnpm --filter @pocket/admin e2e
```

The browser tests use disposable databases, a virtual WebAuthn authenticator and a local test transport. They save desktop and mobile captures under the admin workspace's ignored test-results directory. The regular runtime refuses access without production settings and a valid signed identity. There is no local login switch.

The console is a separate build in this monorepo. The first release also needs a coordinated consumer deployment for account controls and relay counters. Later dashboard-only releases can ship independently.

## Release verification

Run the repository checks, then build the two separate admin targets from the same clean revision. Use a disposable local Docker engine for this procedure. The verification tags are local only.

```sh
TURBO_CONCURRENCY=2 VITEST_MAX_WORKERS=2 TURBO_ENV_MODE=loose E2E_WORKERS=2 pnpm verify --docker
git archive HEAD | docker build -f deploy/admin/Dockerfile -t pocket-admin:verify -
git archive HEAD | docker build --target admin-jobs -t pocket-admin-jobs:verify -
deploy/admin/smoke.sh
```

The smoke test uses a fresh Compose project, synthetic invitations and a temporary database. It checks repeat provisioning, unauthenticated API denial, consumer health after dashboard removal and deletion-journal replay while the consumer is offline. Verify the signed Cloudflare login and a physical or password-manager passkey separately on the protected hostname.
