// The session on Android (local-first plan, Tasks MA1–MA2; design §8.5;
// screens/sign-in.md). Google sign-in posts Credential Manager's ID token
// (`auth/google/token`): no code exchange, no client secret. The session's
// token stays in secure storage; the signed-in user is kept next to it as the
// owner of this phone's data. A session is needed to sync and for account
// actions, never to use the budget: a 401 drops the token and keeps the user,
// so the app goes on working on its local data and Home asks _Reconnecte-toi
// pour synchroniser_. One Google account per installed app: another account
// can sign in only once this one's data is removed, by signing out.
//
// The local store (lane mobile-store) plugs in through `bindLocalData`: how
// many changes are unsent, push now, the sync mode, removing the data.
import {
  type ApiClient,
  ApiError,
  createApiClient,
  ERROR_MESSAGES,
  type SignInResponse,
  type User,
  userSchema,
} from "@pocket/shared";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { useEffect, useSyncExternalStore } from "react";
import {
  clearGoogleCredential,
  signInWithGoogle as credentialManagerSignIn,
} from "../../modules/google-sign-in";
import { CleanupAfterWipeError } from "./local-store/cleanup-error";
import { timedFetch } from "./local-store/relay-fetch";

const TOKEN_KEY = "pocket.session-token";
const USER_KEY = "pocket.session-user";

/**
 * The web client id: the `aud` of every Google ID token the server accepts,
 * the phone's included. Public (the accounts plan's Decisions); the env names
 * it in dev, the production id is the fallback as `API_URL`'s is.
 */
export const GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ??
  "320705654181-dfvu4v7t5t5hr2rkr2picutq3glvep6b.apps.googleusercontent.com";

export type SessionState =
  | { status: "loading" }
  /** Nobody has signed in on this phone (or the last one signed out). */
  | { status: "signedOut" }
  | { status: "signedIn"; user: User }
  /**
   * The session ended (401, deletion asked): local work goes on, sending
   * waits. `revoked`: a 401 `device_revoked`, this phone was removed from
   * the Pocket (devices.md § This phone revoked): /revoked, not the banner.
   */
  | { status: "expired"; user: User; revoked?: true };

export type SignInResult =
  | { ok: true; user: User; deletionCancelled: boolean }
  | {
      ok: false;
      /** `noAccount`: no Google account on this phone (`ERR_NO_CREDENTIAL`). */
      reason: "cancelled" | "google" | "noAccount" | "otherAccount";
    }
  | { ok: false; reason: "server"; error: ApiError };

/** What the auth needs from the local store (bound by mobile-store). */
export type LocalDataPort = {
  /** Changes not sent yet (the outbox). */
  unsent(): Promise<number>;
  /** Sends the outbox now; resolves when done or failed. */
  push(): Promise<void>;
  /**
   * The Pocket's mode, and whether this phone is its data home; `keptOn`:
   * with sync off and the home elsewhere, the phone that keeps the budget.
   * `locked`: its key is missing or can't be read, so no file can be made from it.
   */
  mode(): Promise<{
    syncMode: "cloud" | "local";
    dataHome: boolean;
    keptOn?: string;
    locked?: boolean;
  }>;
  /** The Pocket's 12 words are here and nobody noted them: removing them could close the budget for good. */
  unnotedWords?(): Promise<boolean>;
  /** New words noted here that aren't surely in place: `unchanged`, the older ones open the budget; `unsure`, nobody can say. */
  wordsWait?(): Promise<"unchanged" | "unsure" | null>;
  /** Puts them in place first, if it can; never rejects. */
  finishWords?(): Promise<void>;
  /** Told when something a question counts may have moved: a change written or sent, words. */
  onMoved?(listener: () => void): () => void;
  /** Rows under an older key kept aside in the open store: no relay has them any more. */
  keptAside?(): Promise<number>;
  /** Changes in copies set aside that nothing sends any more. */
  leftAside?(): Promise<number>;
  /** Whether the Pocket has another device holding the budget; null: not known (offline). */
  otherDevices?(): Promise<boolean | null>;
  /** Removes this phone's budget: the store, its key, the outbox. */
  wipe(): Promise<void>;
  /**
   * No key change starts or lands until the returned function runs: held
   * from before the wipe until the session has gone too.
   */
  closeKeys?(): () => void;
  /** The session goes too: this phone's own pair, which names it to the Pocket. */
  forgetDevice?(): Promise<void>;
  withWritesPaused?(work: () => Promise<void>): Promise<void>;
  /** The encrypted backup file (device-safety); true once saved. */
  saveBackup?: () => Promise<boolean>;
  /**
   * The plain export (_Exporter mes données_) from the local store, unsent
   * changes included, through the system's folder picker; true once saved.
   */
  exportPlain?: () => Promise<boolean>;
};

