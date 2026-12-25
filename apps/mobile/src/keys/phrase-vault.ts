// The 12 words on the phone until they are noted (recovery-phrase.md § When:
// Home's banner, _Réglages › Mots de récupération_): one SecureStore item,
// beside the data key's, for the Pocket they belong to. They stay once
// noted (_Mots de récupération_ shows them again); `noted` hides the banner.
import type { Id } from "@pocket/shared";
import type { SecureStoreLike } from "@/data/local-store/key-store";

export const PHRASE_ITEM = "pocket.phrase.v1";
const OPTIONS = { requireAuthentication: false };

export type KeptPhrase = {
  words: string[];
  noted: boolean;
  /** They didn't open the envelope the relay gave: kept, and told as to check. */
  doubted?: true;
};

export type PhraseVault = {
  read(pocketId: Id): Promise<KeptPhrase | null>;
  /** New words start not noted; words put back (a refused change) say whether they were. */
  keep(
    pocketId: Id,
    words: string[],
    options?: { noted?: boolean },
  ): Promise<void>;
  markNoted(pocketId: Id): Promise<void>;
  /** The relay's envelope doesn't open with them (`true`), or does again. */
  doubt(pocketId: Id, doubted: boolean): Promise<void>;
  forget(): Promise<void>;
};

type Stored = { v: 1; pocketId: Id } & KeptPhrase;

function parse(raw: string | null): Stored | null {
  if (raw === null) return null;
  try {
    const value = JSON.parse(raw) as Partial<Stored>;
    if (
      value.v !== 1 ||
      typeof value.pocketId !== "string" ||
      !Array.isArray(value.words) ||
      typeof value.noted !== "boolean"
    ) {
      return null;
    }
    return value as Stored;
  } catch {
    return null;
  }
}

export function createPhraseVault(secure: SecureStoreLike): PhraseVault {
  const load = async () =>
    parse(await secure.getItemAsync(PHRASE_ITEM, OPTIONS));
  const write = (s: Stored) =>
    secure.setItemAsync(PHRASE_ITEM, JSON.stringify(s), OPTIONS);
  return {
    async read(pocketId) {
      const s = await load();
      return s && s.pocketId === pocketId
        ? {
            words: s.words,
            noted: s.noted,
            ...(s.doubted === true ? { doubted: true as const } : {}),
          }
        : null;
    },
    keep: (pocketId, words, options) =>
      write({
        v: 1,
        pocketId,
        words: [...words],
        noted: options?.noted ?? false,
      }),
    async markNoted(pocketId) {
      const s = await load();
      if (s && s.pocketId === pocketId) await write({ ...s, noted: true });
    },
    async doubt(pocketId, doubted) {
      const s = await load();
      if (s?.pocketId !== pocketId || (s.doubted === true) === doubted) return;
      const { doubted: _, ...rest } = s;
      await write(doubted ? { ...rest, doubted: true } : rest);
    },
    forget: () => secure.deleteItemAsync(PHRASE_ITEM, OPTIONS),
  };
}
