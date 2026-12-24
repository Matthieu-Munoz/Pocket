import {
  ApiError,
  type Id,
  keyProofOf,
  type MeResponse,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { CLAIM_AGAIN_MS, createClaim } from "./claim";

const provider = webCryptoProvider(globalThis.crypto);
const POCKET = "0190a000-0000-7000-8000-000000000001" as Id;
const DEVICE = "0190a000-0000-7000-8000-0000000000d1" as Id;

function world() {
  const entry = (fill: number, epoch = 1) => ({
    pocketId: POCKET,
    deviceId: DEVICE,
    epoch,
    dataKey: new Uint8Array(32).fill(fill),
  });
  const w = {
    entry,
    kept: entry(5) as ReturnType<typeof entry> | null,
    pocket: POCKET,
    unsettled: false,
    stopped: false,
    newCopy: false,
    now: 0,
    answer: { confirmed: true, allUpdated: true } as {
      confirmed: boolean;
      allUpdated: boolean;
    },
    refuses: null as Error | null,
    shown: [] as object[],
    repairs: [] as boolean[],
  };
  const ensure = createClaim({
    provider,
    api: {
      devicesKey: (async ({ body }: { body: object }) => {
        w.shown.push(body);
        if (w.refuses) throw w.refuses;
        return w.answer;
      }) as never,
    },
    key: async () => w.kept,
    device: async () => ({
      me: {
        pocket: { id: w.pocket },
        devices: [
          { id: DEVICE, stoppedAt: w.stopped ? "2026-12-24T10:00:00Z" : null },
        ],
      } as MeResponse,
      deviceId: DEVICE,
    }),
    unsettled: () => w.unsettled,
    newCopy: () => w.newCopy,
    setRepairsAllowed: (_, allowed) => void w.repairs.push(allowed),
    now: () => w.now,
  });
  return { w, ensure };
}

describe("this phone's key shown to the relay", () => {
  it("shows the key kept, with its epoch; once settled, not again", async () => {
    const { w, ensure } = world();
    expect(await ensure()).toBe("held");
    const proof = await keyProofOf(provider, w.entry(5).dataKey);
    expect(w.shown).toEqual([{ epoch: 1, proof }]);
    w.now += CLAIM_AGAIN_MS * 2;
    expect(await ensure()).toBe("held");
    expect(w.shown).toHaveLength(1);
    expect(w.repairs).toEqual([true]);
    // Another key kept: that one is shown.
    w.kept = w.entry(6, 2);
    await ensure();
    expect(w.shown).toHaveLength(2);
  });

  it.each([
    [{ confirmed: false, allUpdated: false }, "unconfirmed"],
    [{ confirmed: true, allUpdated: false }, "held"],
  ])(
    "an answer that may change (%o) is asked for again after a while, and allows no repair",
    async (answer, claim) => {
      const { w, ensure } = world();
      w.answer = answer;
      expect(await ensure()).toBe(claim);
      await ensure();
      expect(w.shown).toHaveLength(1);
      w.now += CLAIM_AGAIN_MS;
      await ensure();
      expect(w.shown).toHaveLength(2);
      expect(w.repairs).toEqual([false, false]);
    },
  );

  it.each(["epoch_stale", "key_refused"] as const)(
    "%s is an answer: the Pocket has another key",
    async (code) => {
      const { w, ensure } = world();
      w.refuses = new ApiError(409, code, "refused");
      expect(await ensure()).toBe("other");
      expect(w.repairs).toEqual([false]);
    },
  );

  it("isn't shown again once a saved rotation's own key was, until another key is kept", async () => {
    const { w, ensure } = world();
    w.refuses = new ApiError(409, "epoch_stale", "stale");
    expect(await ensure()).toBe("other");
    ensure.savedKeyShown(true);
    w.now += CLAIM_AGAIN_MS * 2;
    expect(await ensure({ again: true })).toBe("other");
    expect(w.shown).toHaveLength(1);
    // The rotation's switch: its key is the one kept, and shown.
    w.refuses = null;
    w.kept = w.entry(6, 2);
    expect(await ensure()).toBe("held");
    expect(w.shown).toHaveLength(2);
    // No such rotation any more: the first key is a key like any other.
    ensure.savedKeyShown(false);
    w.kept = w.entry(5);
    await ensure();
    expect(w.shown).toHaveLength(3);
  });

  it("offline there is no answer: it rejects, and asks again at once next time", async () => {
    const { w, ensure } = world();
    w.refuses = new ApiError(0, "network", "down");
    await expect(ensure()).rejects.toMatchObject({ code: "network" });
    w.refuses = null;
    expect(await ensure()).toBe("held");
  });

  it("nothing to show: no key, or a new Pocket's whose envelope isn't up yet", async () => {
    const { w, ensure } = world();
    w.unsettled = true;
    expect(await ensure()).toBe("none");
    w.unsettled = false;
    w.kept = null;
    expect(await ensure()).toBe("none");
    expect(w.shown).toEqual([]);
  });

  it("another account's session: the key isn't shown to it", async () => {
    const { w, ensure } = world();
    w.pocket = "0190a000-0000-7000-8000-000000000002" as Id;
    await expect(ensure()).rejects.toMatchObject({ code: "wrong_pocket" });
    expect(w.shown).toEqual([]);
  });

  it("a stopped phone asks to be let back in for a new copy only", async () => {
    const { w, ensure } = world();
    w.stopped = true;
    await ensure();
    expect(w.shown[0]).not.toHaveProperty("restart");
    w.newCopy = true;
    await ensure({ again: true });
    expect(w.shown[1]).toMatchObject({ restart: true });
    w.stopped = false;
    await ensure({ again: true });
    expect(w.shown[2]).not.toHaveProperty("restart");
  });

  it("two askers at once share one request", async () => {
    const { w, ensure } = world();
    const both = vi.fn();
    await Promise.all([ensure().then(both), ensure().then(both)]);
    expect(both).toHaveBeenCalledTimes(2);
    expect(w.shown).toHaveLength(1);
  });
});
