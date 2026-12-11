import "server-only";

type Env = Record<string, string | undefined>;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

/** `a, b,` → `["a", "b"]`. */
function list(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "");
}

/** On unless unset, empty, `0` or `false`. */
function flag(value: string | undefined): boolean {
  const v = (value ?? "").trim().toLowerCase();
  return v !== "" && v !== "0" && v !== "false";
}

const isProduction = (vars: Env) => vars.NODE_ENV === "production";

// Getters: read at request time, so `next build` needs none of these.
export const env = {
  get DATABASE_URL() {
    return required("DATABASE_URL");
  },
  APP_VERSION: process.env.APP_VERSION ?? "dev",

  // ---- local-first: Google sign-in and accounts (plan, Task K1) ----
  /** The web client id: the ID tokens' `aud` on the web. */
  get GOOGLE_CLIENT_ID() {
    return required("GOOGLE_CLIENT_ID");
  },
  /** The web client's secret, for the code exchange (the owner's; never in the repo). */
  get GOOGLE_CLIENT_SECRET() {
    return required("GOOGLE_CLIENT_SECRET");
  },
  /** Android's release and debug client ids, comma-separated: the only other `aud` accepted. */
  get GOOGLE_ANDROID_CLIENT_IDS(): string[] {
    return list(process.env.GOOGLE_ANDROID_CLIENT_IDS);
  },
  /** Signs the short-lived OAuth state cookie. */
  get AUTH_COOKIE_SECRET() {
    return required("AUTH_COOKIE_SECRET");
  },
  /** Salts the sign-in attempts' IP hashes. */
  get IP_HASH_SALT() {
    return required("IP_HASH_SALT");
  },
  /** The emails a first sign-in may create a user for (design §16.18), lower case. */
  get POCKET_SIGNUP_ALLOWLIST(): string[] {
    return list(process.env.POCKET_SIGNUP_ALLOWLIST).map((e) =>
      e.toLowerCase(),
    );
  },
  /** The sign-up cap once sign-up opens (accounts design § Limits). */
  get POCKET_MAX_USERS(): number {
    const value = process.env.POCKET_MAX_USERS?.trim();
    if (!value) return 50;
    if (!/^\d+$/.test(value)) {
      throw new Error(`POCKET_MAX_USERS must be a whole number, not ${value}`);
    }
    return Number(value);
  },
  /** `POST auth/dev` (E2E, lanes, the emulator). Never on in production. */
  get POCKET_DEV_SIGN_IN(): boolean {
    return !isProduction(process.env) && flag(process.env.POCKET_DEV_SIGN_IN);
  },
  /** The fixed test key E2E unlocks the web store with. Never read in production. */
  get POCKET_DEV_KEY(): string | null {
    const value = process.env.POCKET_DEV_KEY?.trim();
    return !isProduction(process.env) && value ? value : null;
  },
};

/**
 * Refuses a production server with a development-only door open
 * (`POCKET_DEV_SIGN_IN`, `POCKET_DEV_KEY`): called before the server takes
 * requests, so a misconfigured deploy fails to start instead of serving.
 */
export function assertSafeEnv(vars: Env = process.env): void {
  if (!isProduction(vars)) return;
  const open = [
    flag(vars.POCKET_DEV_SIGN_IN) && "POCKET_DEV_SIGN_IN",
    vars.POCKET_DEV_KEY?.trim() && "POCKET_DEV_KEY",
  ].filter(Boolean);
  if (open.length > 0) {
    throw new Error(
      `Refusing to start in production with ${open.join(" and ")} set: development only.`,
    );
  }
}
