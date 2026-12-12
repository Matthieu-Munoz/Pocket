// POST /api/auth/google/token: sign in with the ID token Google gave the app
// (local-first plan, Task A1: no code exchange, no client secret). Its `aud`
// is the web client id; its `azp` says which client asked Google: the phone's
// release or debug client id, or the web client itself.
import { googleTokenRequestSchema, type SessionClient } from "@pocket/shared";
import { validate } from "@/server/api";
import { verifyGoogleIdToken } from "@/server/auth/google";
import { signInRoute } from "@/server/auth/sign-in-route";
import { env } from "@/server/env";

/** `aud` is always the web client id (Credential Manager asks with it as serverClientId). */
function audienceFor(client: SessionClient) {
  const web = env.GOOGLE_CLIENT_ID;
  return {
    audience: web,
    authorizedParties:
      client === "mobile" ? env.GOOGLE_ANDROID_CLIENT_IDS : [web],
  };
}

export async function POST(request: Request) {
  return signInRoute(request, async (body) => {
    const { idToken, nonce, client } = validate(googleTokenRequestSchema, body);
    const claims = await verifyGoogleIdToken(idToken, {
      ...audienceFor(client),
      nonce,
    });
    return {
      client,
      identity: {
        provider: "google",
        subject: claims.sub,
        email: claims.email,
        name: claims.name,
        pictureUrl: claims.picture,
      },
    };
  });
}