/**
 * Until the store binds itself (`local-store/startup.ts`, at launch):
 * nothing unsent, sync on, and removing the data refuses (fail closed), so
 * a sign-out never forgets the owner while the budget stays behind.
 */
export const UNBOUND_LOCAL_DATA: LocalDataPort = {
  unsent: async () => 0,
  push: async () => {},
  mode: async () => ({ syncMode: "cloud", dataHome: false }),
  wipe: async () => {
    throw new Error("auth: no local store bound; nothing was removed");
  },
};

let localData: LocalDataPort = UNBOUND_LOCAL_DATA;

/** The local store registers itself here at startup (`local-store/startup.ts`). */
export function bindLocalData(port: LocalDataPort): void {
  localData = port;
}

export type SessionVault = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
};

type AuthApi = Pick<
  ApiClient,
  | "authGoogleToken"
  | "authDev"
  | "authSession"
  | "authLogout"
  | "authLogoutAll"
  | "meDelete"
>;

export type AuthDeps = {
  vault: SessionVault;
  /** A client sending `token` as `Authorization: Bearer`, or none. */
  client: (token: string | null) => AuthApi;
  /** Credential Manager's sheet. Throws when Google can't answer. */
  google: (opts: {
    webClientId: string;
    nonce: string;
  }) => Promise<{ idToken: string } | { cancelled: true }>;
  nonce: () => string;
  webClientId: string;
  /** Makes the next sign-in show Google's sheet again. */
  forgetGoogle?: () => Promise<void>;
  local: () => LocalDataPort;
};

export type Auth = ReturnType<typeof createAuth>;

