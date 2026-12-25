// While a page stays shown: one tab of the browser asks which key the Pocket
// is at, every five minutes at most, and the others hear of a change.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { KEY_AGAIN_MS, watchKey } from "./key-watch";

type Page = {
  asked: number;
  show(shown: boolean): void;
  stop(): void;
};
let epoch = 1;
let state = "idle";
let syncMode = "cloud";
let hidden = new Set<EventTarget>();

/** A tab: its document, and what its `GET me` answers. */
function tab(): Page {
  const doc = new EventTarget() as Document;
  Object.defineProperty(doc, "visibilityState", {
    get: () => (hidden.has(doc) ? "hidden" : "visible"),
  });
  const page = { asked: 0 };
  const answer = () => ({ pocket: { keyEpoch: epoch, syncMode } });
  let me = answer();
  const stop = watchKey(
    "p" as never,
    () => ({ sync: { state } }) as never,
    () =>
      ({
        me,
        recheck: async () => {
          page.asked++;
          me = answer();
          return me;
        },
      }) as never,
    doc,
  );
  return Object.assign(page, {
    show(shown: boolean) {
      if (shown) hidden.delete(doc);
      else hidden.add(doc);
      doc.dispatchEvent(new Event("visibilitychange"));
    },
    stop,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  epoch = 1;
  state = "idle";
  syncMode = "cloud";
  hidden = new Set();
  const held = new Set<string>();
  const queue: (() => void)[] = [];
  vi.stubGlobal("navigator", {
    onLine: true,
    locks: {
      request: async (
        name: string,
        { signal }: { signal: AbortSignal },
        run: () => Promise<void>,
      ) => {
        while (held.has(name)) await new Promise<void>((r) => queue.push(r));
        if (signal.aborted) throw new Error("aborted");
        held.add(name);
        await run();
        held.delete(name);
        for (const wake of queue.splice(0)) wake();
      },
    },
  });
  const channels = new Set<{ onmessage: ((e: object) => void) | null }>();
  vi.stubGlobal(
    "BroadcastChannel",
    class {
      onmessage: ((e: object) => void) | null = null;
      constructor() {
        channels.add(this);
      }
      postMessage(data: unknown) {
        for (const c of channels) if (c !== this) c.onmessage?.({ data });
      }
      close() {
        channels.delete(this);
      }
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

it("asks every five minutes while shown, never while hidden", async () => {
  const page = tab();
  await pass(KEY_AGAIN_MS - 1);
  expect(page.asked).toBe(0);
  await pass(1);
  expect(page.asked).toBe(1);
  await pass(KEY_AGAIN_MS);
  expect(page.asked).toBe(2);
  page.show(false);
  await pass(10 * KEY_AGAIN_MS);
  expect(page.asked).toBe(2);
  // Shown again, the page itself reads it: five minutes from there.
  page.show(true);
  await pass(KEY_AGAIN_MS - 1);
  expect(page.asked).toBe(2);
  await pass(1);
  expect(page.asked).toBe(3);
  page.stop();
  await pass(10 * KEY_AGAIN_MS);
  expect(page.asked).toBe(3);
});

it("two pages shown: one asks; the other only once the key changed, or after it is gone, no sooner", async () => {
  const one = tab();
  await pass(60_000);
  const two = tab();
  await pass(3 * KEY_AGAIN_MS);
  expect([one.asked, two.asked]).toEqual([3, 0]);
  epoch = 2;
  await pass(KEY_AGAIN_MS);
  expect([one.asked, two.asked]).toEqual([4, 1]);
  one.show(false);
  await pass(KEY_AGAIN_MS - 120_000);
  expect(two.asked).toBe(1);
  await pass(120_000);
  expect([one.asked, two.asked]).toEqual([4, 2]);
});

it("nothing asked without a connection, and it goes on after", async () => {
  const page = tab();
  Object.assign(navigator, { onLine: false });
  await pass(2 * KEY_AGAIN_MS);
  expect(page.asked).toBe(0);
  Object.assign(navigator, { onLine: true });
  await pass(KEY_AGAIN_MS);
  expect(page.asked).toBe(1);
});

it.each(["offline", "off", "signedOut"])(
  "nothing asked while the sync is %s, and it goes on after",
  async (stopped) => {
    const page = tab();
    state = stopped;
    await pass(2 * KEY_AGAIN_MS);
    expect(page.asked).toBe(0);
    state = "idle";
    await pass(KEY_AGAIN_MS);
    expect(page.asked).toBe(1);
  },
);

it("nothing asked with sync off", async () => {
  syncMode = "local";
  const page = tab();
  await pass(2 * KEY_AGAIN_MS);
  expect(page.asked).toBe(0);
});
