# Domain and Cloudflare

## Baseline observed in Chrome

On 15 December 2026 the full pocket-app.fr zone had an active wildcard edge certificate and Always Use HTTPS. The healthy vps-main tunnel forwarded the root and pocket.matthieu-mnz.fr to port 3500. The www-only redirect used status 301 and preserved path and query. The admin hostname had no record. Zero Trust offered One-time PIN and the team domain matthieu.cloudflareaccess.com.

## Deployment record · 15 December 2026

The VPS built the release images from a Git bundle of `2d005036`. The deployed server branch is available locally and in the VPS checkout. The release was not pushed to the shared main branch. The current Admin build context is `~/pocket-admin-releases/c353b919/src`. Daily maintenance continues to use `~/pocket-admin-releases/2d005036/src`. Private deployment state lives under `~/.pocket-admin`. Keep that release directory available for the daily job.

- A fresh compressed backup was checked before applying 0012. Its path is recorded in the release directory's backup.log. The former web and migration images are tagged `before-admin-d3e4c186` and `previous`.
- A temporary consumer container matched the existing root, login, APK, release and privacy responses. The web service was replaced independently. The same PostgreSQL container stayed up. The original APK checksum and consumer environment were preserved. Both health endpoints reported the new revision. The consumer host returned 404 for the Admin API.
- Daily maintenance runs at 04:24 server time. Existing schedules were retained. The first snapshot, disk check and backup observation succeeded. Verify the first scheduled purge result after the next cycle.
- The Cloudflare connector created the self-hosted application after the exact owner rule was verified. One-time PIN is the only provider. The session lasts eight hours. No bypass or other allow rule is attached. The audience is stored in the private VPS runtime configuration.
- The restricted role can read the dashboard summary. Production checks confirmed no direct read permission on sync records or consumer sessions and no audit deletion permission. The approved addresses matched the former environment settings exactly. Registration is invitation-only, capacity 50, with the public gate disabled.
- The prebuilt Admin container listens on 127.0.0.1:3501. Before provisioning the API returned 503. With valid configuration it returned 403 when the Access assertion was absent. The service can fetch the team's public signing keys.
- Configuration revision 22 of vps-main added one hostname rule with Access token verification for this application. Every earlier rule and all other tunnel settings matched revision 21. The connector created a proxied, automatic-TTL tunnel CNAME after confirming the route had not already created a record.
- TLS, HTTPS redirection and the Pocket Admin email sign-in screen were observed. Anonymous requests for account and authentication APIs redirected to Access from the client network. Server-side probes may encounter a Cloudflare browser challenge. The consumer web container and database container were unchanged by Admin publication.

The first owner passkey was enrolled successfully. One active session survived the Admin-only update to `c353b919`. The update separates internal health and Android release checks from the public probe. Both private probes succeeded. The public probe from the VPS encountered a Cloudflare browser challenge. External checks from the client network confirmed both consumer domains were healthy. Anonymous requests for the admin interface and API redirected to the sign-in page. The Mac command-line resolver had stale DNS during rollout even after browser access succeeded.

For an Admin image rollback, run `ADMIN_IMAGE_TAG=2d005036 deploy/admin/deploy.sh --rollback` from the current Admin build context. To withdraw public access, remove only the admin route and DNS record. Preserve the Access application until the origin is unreachable. Use [operations](07-operations.md) for the corresponding container rollback. Retain the consumer registration and suspension checks.

## Publish in Chrome

1. Select the Cloudflare account owning pocket-app.fr. Under Zero Trust, Access controls, Policies, create the reusable **Pocket Admin — Owner** allow policy. Include only the exact owner email with the Emails selector. Inherit the application duration. Never select an entire email domain.
2. Add a self-hosted application named **Pocket Admin**. Use the exact public hostname admin.pocket-app.fr with no path restriction. Use an eight-hour session, the single owner policy and only One-time PIN. Check no bypass, wildcard or additional allow rule is attached. Record the AUD tag privately for the server.
3. Confirm the VPS service is ready and Access protects the whole hostname. In Networking, Tunnels, vps-main, add a published application route for admin on pocket-app.fr. Choose HTTP and 127.0.0.1:3501 with no path. Let Cloudflare create the proxied tunnel record. Do not duplicate the DNS entry. Leave all other routes untouched.
4. Verify certificate coverage, HTTPS, no shared cache for private responses and an Access challenge in a fresh browser session. Confirm the admin hostname does not redirect to the consumer app. Verify the owner reaches a separate passkey screen. Confirm the main health URL, release record, APK and legacy route remain available.

To withdraw access, remove only the admin route, check for a leftover admin DNS record and remove it if needed. Keep Access installed until the hostname no longer reaches an origin. The hostname requires no consumer OAuth origin change, public VPS port or CloudPanel website.

[Cloudflare self-hosted applications](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) · [Policies](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/) · [Signed assertion verification](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)
