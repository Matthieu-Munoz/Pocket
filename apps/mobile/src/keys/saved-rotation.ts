// A rotation this phone kept from before: settled before pairing, the first
// run, the stale-key check or a new rotation, so that none stands in their
// way (`savedRotationAction`), and before a sign-out takes the key it could
// be told by. Nothing of it is deleted unless its key was never a Pocket's.
import {
  type ApiClient,
  type CryptoProvider,
  type HeldKey,
  type Id,
  keyProofOf,
  ownsKey,
  type RotationState,
  recognisedRotation,
  savedRotationAction,
  showSavedKey,
} from "@pocket/shared";
import {
  committing,
  type RotationStore,
  type SavedRotation,
} from "./rotation-store";

export type SettleDeps = {
  provider: CryptoProvider;
  api: Pick<ApiClient, "devicesKey" | "me" | "syncPull">;
  rotations: RotationStore;
  /** The key kept on this phone as the relay knows it, and its Pocket; null when none. */
  held(): Promise<{ pocketId: Id; key: HeldKey } | null>;
  /** The kept key shown to the relay first (`claim.ts`); whether it is the Pocket's. */
  claim(): Promise<"held" | "unconfirmed" | "other" | "none">;
  /** Whether the Pocket is at the rotation's key: it is then the last one shown (`claim.ts`). */
  savedKeyShown?(shown: boolean): void;
  /** Another key took the change's place: called before it is set aside. */
  overtaken?(): Promise<void>;
};

/**
 * The rotation to go on with, or null. Rejects when the relay can't be
 * asked: everything stays where it is, the caller goes on as if there were
 * none and asks again later.
 */
export async function settleSavedRotation(
  d: SettleDeps,
): Promise<RotationState | null> {
  const state = await settle(d);
  d.savedKeyShown?.(state !== null && (await passed(d, state)));
  return state;
}

/**
 * Whether the Pocket has gone to the rotation's key while this phone still
 * keeps the one before. Its commit may have been refused, or its answer
 * lost: the Pocket says which key is its own.
 */
async function passed(d: SettleDeps, state: RotationState): Promise<boolean> {
  if (!committing(state.step)) return false;
  const held = await d.held();
  if (held?.key.proof === (await keyProofOf(d.provider, state.dataKey)))
    return false;
  return (await d.api.me()).pocket.keyEpoch >= state.epoch;
}

/**
 * Whether the Pocket, once at the change's epoch, is there under its key:
 * `ours`, its commit landed, heard or not; `another`, a device that changed
 * the key first; null, not there yet, or nobody can say. The step proves
 * nothing: a commit with no answer can land after the change went back to its
 * upload. This phone's key is the last one shown again, unless it is `ours`.
 */
async function place(
  d: SettleDeps,
  state: SavedRotation,
  held: HeldKey,
  pocketId: Id,
): Promise<"ours" | "another" | null> {
  const proof = await keyProofOf(d.provider, state.dataKey);
  if (held.proof === proof) return null;
  // This phone was given another key of that epoch since.
  if (held.epoch >= state.epoch) return "another";
  const { keyEpoch } = (await d.api.me()).pocket;
  if (keyEpoch < state.epoch) return null;
  const answer = await ownsKey(d.api, { epoch: keyEpoch, proof });
  if (answer === true) return "ours";
  await ownsKey(d.api, held);
  if (answer === false) return "another";
  // No key on the relay's record: a row that opens says it.
  const deps = { provider: d.provider, api: d.api, pocketId };
  const asked = committing(state.step);
  const at = asked ? state : { ...state, step: "commit" as const };
  if ((await showSavedKey(deps, at, held)) === "shown") return "ours";
  return asked ? null : "another";
}

async function settle(d: SettleDeps): Promise<RotationState | null> {
  const saved = await d.rotations.read();
  const waiting = saved ? [] : await d.rotations.aside();
  if (!saved && waiting.length === 0) return null;
  const mine = await d.claim();
  const held = await d.held();
  if (!saved && mine !== "other" && mine !== "none") return null;
  const pocketId = held?.pocketId ?? (await d.api.me()).pocket.id;
  const deps = { provider: d.provider, api: d.api, pocketId };
  if (!saved) {
    const found = await recognisedRotation(deps, waiting, held?.key ?? null);
    if (!found) return null;
    await d.rotations.takeBack(found);
    return found.state;
  }
  if (held && saved.pocketId === pocketId) {
    const found = await place(d, saved, held.key, pocketId);
    if (found === "another") {
      await d.overtaken?.();
      await d.rotations.setAside(saved);
      return null;
    }
    if (found === "ours") {
      if (committing(saved.step)) return saved;
      const landed = { ...saved, step: "commit" as const };
      await d.rotations.save(landed);
      return landed;
    }
  }
  const action = await savedRotationAction(deps, saved, held?.key ?? null);
  if (action === "resume") return saved;
  if (action === "drop") await d.rotations.save(null);
  else await d.rotations.setAside(saved);
  return null;
}

/**
 * Asked while the key is still here, at most `timeoutMs`; the answer is
 * applied by the returned function, once the budget has gone.
 */
export async function rotationAtSignOut(
  d: Pick<SettleDeps, "provider" | "api" | "rotations" | "held"> & {
    timeoutMs: number;
  },
): Promise<() => Promise<void>> {
  const saved = await d.rotations.read();
  if (!saved) return async () => {};
  const held = await d.held().catch(() => null);
  const pocketId = held?.pocketId ?? saved.pocketId;
  let action: "resume" | "drop" | "setAside" = "setAside";
  if (pocketId) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    action = await Promise.race([
      savedRotationAction(
        { provider: d.provider, api: d.api, pocketId },
        saved,
        held?.key ?? null,
      ),
      new Promise<"setAside">((resolve) => {
        timer = setTimeout(() => resolve("setAside"), d.timeoutMs);
      }),
    ])
      // The relay can't be asked: kept.
      .catch(() => "setAside" as const)
      .finally(() => clearTimeout(timer));
  }
  return () =>
    action === "drop"
      ? d.rotations.save(null)
      : d.rotations.setAside(saved, {
          pocketId: action === "resume" ? pocketId : null,
        });
}