function parseUser(raw: string | null): User | null {
  if (!raw) return null;
  try {
    const parsed = userSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function apiErrorOf(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError(0, "network", ERROR_MESSAGES.network);
}

export function createAuth(deps: AuthDeps) {
  let state: SessionState = { status: "loading" };
  let token: string | null = null;
  let restoring: Promise<void> | null = null;
  let ownerUnreadable = false;
  let saving = Promise.resolve();
  const listeners = new Set<(state: SessionState) => void>();

  function set(next: SessionState) {
    state = next;
    for (const listener of listeners) listener(state);
  }

  function owner(): User | null {
    return state.status === "signedIn" || state.status === "expired"
      ? state.user
      : null;
  }

  const erase = (key: string) =>
    deps.vault.delete(key).catch(() => deps.vault.set(key, ""));

  /**
   * The user first: without it, the next launch finds nobody signed in and
   * takes a token left behind away (`restore`).
   */
  async function forgetSession() {
    token = null;
    await saving;
    const failures: unknown[] = [];
    for (const key of [USER_KEY, TOKEN_KEY])
      await erase(key).catch((error) => failures.push(error));
    if (failures.length > 0) {
      expire();
      throw failures[0];
    }
    ownerUnreadable = false;
  }

  /** The server ended every session for a sign-out that hasn't ended here. */
  let endedEverywhere = false;

  function expire(): void {
    if (state.status !== "signedIn") return;
    token = null;
    set({ status: "expired", user: state.user });
    void deps.vault.delete(TOKEN_KEY).catch(() => {});
  }

  /** A 401; `device_revoked` marks the expired session as revoked. */
  function unauthorized(code?: string): void {
    if (code !== "device_revoked") {
      expire();
      return;
    }
    if (state.status === "signedIn") expire();
    if (state.status === "expired" && !state.revoked) {
      set({ status: "expired", user: state.user, revoked: true });
    }
  }

  /** Reads the token and its user once, at launch. */
  function restore(): Promise<void> {
    restoring ??= (async () => {
      let stored: string | null = null;
      let user: User | null = null;
      let forgotten = false;
      try {
        stored = await deps.vault.get(TOKEN_KEY).catch(() => null);
        const raw = await deps.vault.get(USER_KEY);
        user = parseUser(raw);
        forgotten = !raw;
      } catch {
        ownerUnreadable = true;
      }
      if (state.status !== "loading") return;
      token = user ? stored : null;
      if (!user) set({ status: "signedOut" });
      // A sign-out the app was closed in: it ends here.
      if (forgotten && stored) await erase(TOKEN_KEY).catch(() => {});
      if (!user) return;
      if (stored) set({ status: "signedIn", user });
      else set({ status: "expired", user });
    })();
    return restoring;
  }

  async function complete(response: SignInResponse): Promise<SignInResult> {
    if (!response.token)
      return {
        ok: false,
        reason: "server",
        error: new ApiError(200, "bad_response", ERROR_MESSAGES.bad_response),
      };
    if (ownerUnreadable) {
      try {
        const previous = parseUser(await deps.vault.get(USER_KEY));
        if (previous) set({ status: "expired", user: previous });
        ownerUnreadable = false;
      } catch {
        await deps
          .client(response.token)
          .authLogout()
          .catch(() => {});
        return { ok: false, reason: "otherAccount" };
      }
    }
    const current = owner();
    if (current && current.id !== response.user.id) {
      // This phone holds another account's budget: drop the new session.
      await deps
        .client(response.token)
        .authLogout()
        .catch(() => {});
      await deps.forgetGoogle?.().catch(() => {});
      return { ok: false, reason: "otherAccount" };
    }
    await deps.vault.set(TOKEN_KEY, response.token);
    await deps.vault.set(USER_KEY, JSON.stringify(response.user));
    token = response.token;
    endedEverywhere = false;
    set({ status: "signedIn", user: response.user });
    return {
      ok: true,
      user: response.user,
      deletionCancelled: response.deletionCancelled,
    };
  }

  /** The end of `signOut`, no key change under way: the budget, then the session. */
  async function finishSignOut(
    local: LocalDataPort,
    options: { everywhere?: boolean; confirm?: string; shown?: SignOutPlan },
    current: string | null,
  ): Promise<void> {
    const remove = async () => {
      agreed(await planSignOut(local, { canPush: false }), options);
      await local.wipe();
    };
    try {
      if (local.withWritesPaused) await local.withWritesPaused(remove);
      else await remove();
    } catch (error) {
      // Signed out everywhere already: this session is gone on the server too.
      if (error instanceof CleanupAfterWipeError) {
        // The old cache may still belong to this user. Retain the owner,
        // invalidate the session, and surface the error for a retry.
        expire();
        await saving;
        await deps.vault
          .delete(TOKEN_KEY)
          .catch(() => deps.vault.set(TOKEN_KEY, ""));
      } else if (options.everywhere) expire();
      throw error;
    }
    await forgetSession();
    await local.forgetDevice?.().catch(() => {});
    set({ status: "signedOut" });
    if (current && !options.everywhere)
      await deps
        .client(current)
        .authLogout()
        // Offline: the server's session dies on its own; this phone forgot it.
        .catch(() => {});
    await deps.forgetGoogle?.().catch(() => {});
  }

  return {
    getState: (): SessionState => state,

    subscribe(listener: (state: SessionState) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    restore,

    /** The session token for API calls; null signed out or expired. */
    async getToken(): Promise<string | null> {
      await restore();
      return token;
    },

    /** _Continuer avec Google_: Credential Manager's sheet, then `auth/google/token`. */
    async signInWithGoogle(): Promise<SignInResult> {
      await restore();
      const nonce = deps.nonce();
      let picked: { idToken: string } | { cancelled: true };
      try {
        picked = await deps.google({ webClientId: deps.webClientId, nonce });
      } catch (error) {
        // Credential Manager finds no Google account on the phone.
        const code = (error as { code?: unknown } | null)?.code;
        if (code === "ERR_NO_CREDENTIAL")
          return { ok: false, reason: "noAccount" };
        return { ok: false, reason: "google" };
      }
      if (!("idToken" in picked)) return { ok: false, reason: "cancelled" };
      let response: SignInResponse;
      try {
        response = await deps.client(null).authGoogleToken({
          body: { idToken: picked.idToken, nonce, client: "mobile" },
        });
      } catch (error) {
        return { ok: false, reason: "server", error: apiErrorOf(error) };
      }
      return complete(response);
    },

    /** Dev builds against a server with `POCKET_DEV_SIGN_IN` (refused in production). */
    async signInDev(email: string): Promise<SignInResult> {
      await restore();
      let response: SignInResponse;
      try {
        response = await deps
          .client(null)
          .authDev({ body: { email, client: "mobile" } });
      } catch (error) {
        return { ok: false, reason: "server", error: apiErrorOf(error) };
      }
      return complete(response);
    },

    /**
     * Asks the server whether the session still lives (at launch, and when
     * the account section opens): a 401 expires it here too (signed out
     * everywhere, deletion asked on another device); offline changes nothing.
     */
    async check(): Promise<void> {
      await restore();
      const current = token;
      if (!current || state.status !== "signedIn") return;
      try {
        const session = await deps.client(current).authSession();
        if (token !== current || state.status !== "signedIn") return;
        if (session.user.id !== state.user.id) return;
        saving = saving
          .then(async () => {
            if (token === current)
              await deps.vault.set(USER_KEY, JSON.stringify(session.user));
          })
          .catch(() => {});
        await saving;
        if (token !== current || state.status !== "signedIn") return;
        set({ status: "signedIn", user: session.user });
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.status === 401 &&
          token === current
        )
          unauthorized(error.code);
      }
    },

    /**
     * Any 401: the session is over; the data and its owner stay. With the
     * code `device_revoked`, this phone was removed: the state says so
     * (`revokedRoute`).
     */
    unauthorized,

    /**
     * _Se déconnecter_ (and _Se déconnecter partout_), once its dialog is
     * confirmed. Unsent changes, or the only copy of the budget (the data
     * home with sync off), are removed only with `SUPPRIMER` typed (`confirm`);
     * otherwise nothing moves and `SignOutNeedsConfirmation` says what is at
     * stake. The same, typed or not, when that isn't what the person was
     * asked about (`shown`). _Se déconnecter partout_ ends every session on the server first:
     * if that fails, everything stays here and the error is thrown, since the
     * other devices would still be signed in. Then this phone's budget is
     * removed (a failure keeps it and throws), then the session here; a plain
     * sign-out tells the server last, best effort.
     */
    async signOut(
      options: {
        everywhere?: boolean;
        confirm?: string;
        shown?: SignOutPlan;
      } = {},
    ): Promise<void> {
      await restore();
      const local = deps.local();
      agreed(await planSignOut(local, { canPush: false }), options);
      const current = token;
      // Ended by an earlier try whose removal didn't end: not asked again.
      if (options.everywhere && !endedEverywhere) {
        if (!current)
          throw new ApiError(401, "unauthorized", ERROR_MESSAGES.unauthorized);
        try {
          await deps.client(current).authLogoutAll();
        } catch (error) {
          if (
            error instanceof ApiError &&
            error.status === 401 &&
            token === current
          )
            expire();
          throw error;
        }
        endedEverywhere = true;
      }
      const reopen = local.closeKeys?.();
      try {
        await finishSignOut(local, options, current);
      } finally {
        reopen?.();
      }
    },

    /**
     * _Supprimer mon compte_: the server deletes the account in 30 days and
     * every session now. The phone keeps its data until the person chooses
     * (`forgetThisPhone`); until then it is as an expired session.
     */
    async deleteAccount(): Promise<void> {
      await restore();
      const current = token;
      const user = owner();
      if (!current || !user)
        throw new ApiError(401, "unauthorized", ERROR_MESSAGES.unauthorized);
      await deps.client(current).meDelete();
      token = null;
      await deps.vault.delete(TOKEN_KEY).catch(() => {});
      set({ status: "expired", user });
    },

    /**
     * _Supprimer aussi les données de ce téléphone ?_ › _Supprimer_. What
     * exists nowhere else (`needsTypedConfirmation`) goes only with
     * `SUPPRIMER` typed, and only as `shown`: `SignOutNeedsConfirmation`
     * otherwise.
     */
    async forgetThisPhone(
      options: { confirm?: string; shown?: SignOutPlan } = {},
    ): Promise<void> {
      const local = deps.local();
      const remove = async () => {
        agreed(await planForget(local), options);
        await local.wipe();
      };
      const reopen = local.closeKeys?.();
      try {
        if (local.withWritesPaused) await local.withWritesPaused(remove);
        else await remove();
        await forgetSession();
        await local.forgetDevice?.().catch(() => {});
      } finally {
        reopen?.();
      }
      set({ status: "signedOut" });
      await deps.forgetGoogle?.().catch(() => {});
    },
  };
}

/** The screen a revoked phone goes to (devices.md § This phone revoked). */
export const REVOKED_PATH = "/revoked";

/** /revoked once a 401 said `device_revoked`; null otherwise (an expired session keeps the banner). */
export function revokedRoute(state: SessionState): string | null {
  return state.status === "expired" && state.revoked ? REVOKED_PATH : null;
}

/** Where launch goes: the sign-in screen only when nobody has signed in here. */
export function routeFor(state: SessionState): "signIn" | "app" {
  return state.status === "signedOut" ? "signIn" : "app";
}

/**
 * Someone is signed in on this phone (the session may have expired): the
 * keys at launch may ask the relay. Not while the session is still read,
 * which `routeFor` lets through to the app.
 */
export function hasSession(state: SessionState): boolean {
  return state.status === "signedIn" || state.status === "expired";
}

/** The email field of the dev sign-in: dev builds only, never a release. */
export function devSignInAvailable(dev: boolean): boolean {
  return dev;
}

/** _Écris SUPPRIMER pour confirmer_. */
export const CONFIRM_WORD = "SUPPRIMER";

export function isConfirmWord(typed: string): boolean {
  return typed.trim() === CONFIRM_WORD;
}

export type SignOutPlan =
  | {
      kind: "cloud";
      unsent: number;
      canExport: boolean;
      /** Sync off, the home elsewhere: the phone that keeps the budget. */
      keptOn?: string;
      /** Its 12 words were never noted: shown first, or `SUPPRIMER`. */
      words?: true;
      /** New words noted here aren't surely in place: which ones to keep. */
      waits?: "unchanged" | "unsure";
      /** Rows only this phone still has, under an older key (`keptAside`). */
      aside?: number;
      /** Another device holds the budget too, or none; absent: not known. */
      others?: boolean;
    }
  | {
      kind: "dataHome";
      canBackUp: boolean;
      /** Changes in copies set aside, never sent and in no backup. */
      aside?: number;
    };

/**
 * Signing out would delete what exists nowhere else: unsent changes, the
 * data home's only copy, rows kept aside, 12 words nobody noted, or the key
 * under which new ones would go in place. Then only `SUPPRIMER` typed lets it (Global
 * Constraints: the outbox is never wiped without a typed confirmation).
 */
export function needsTypedConfirmation(plan: SignOutPlan): boolean {
  return (
    plan.kind === "dataHome" ||
    plan.unsent > 0 ||
    plan.words === true ||
    plan.waits !== undefined ||
    (plan.aside ?? 0) > 0
  );
}

/** `signOut` refused: what would be lost, for the dialog to ask again. */
export class SignOutNeedsConfirmation extends Error {
  readonly plan: SignOutPlan;
  constructor(plan: SignOutPlan) {
    super("SUPPRIMER needed to sign out");
    this.name = "SignOutNeedsConfirmation";
    this.plan = plan;
  }
}

/** Whether two plans take away the same things (which files can be made first, or who else holds the budget, aside). */
export function sameStakes(a: SignOutPlan, b: SignOutPlan): boolean {
  if ((a.aside ?? 0) !== (b.aside ?? 0)) return false;
  if (a.kind === "dataHome" || b.kind === "dataHome") return a.kind === b.kind;
  return (
    a.unsent === b.unsent &&
    a.keptOn === b.keptOn &&
    a.words === b.words &&
    a.waits === b.waits
  );
}

/** A plan read again offline, with what only the server said before: whether another device holds the budget. */
export const replanned = (
  latest: SignOutPlan,
  shown: SignOutPlan | undefined,
): SignOutPlan =>
  latest.kind === "cloud" &&
  shown?.kind === "cloud" &&
  shown.others !== undefined
    ? { others: shown.others, ...latest }
    : latest;

/** The person agreed to this: what was shown, and `SUPPRIMER` typed when something would be lost. Throws the question to ask otherwise. */
function agreed(
  plan: SignOutPlan,
  given: { confirm?: string; shown?: SignOutPlan },
): void {
  const typed = isConfirmWord(given.confirm ?? "");
  if (
    (needsTypedConfirmation(plan) && !typed) ||
    (given.shown && !sameStakes(given.shown, plan))
  )
    throw new SignOutNeedsConfirmation(replanned(plan, given.shown));
}

/** What _Supprimer aussi les données de ce téléphone ?_ would take: the account can still come back within its 30 days, its words count too. */
export async function planForget(port: LocalDataPort): Promise<SignOutPlan> {
  const plan = await planSignOut(port, { canPush: false });
  if (plan.kind === "dataHome") return plan;
  const waits = await wordsWaitIn(port);
  return {
    ...plan,
    ...((await wordsUnnoted(port)) ? { words: true as const } : {}),
    ...(waits ? { waits } : {}),
  };
}

/**
 * Which _Se déconnecter_ dialog (design §8.5): on the data home with sync off
 * this phone is the only copy (backup first, then `SUPPRIMER`); otherwise the
 * budget is on the server and the other devices, and unsent changes are
 * pushed first, then counted in the dialog if some are left, with the plain
 * export offered and `SUPPRIMER` to type.
 */
export async function planSignOut(
  port: LocalDataPort,
  options: { canPush: boolean },
): Promise<SignOutPlan> {
  const mode = await port.mode();
  if (mode.syncMode === "local" && mode.dataHome) {
    const left = (await port.leftAside?.()) ?? 0;
    return {
      kind: "dataHome",
      canBackUp: port.saveBackup !== undefined && !mode.locked,
      ...(left > 0 ? { aside: left } : {}),
    };
  }
  let unsent = await port.unsent();
  if (unsent > 0 && options.canPush) {
    await port.push().catch(() => {});
    unsent = await port.unsent();
  }
  const aside = await keptAsideIn(port);
  const synced = mode.syncMode === "cloud";
  // Before the words are read, and the devices: it may end a change of key.
  if (synced && options.canPush) await port.finishWords?.().catch(() => {});
  const waits = synced ? await wordsWaitIn(port) : null;
  const others =
    mode.syncMode === "cloud" && options.canPush
      ? await port.otherDevices?.().catch(() => null)
      : null;
  return {
    kind: "cloud",
    unsent,
    ...(aside > 0 ? { aside } : {}),
    ...(typeof others === "boolean" ? { others } : {}),
    canExport: port.exportPlain !== undefined && !mode.locked,
    ...(mode.syncMode === "local" && mode.keptOn
      ? { keptOn: mode.keptOn }
      : {}),
    ...(mode.syncMode === "cloud" && (await wordsUnnoted(port))
      ? { words: true as const }
      : {}),
    ...(waits ? { waits } : {}),
  };
}

export const keptAsideIn = async (port: LocalDataPort): Promise<number> =>
  (await port.keptAside?.()) ?? 0;

/** What can't be read isn't known: both sets are to keep. */
export const wordsWaitIn = async (
  port: LocalDataPort,
): Promise<"unchanged" | "unsure" | null> =>
  (await port.wordsWait?.().catch(() => "unsure" as const)) ?? null;

/** Words that can't be read count as not noted: it asks, never drops them unsaid. */
export const wordsUnnoted = async (port: LocalDataPort): Promise<boolean> =>
  (await port.unnotedWords?.().catch(() => true)) ?? false;

const BASE64URL =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** base64url without padding (Hermes has no Buffer). */
export function nonceFrom(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    const n = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    out += BASE64URL[(n >> 18) & 63];
    out += BASE64URL[(n >> 12) & 63];
    if (b !== undefined) out += BASE64URL[(n >> 6) & 63];
    if (c !== undefined) out += BASE64URL[n & 63];
  }
  return out;
}

const secureVault: SessionVault = {
  get: (key) => SecureStore.getItemAsync(key),
  set: (key, value) => SecureStore.setItemAsync(key, value),
  delete: (key) => SecureStore.deleteItemAsync(key),
};

function apiUrl(): string {
  // Set EXPO_PUBLIC_API_URL in apps/mobile/.env; the emulator reaches the
  // host at 10.0.2.2. The same fallback as `data/api.ts`.
  return process.env.EXPO_PUBLIC_API_URL ?? "https://pocket-app.fr";
}

/**
 * A session call with no answer after this fails as a network error: a
 * network that takes the request and drops it (React Native's fetch has no
 * timeout of its own) would hold the sign-in busy for good.
 */
const AUTH_TIMEOUT_MS = 30_000;

const authFetch = timedFetch({
  fetch: (url, init) => fetch(url, init),
  timeoutMs: AUTH_TIMEOUT_MS,
  monoNow: () => performance.now(),
  onDate: () => {},
});

/** The app's session. */
export const auth: Auth = createAuth({
  vault: secureVault,
  client: (token) =>
    createApiClient({
      baseUrl: apiUrl(),
      fetch: authFetch,
      getToken: token ? () => token : undefined,
    }),
  google: credentialManagerSignIn,
  nonce: () => nonceFrom(Crypto.getRandomBytes(32)),
  webClientId: GOOGLE_WEB_CLIENT_ID,
  forgetGoogle: clearGoogleCredential,
  local: () => localData,
});

/** For the API client and the sync runner: the token, or null (expired, signed out). */
export function getSessionToken(): Promise<string | null> {
  return auth.getToken();
}

/** For the API client and the sync runner: a 401 ends the session (the data stays); its code says whether this phone was revoked. */
export function onUnauthorized(code?: string): void {
  auth.unauthorized(code);
}

let checked = false;
/** One check with the server per launch (`check`). */
function checkOnce(): void {
  if (checked) return;
  checked = true;
  void auth.check();
}

/** The session for React; reads the stored token on first use. */
export function useSession(): SessionState {
  useEffect(() => {
    void auth.restore().then(checkOnce);
  }, []);
  return useSyncExternalStore(auth.subscribe, auth.getState, auth.getState);
}

/** The bound local store, for the account screens. */
export function localDataPort(): LocalDataPort {
  return localData;
}
