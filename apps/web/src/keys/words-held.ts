// The 12 words this browser keeps, checked against the Pocket's recovery
// envelope. Words that don't open it may be out of date, or the answer may
// be wrong: they stay, marked as to check, and no screen shows them as good
// (`forgetWordsThatDontOpen`). They go only when other words, `opened`, just
// opened that envelope. Words that open it again are good again.
import {
  type ApiClient,
  type CryptoProvider,
  forgetWordsThatDontOpen,
  type Id,
} from "@pocket/shared";
import type { PhraseVault } from "./vault";

export type HeldWordsDeps = {
  provider: CryptoProvider;
  api: Pick<ApiClient, "keysEnvelopeGet">;
  vault: Pick<PhraseVault, "read" | "forget" | "doubt">;
  /** The vault changed: what shows the words reads them again. */
  changed(): void;
};

/** The words held, how to forget them and how to mark them, for the shared checks. */
export function heldWords(
  d: Pick<HeldWordsDeps, "vault" | "changed">,
  pocketId: Id,
  opened?: readonly string[],
) {
  return {
    opened,
    words: async () => (await d.vault.read(pocketId))?.words ?? null,
    forgetWords: async () => {
      await d.vault.forget(pocketId);
      d.changed();
    },
    doubtWords: async () => {
      await d.vault.doubt(pocketId, true);
      d.changed();
    },
  };
}

/** Checks them now; rejects offline, nothing changed. Whether they still show as good. */
export async function checkHeldWords(
  d: HeldWordsDeps,
  pocketId: Id,
  opened?: readonly string[],
): Promise<boolean> {
  const held = heldWords(d, pocketId, opened);
  let good = true;
  const bad = (then: () => Promise<void>) => async () => {
    good = false;
    await then();
  };
  await forgetWordsThatDontOpen({
    provider: d.provider,
    api: d.api,
    ...held,
    forgetWords: bad(held.forgetWords),
    doubtWords: bad(held.doubtWords),
  });
  if (good && (await d.vault.read(pocketId))?.doubted) {
    await d.vault.doubt(pocketId, false);
    d.changed();
  }
  return good;
}
