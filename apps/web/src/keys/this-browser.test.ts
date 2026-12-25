// The Pocket a removed browser's page signs out of (B4): the one the gate
// noted, else the browser's only store.
import type { Id } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { noteChanged, noteThisBrowser, thisBrowser } from "./this-browser";

const POCKET = "0193a5b2-7c00-7000-8000-0000000000aa" as Id;
const DEVICE = "0193a5b2-7c00-7000-8000-0000000000bb" as Id;

function items() {
  const kept = new Map<string, string>();
  return {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
  };
}
const stores = (...names: string[]) => ({
  databases: async () => names.map((name) => ({ name, version: 1 })),
});

describe("thisBrowser", () => {
  it("is the Pocket and the device the gate noted last", async () => {
    const kept = items();
    noteThisBrowser({ pocketId: POCKET, deviceId: DEVICE }, kept);
    const here = { pocketId: POCKET, deviceId: DEVICE };
    expect(
      await thisBrowser(
        () => kept,
        stores(`pocket-store-${POCKET}`, "pocket-store-b"),
      ),
    ).toEqual(here);
    // A browser that can't list its databases: the note alone.
    expect(
      await thisBrowser(() => kept, {
        databases: async () => {
          throw new Error("unsupported");
        },
      }),
    ).toEqual(here);
  });

  it("a note whose copy is gone (signed out since) names nothing", async () => {
    const kept = items();
    noteThisBrowser({ pocketId: POCKET, deviceId: DEVICE }, kept);
    expect(await thisBrowser(() => kept, stores("pocket-keys"))).toBeNull();
  });

  it("never noted: the browser's only store names its Pocket", async () => {
    expect(
      await thisBrowser(
        () => items(),
        stores("pocket-keys", `pocket-store-${POCKET}`),
      ),
    ).toEqual({ pocketId: POCKET, deviceId: null });
  });

  it("no store, two stores or storage refused: none it can name", async () => {
    expect(await thisBrowser(() => items(), stores("pocket-keys"))).toBeNull();
    expect(
      await thisBrowser(
        () => items(),
        stores("pocket-store-a", "pocket-store-b"),
      ),
    ).toBeNull();
    expect(
      await thisBrowser(() => items(), {
        databases: async () => {
          throw new Error("refused");
        },
      }),
    ).toBeNull();
  });

  it("answers all the same where databases can't be listed or storage is refused", async () => {
    const old = {} as Pick<IDBFactory, "databases">;
    expect(await thisBrowser(() => items(), old)).toBeNull();
    const refused = () => {
      throw new Error("SecurityError");
    };
    expect(await thisBrowser(refused, stores("pocket-store-a"))).toEqual({
      pocketId: "a",
      deviceId: null,
    });
  });
});

describe("the note, as another tab hears it change", () => {
  const key = "pocket.keys.here";
  it("removed: signed out; another Pocket's: another account; this one's: nothing", () => {
    expect(noteChanged({ key, newValue: null }, POCKET)).toBe("signedOut");
    const note = (pocketId: string) =>
      JSON.stringify({ pocketId, deviceId: "d" });
    expect(noteChanged({ key, newValue: note("other") }, POCKET)).toBe(
      "wrongPocket",
    );
    expect(noteChanged({ key, newValue: note(POCKET) }, POCKET)).toBeNull();
    expect(noteChanged({ key: "else", newValue: null }, POCKET)).toBeNull();
  });
});
