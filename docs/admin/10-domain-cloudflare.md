# Domain and Cloudflare

## Baseline observed in Chrome

On 15 December 2026 the full pocket-app.fr zone had an active wildcard edge certificate and Always Use HTTPS. The healthy vps-main tunnel forwarded the root and pocket.matthieu-mnz.fr to port 3500. The www-only redirect used status 301 and preserved path and query. The admin hostname had no record. Zero Trust offered One-time PIN and the team domain matthieu.cloudflareaccess.com.

## Publish in Chrome

1. Select the Cloudflare account owning pocket-app.fr. Under Zero Trust, Access controls, Policies, create the reusable **Pocket Admin — Owner** allow policy. Include only the exact owner email with the Emails selector. Inherit the application duration. Never select an entire email domain.
2. Add a self-hosted application named **Pocket Admin**. Use the exact public hostname admin.pocket-app.fr with no path restriction. Use an eight-hour session, the single owner policy and only One-time PIN. Check no bypass, wildcard or additional allow rule is attached. Record the AUD tag privately for the server.
3. Confirm the VPS service is ready and Access protects the whole hostname. In Networking, Tunnels, vps-main, add a published application route for admin on pocket-app.fr. Choose HTTP and 127.0.0.1:3501 with no path. Let Cloudflare create the proxied tunnel record. Do not duplicate the DNS entry. Leave all other routes untouched.
4. Verify certificate coverage, HTTPS, no shared cache for private responses and an Access challenge in a fresh browser session. Confirm the admin hostname does not redirect to the consumer app. Verify the owner reaches a separate passkey screen. Confirm the main health URL, release record, APK and legacy route remain available.

To withdraw access, remove only the admin route, check for a leftover admin DNS record and remove it if needed. Keep Access installed until the hostname no longer reaches an origin. The hostname requires no consumer OAuth origin change, public VPS port or CloudPanel website.

[Cloudflare self-hosted applications](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) · [Policies](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/) · [Signed assertion verification](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)
