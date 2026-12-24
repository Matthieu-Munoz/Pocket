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

/**
 * Whether the legacy domain routes are opened: only by an explicit
 * `POCKET_LEGACY_READ_ONLY=0`. Unset, empty or anything else, they are closed
 * (server/legacy/read-only.ts).
 */
export function legacyRoutesOpen(vars: Env = process.env): boolean {
  return vars.POCKET_LEGACY_READ_ONLY?.trim() === "0";
}

const isProduction = (vars: Env) => vars.NODE_ENV === "production";

/** A trimmed email address, or null when the value isn't one. */
function emailAddress(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : null;
}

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
  /**
   * The address /confidentialite gives for questions and data requests (GDPR
   * Art. 13: the controller's contact). Null when unset or not an address:
   * the page then leaves the line out, and a production start warns.
   */
  get POCKET_CONTACT_EMAIL(): string | null {
    return emailAddress(process.env.POCKET_CONTACT_EMAIL);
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

/**
 * Warns at a production start about what the server runs without but
 * shouldn't (it still starts): the legacy routes opened, the privacy page's
 * contact address missing.
 */
export function warnUnsetEnv(
  vars: Env = process.env,
  warn: (message: string) => void = console.warn,
): void {
  if (!isProduction(vars)) return;
  // Until CD1 step 2 drops them, the legacy domain routes hold the owner's
  // Phase 6 budget; opened, they answer reads and writes with no session
  // (server/legacy/read-only.ts). Phase 7, S1.
  if (legacyRoutesOpen(vars)) {
    warn(
      "POCKET_LEGACY_READ_ONLY is 0: the legacy domain routes answer reads and writes without a session.",
    );
  }
  if (emailAddress(vars.POCKET_CONTACT_EMAIL) === null) {
    warn(
      "POCKET_CONTACT_EMAIL is unset or not an address: /confidentialite shows no contact for questions and data requests.",
    );
  }
}
