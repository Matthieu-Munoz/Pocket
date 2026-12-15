# Owner authentication

The edge verifies the approved mailbox with [Cloudflare One-time PIN](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/). Pocket Admin independently requests a WebAuthn credential. Select [Dashlane](https://support.dashlane.com/hc/en-us/articles/32830330815762-Create-and-save-a-passkey-using-Dashlane) when the browser asks where to store it. WebAuthn verifies the credential. The choice of password manager belongs to the operator.

## Enroll

On the Mac configured with the Pocket SSH alias, use this command for step 2 in a private terminal. Run it only once the activation screen is open.

```sh
ssh -t pocket-vps '~/pocket-admin-releases/2d005036/src/deploy/admin/activate.sh'
```

Keep the email PIN and activation code out of chat and support logs.

1. Open admin.pocket-app.fr in Chrome and complete the email PIN challenge.
2. In your authenticated SSH terminal, run `deploy/admin/activate.sh` from the deployed admin directory. Keep the displayed activation code private. Only its digest is stored. The code expires after 15 minutes and is spent when the registration challenge starts.
3. Enter the code in **Configurer l’accès**. Complete the private Dashlane prompt within three minutes. If canceled, generate another permit over SSH. Initial activation is disabled after a key exists.
4. Add a second passkey on a separate authenticator in **Paramètres**. Verify the second key in a fresh browser session. The last registered key cannot be removed through the UI.

## Sessions and recovery

Sessions end after 30 minutes without a request or eight hours from issuance. The secure host-only cookie carries an opaque value. A changed target, expired challenge or reused proof does not authorize an action. The WebAuthn relying party is admin.pocket-app.fr. Only https://admin.pocket-app.fr is accepted as the browser origin.

For a lost key, use the spare to remove it. Removal invalidates dashboard sessions. If all keys are unavailable, revoke the owner's Cloudflare sessions and check the mailbox first. Run `deploy/admin/activate.sh --recover` over authenticated VPS access. The explicit terminal confirmation removes only admin credentials, challenges and sessions, records recovery and creates a short-lived permit. Repeat enrollment. No recovery procedure grants access to consumer encryption keys.

[SimpleWebAuthn server verification](https://simplewebauthn.dev/docs/packages/server) · [Host-scoped cookies](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies)
