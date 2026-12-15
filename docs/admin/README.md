# Pocket Admin

A private, French-language console for the operator of [Pocket](https://pocket-app.fr). The production target is [admin.pocket-app.fr](https://admin.pocket-app.fr). Deployment needs both an Access application and an independently enrolled passkey.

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
