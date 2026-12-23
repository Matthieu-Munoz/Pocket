// What was typed in Add survives Android closing the app (AN-40): kept
// where the phone's keys are, for a day, for the Pocket it was typed in.

import type { Id, IsoDate } from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import type { Draft } from "./draft";
import { createKeptDraft, KEPT_DRAFT_ITEM, KEPT_FOR_MS } from "./kept-draft";

const POCKET = "01939a00-0000-7000-8000-000000000001" as Id;
const OTHER = "01939a00-0000-7000-8000-000000000002" as Id;
const today = "2026-12-10" as IsoDate;
const draft: Draft = {
  type: "expense",
  refund: true,
  amount: "42,5",
  prefill: null,
  lineId: null,
  accountId: X.accounts.compteCourant,
  accountByHand: false,
  paidFromPotId: null,
  fromPotId: null,
  toAccountId: null,
  toPotId: null,
  date: today,
  dateByHand: false,
  countsFor: null,
  description: "Marché",
  tags: ["vacances"],
  name: "",
  emoji: null,
};

function phone() {
  const items = new Map<string, string>();
  const clock = { at: 1_000_000 };
  const kept = createKeptDraft(
    {
      getItemAsync: async (k) => items.get(k) ?? null,
      setItemAsync: async (k, v) => {
        // Slower than a delete: order must hold all the same.
        await new Promise((r) => setTimeout(r, 5));
        items.set(k, v);
      },
      deleteItemAsync: async (k) => {
        items.delete(k);
      },
    },
    () => clock.at,
  );
  return { items, clock, kept };
}

describe("the kept draft", () => {
  it("comes back as it was, with the day it was typed", async () => {
    const { kept } = phone();
    await kept.keep({ pocketId: POCKET, today, draft });
    expect(await kept.read(POCKET)).toEqual({ today, draft });
  });
  it("not after a day, nor in another Pocket, and is then forgotten", async () => {
    const { kept, clock, items } = phone();
    await kept.keep({ pocketId: POCKET, today, draft });
    expect(await kept.read(OTHER)).toBeNull();
    expect(items.has(KEPT_DRAFT_ITEM)).toBe(false);
    await kept.keep({ pocketId: POCKET, today, draft });
    clock.at += KEPT_FOR_MS + 1;
    expect(await kept.read(POCKET)).toBeNull();
    expect(items.has(KEPT_DRAFT_ITEM)).toBe(false);
  });
  it("cleared just after it was kept, it is gone", async () => {
    const { kept, items } = phone();
    const first = kept.keep({ pocketId: POCKET, today, draft });
    await Promise.all([first, kept.clear()]);
    expect(items.size).toBe(0);
  });
  it("unreadable or refused by the phone, it is nothing", async () => {
    const { kept, items } = phone();
    items.set(KEPT_DRAFT_ITEM, "{");
    expect(await kept.read(POCKET)).toBeNull();
    items.set(KEPT_DRAFT_ITEM, JSON.stringify({ v: 1, pocketId: POCKET }));
    expect(await kept.read(POCKET)).toBeNull();
    const refuses = async () => {
      throw new Error("keystore");
    };
    const broken = createKeptDraft({
      getItemAsync: refuses,
      setItemAsync: refuses,
      deleteItemAsync: refuses,
    });
    await broken.keep({ pocketId: POCKET, today, draft });
    await broken.clear();
    expect(await broken.read(POCKET)).toBeNull();
    // The sign-out's wipe must know: it says everything is off the phone.
    await expect(broken.forget()).rejects.toThrow("keystore");
  });
  it("the sign-out's forget: after a keep still being written, and not held by one that failed", async () => {
    const { kept, items } = phone();
    const first = kept.keep({ pocketId: POCKET, today, draft });
    await kept.forget();
    await first;
    expect(items.size).toBe(0);
  });
});
