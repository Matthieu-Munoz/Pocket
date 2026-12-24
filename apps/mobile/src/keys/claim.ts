// This phone shows the relay the key it keeps (`POST devices/key`), before
// anything else it does with it: a push, a rotation, a choice about where
// the budget lives. The relay notes it as this phone's, whatever it answers;
// `epoch_stale` and `key_refused` are answers like others here. Only once
// the Pocket's key is confirmed and every device has updated may the store
// answer rows it can't open (`setRepairsAllowed`).
import {
  type ApiClient,
  ApiError,
  type CryptoProvider,
  ERROR_MESSAGES,
  type Id,
  keyProofOf,
  type MeResponse,
} from "@pocket/shared";
import type { DataKeyEntry } from "@/data/local-store/key-store";

export type ClaimDeps = {
  provider: CryptoProvider;
  api: Pick<ApiClient, "devicesKey">;
  /** The key kept on this phone, or null. */
  key(): Promise<DataKeyEntry | null>;
  /** `GET me`, this phone registered when its session has no device yet. */
  device(): Promise<{ me: MeResponse; deviceId: Id }>;
  /** The key is of a first run whose envelope isn't on the relay: not the Pocket's yet. */
  unsettled(): boolean;
  /** The open store is a new copy: nothing in it, nothing pulled into it yet. */
  newCopy(): boolean;
  setRepairsAllowed(key: DataKeyEntry, allowed: boolean): void;
  now(): number;
};

/** `held`: the relay took it as the Pocket's; `other`: it is at another key; `none`: no key to show. */
export type Claim = "held" | "unconfirmed" | "other" | "none";

/** How long an answer that may still change is kept. */
export const CLAIM_AGAIN_MS = 15 * 60_000;

export function createClaim(deps: ClaimDeps) {
  let last: {
    of: string;
    claim: Claim;
    settled: boolean;
    at: number;
  } | null = null;
  let running: Promise<Claim> | null = null;
  // The held key a saved rotation's has taken the place of at the relay.
  let passed: string | null = null;

  async function show(again: boolean): Promise<Claim> {
    const key = await deps.key();
    if (!key || deps.unsettled()) return "none";
    const proof = await keyProofOf(deps.provider, key.dataKey);
    const of = `${key.pocketId}:${key.epoch}:${proof}`;
    if (of === passed) return "other";
    if (
      !again &&
      last?.of === of &&
      (last.settled || deps.now() - last.at < CLAIM_AGAIN_MS)
    )
      return last.claim;
    const { me, deviceId } = await deps.device();
    if (me.pocket.id !== key.pocketId)
      throw new ApiError(409, "wrong_pocket", ERROR_MESSAGES.wrong_pocket);
    // A device the server had stopped is let back in for a new copy only,
    // which then reads the Pocket from its start: never for the old one.
    const restart =
      me.devices.some((d) => d.id === deviceId && d.stoppedAt != null) &&
      deps.newCopy();
    let claim: Claim;
    let settled = false;
    try {
      const answer = await deps.api.devicesKey({
        body: {
          epoch: key.epoch,
          proof,
          ...(restart ? { restart: true as const } : {}),
        },
      });
      claim = answer.confirmed ? "held" : "unconfirmed";
      settled = answer.confirmed && answer.allUpdated === true;
    } catch (error) {
      if (
        !(error instanceof ApiError) ||
        (error.code !== "epoch_stale" && error.code !== "key_refused")
      )
        throw error;
      claim = "other";
    }
    deps.setRepairsAllowed(key, settled);
    last = { of, claim, settled, at: deps.now() };
    return claim;
  }

  /**
   * Resolves once the relay has answered for the key kept now; rejects when
   * it couldn't be asked. `again`: whatever it answered before.
   */
  async function ensureClaimed(
    options: { again?: boolean } = {},
  ): Promise<Claim> {
    if (options.again) await running?.catch(() => {});
    running ??= show(options.again ?? false).finally(() => {
      running = null;
    });
    return running;
  }
  /**
   * A saved rotation past its commit goes on with its own key, the last one
   * shown: the key kept until then isn't shown again, or it would be read as
   * this phone's. `false`: there is no such rotation. Another key kept is
   * shown as ever.
   */
  ensureClaimed.savedKeyShown = (shown: boolean): void => {
    passed = shown ? (last?.of ?? null) : null;
  };
  return ensureClaimed;
}
