// Google sign-in through Android's Credential Manager: the local
// `PocketGoogleSignIn` module (android/…/GoogleSignInModule.kt; local-first
// plan, Task MA1). It answers Google's ID token for the web client id, which
// the app posts to `auth/google/token` with the nonce it asked for. Absent on
// the web and in unit tests: sign-in then fails as "Google doesn't answer".
import { requireOptionalNativeModule } from "expo";

type Native = {
  signIn(
    webClientId: string,
    nonce: string,
  ): Promise<{ idToken: string } | { cancelled: true }>;
  clearCredentialState(): Promise<void>;
};

const native = requireOptionalNativeModule<Native>("PocketGoogleSignIn");

/** Thrown when Google's sheet can't give a token (not a cancel). */
export class GoogleSignInError extends Error {
  /** `ERR_NO_CREDENTIAL`, `ERR_NO_ACTIVITY`, `ERR_GOOGLE_SIGN_IN`, `ERR_UNAVAILABLE`. */
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "GoogleSignInError";
    this.code = code;
  }
}

/** Shows Google's account sheet; `{ cancelled: true }` when it is closed. */
export async function signInWithGoogle(opts: {
  webClientId: string;
  nonce: string;
}): Promise<{ idToken: string } | { cancelled: true }> {
  if (!native)
    throw new GoogleSignInError("ERR_UNAVAILABLE", "No Credential Manager");
  try {
    const result = await native.signIn(opts.webClientId, opts.nonce);
    if ("idToken" in result && typeof result.idToken === "string")
      return { idToken: result.idToken };
    return { cancelled: true };
  } catch (error) {
    const code =
      typeof (error as { code?: unknown }).code === "string"
        ? (error as { code: string }).code
        : "ERR_GOOGLE_SIGN_IN";
    throw new GoogleSignInError(code, (error as Error).message ?? code);
  }
}

/** After a sign-out: the next sign-in shows the sheet instead of reusing the account. */
export async function clearGoogleCredential(): Promise<void> {
  await native?.clearCredentialState().catch(() => {});
}
