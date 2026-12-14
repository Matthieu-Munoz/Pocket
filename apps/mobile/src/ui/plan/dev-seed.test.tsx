// `pocket://dev/seed-local` (local-first plan, wave LC): a development door
// that puts the example world into the phone's local store by one command
// (`legacy.import`), so the screens can be checked on the emulator before
// the first run exists. Absent from a release build (Global Constraints).
// (Kept out of src/app: every file there is a route, tests included.)
import type { CommandInput, Id, LocalState } from "@pocket/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LocalPhase } from "@/data/local-store";
import type { DataKeyEntry } from "@/data/local-store/key-store";
import { render } from "@/test/native-host";
import { type SeedDeps, seedExampleWorld } from "./dev-seed";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Redirect: ({ href }: { href: string }) => (
      <View testID={`redirect:${href}`} />
    ),
  };
});
vi.mock("@/ui/plan/DevSeed", async () => {
  const { View } = await import("@/test/native-host");
  return { DevSeed: () => <View testID="seed" /> };
});

const { default: SeedLocalRoute } = await import("@/app/dev/seed-local");

afterEach(() => vi.unstubAllGlobals());

describe("pocket://dev/seed-local", () => {
  it("is absent from a release build: it redirects home", () => {
    vi.stubGlobal("__DEV__", false);
    const tree = render(<SeedLocalRoute />);
    expect(tree.nodes.map((n) => n.props.testID)).toEqual(["redirect:/"]);
  });

  it("runs in a dev build", () => {
    vi.stubGlobal("__DEV__", true);
    const tree = render(<SeedLocalRoute />);
    expect(tree.nodes.map((n) => n.props.testID)).toEqual(["seed"]);
  });
});

/** A store that records the commands it is given. */
function fakeStore() {
  const sent: CommandInput[] = [];
  const store = {
    state: {} as LocalState,
    run: async (command: CommandInput) => {
      sent.push(command);
      return { writes: [], result: { records: 321 }, notes: [] };
    },
  };
  return { sent, store };
}

function deps(phase: LocalPhase["phase"]) {
  const { sent, store } = fakeStore();
  const started: DataKeyEntry[] = [];
  let n = 0;
  const d: SeedDeps = {
    open: async () =>
      (phase === "ready" ? { phase, store } : { phase }) as LocalPhase,
    start: async (entry) => {
      started.push(entry);
      return store as never;
    },
    newId: () => `01939a00-0000-7000-8000-0000000000${10 + n++}` as Id,
    randomBytes: (k) => new Uint8Array(k).fill(7),
  };
  return { d, sent, started };
}

describe("seedExampleWorld", () => {
  it("an open store: the example world as one legacy.import", async () => {
    const { d, sent, started } = deps("ready");
    await expect(seedExampleWorld(d)).resolves.toEqual({
      ok: true,
      records: 321,
    });
    expect(started).toEqual([]);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.type).toBe("legacy.import");
  });

  it("no key yet (before the first run): a new Pocket's key, then the import", async () => {
    const { d, sent, started } = deps("noKey");
    await expect(seedExampleWorld(d)).resolves.toMatchObject({ ok: true });
    expect(started).toHaveLength(1);
    expect(started[0]?.epoch).toBe(1);
    expect(started[0]?.dataKey).toHaveLength(32);
    expect(started[0]?.pocketId).not.toBe(started[0]?.deviceId);
    expect(sent.map((c) => c.type)).toEqual(["legacy.import"]);
  });

  it("empty: a new Pocket's key and nothing imported (setup from its first step)", async () => {
    const { d, sent, started } = deps("noKey");
    await expect(seedExampleWorld(d, { empty: true })).resolves.toEqual({
      ok: true,
      records: 0,
    });
    expect(started).toHaveLength(1);
    expect(sent).toEqual([]);
  });

  it("empty on a store that already holds a budget: left as it is", async () => {
    const { d, sent } = deps("ready");
    await expect(seedExampleWorld(d, { empty: true })).resolves.toEqual({
      ok: false,
      reason: "ready",
    });
    expect(sent).toEqual([]);
  });

  it("a store whose key is missing is left alone (restore's to decide)", async () => {
    const { d, sent, started } = deps("keyMissing");
    await expect(seedExampleWorld(d)).resolves.toEqual({
      ok: false,
      reason: "keyMissing",
    });
    expect(started).toEqual([]);
    expect(sent).toEqual([]);
  });
});
