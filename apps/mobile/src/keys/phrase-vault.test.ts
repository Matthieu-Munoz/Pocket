import type { Id } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import type { SecureStoreLike } from "@/data/local-store/key-store";
import { createPhraseVault, PHRASE_ITEM } from "./phrase-vault";

const POCKET = "0190a000-0000-7000-8000-000000000001" as Id;
const OTHER = "0190a000-0000-7000-8000-000000000002" as Id;
const WORDS = Array.from({ length: 12 }, (_, i) => `mot${i}`);

function memory(): SecureStoreLike & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItemAsync: async (k) => items.get(k) ?? null,
    setItemAsync: async (k, v) => {
      items.set(k, v);
    },
    deleteItemAsync: async (k) => {
      items.delete(k);
    },
  };
}

describe("the phone's 12 words", () => {
  it("keeps them in SecureStore, not noted, until the three words are typed back", async () => {
    const secure = memory();
    const vault = createPhraseVault(secure);
    expect(await vault.read(POCKET)).toBeNull();
    await vault.keep(POCKET, WORDS);
    expect(secure.items.has(PHRASE_ITEM)).toBe(true);
    expect(await vault.read(POCKET)).toEqual({ words: WORDS, noted: false });
    await vault.markNoted(POCKET);
    expect(await vault.read(POCKET)).toEqual({ words: WORDS, noted: true });
  });

  it("belong to one Pocket: another's reads nothing", async () => {
    const vault = createPhraseVault(memory());
    await vault.keep(POCKET, WORDS);
    expect(await vault.read(OTHER)).toBeNull();
  });

  it("new words start not noted again", async () => {
    const vault = createPhraseVault(memory());
    await vault.keep(POCKET, WORDS);
    await vault.markNoted(POCKET);
    await vault.keep(POCKET, [...WORDS].reverse());
    expect((await vault.read(POCKET))?.noted).toBe(false);
  });

  it("words put back keep whether they were noted", async () => {
    const vault = createPhraseVault(memory());
    await vault.keep(POCKET, WORDS, { noted: true });
    expect(await vault.read(POCKET)).toEqual({ words: WORDS, noted: true });
  });

  it("an unreadable item reads as none, and forget removes it", async () => {
    const secure = memory();
    secure.items.set(PHRASE_ITEM, "{not json");
    const vault = createPhraseVault(secure);
    expect(await vault.read(POCKET)).toBeNull();
    await vault.keep(POCKET, WORDS);
    await vault.forget();
    expect(secure.items.has(PHRASE_ITEM)).toBe(false);
  });
});
