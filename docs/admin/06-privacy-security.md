# Privacy and security

The dashboard displays Google account name and email, internal identifiers, user and device lifecycle dates, reported platform/version, session timing, storage totals and relay progress. It does not receive session tokens, device labels, public device keys, identity subjects, encrypted rows, pairing payloads, recovery words or any legacy financial fields.

Use the diagnostic copy action for support. Keep the clipboard private. Administrative records retain a reason category rather than free-form personal details. Account purges remove the user reference. Maintenance trims the administrative journal after six months. The separate deletion journal prevents restoration of purged accounts. Aggregate counts survive user deletion.

Restrict approval addresses to active invitations and review periodically. Remove obsolete addresses. Review the consumer privacy notice before public launch. Assess any new purpose or third-party integration separately. See [CNIL minimisation](https://www.cnil.fr/fr/definition/minimisation) and [operational logging](https://www.cnil.fr/fr/securite-tracer-les-operations).

The web interface sends a host-only secure HttpOnly cookie. The API requires the exact admin origin for JSON writes. It never trusts a Pocket membership or an unsigned email header. The issuer, audience, owner, signing key and expiry are checked separately from passkey verification. Dashboard data is returned with private no-store caching. WebAuthn actions are bound to a specific operation and session.

In an incident, remove the admin route first, revoke Access and dashboard sessions, review the audit history and only restore the route after the cause has been resolved. Never remove the public web or legacy route to disable administration.
