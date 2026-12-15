# Architecture

Chrome connects to Cloudflare Access, then the existing vps-main tunnel reaches a loopback-only container. Next.js serves the locked interface and same-origin API. Every API request validates the signed Access assertion and owner identity. Private handlers require a separate WebAuthn-backed session.

The consumer web process retains its normal PostgreSQL connection. It consults the managed registration policy and suspension state within the sign-in transaction. The dashboard uses a dedicated PostgreSQL login with a fixed set of grants. It cannot query the underlying user, session or financial tables directly. The deployment operator runs the migrator, maintenance image and recovery commands separately.

The public health and Android release probes use fixed URLs, short timeouts and strict field selection. They never forward administrative credentials. A public health response establishes end-to-end availability. It does not expose per-connector tunnel status.

Failure of the dashboard process has no effect on existing client routes. Shared database availability remains a dependency. Deploy schema additions before dependent applications. Keep the current schema in place when rolling back the dashboard.

## Scaling decisions

Use cursor pagination for the user directory and audit history. Track database timings and the aggregate scan of sealed row sizes as volume grows. Move expensive global totals to scheduled summaries when needed. Split counters by time bucket before adding a reporting replica if the daily counter row becomes contentious. Keep future billing ingestion and entitlement changes in their own module.
