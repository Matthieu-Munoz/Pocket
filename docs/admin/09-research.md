# Sources and alternatives

## Interfaces

- [Stripe Dashboard search](https://docs.stripe.com/dashboard/search) informs direct account lookup and narrow filters.
- [Vercel Observability](https://vercel.com/docs/observability) illustrates the connection between deployments and service quality.
- [Metabase exploration](https://www.metabase.com/docs/latest/exploration-and-organization/exploration) illustrates drill-down. A separate BI tool could connect to approved aggregate views later. The custom UI keeps lifecycle operations and passkey prompts in one place.
- [Google Play statistics](https://support.google.com/googleplay/android-developer/answer/139628?hl=en) distinguish store distribution metrics from server observations.

## Engineering

- [Next.js data security](https://nextjs.org/docs/app/guides/data-security) recommends server-side access checks and minimal return values.
- [PostgreSQL 18 views](https://www.postgresql.org/docs/18/sql-createview.html) explains how view ownership and permissions interact. Use explicit SELECT grants for restricted views.
- [Prometheus instrumentation](https://prometheus.io/docs/practices/instrumentation/) motivates counting attempts and failures with bounded labels.
- [OWASP logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) informs the audit trail and omission of secrets and payloads.

## Product boundaries

Pocket's [local-first design](../superpowers/specs/2026-12-11-local-first-e2ee-design.md#9-what-the-server-keeps-account-metrics-and-what-still-leaks) defines the encrypted boundary. [CNIL audience measurement](https://www.cnil.fr/fr/mesurer-la-frequentation-de-vos-sites-web-et-de-vos-applications) describes the conditions for tracking exemptions. Never assume a future analytics SDK is exempt. Review the [Google Play data disclosure](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en) and [account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) before publishing.
