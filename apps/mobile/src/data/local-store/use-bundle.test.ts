// `useBundle` under the React Compiler (mobile-rewire-plan's emulator find:
// Plan kept 60 € after a 70 € override). The store's state is mutated in
// place, so the compiled memo must be keyed on the store's change count,
// read inside the build; a count only listed in the deps is dropped by the
// compiler and a mounted screen never sees a write. Run here on the hook
// as the app's build compiles it (src/test/react-compiler.ts).
import { fileURLToPath } from "node:url";
import type { LocalState } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { hookRenders } from "@/test/react-compiler";

type Hooks = {
  useBundle<T>(build: (state: LocalState) => T): T | null;
};

const FILE = fileURLToPath(new URL("./index.ts", import.meta.url));

/** A ready store whose state the test mutates, as a write does. */
function fakeController() {
  const state = { n: 1 } as unknown as LocalState & { n: number };
  const phase = { phase: "ready", store: { state } };
  let version = 0;
  let stateVersion = 0;
  return {
    state,
    controller: {
      open: async () => phase,
      subscribe: () => () => {},
      getPhase: () => phase,
      getVersion: () => version,
      getStateVersion: () => stateVersion,
      getSyncStatus: () => ({ state: "idle" }),
    },
    /** A write: the state changes in place, then the store tells. */
    write(n: number) {
      state.n = n;
      version++;
      stateVersion++;
    },
    /** A sync status change: nothing in the state moved. */
    status() {
      version++;
    },
  };
}

function load() {
  const fake = fakeController();
  const { module, render, code } = hookRenders<Hooks>(FILE, {
    "./device": { localController: () => fake.controller },
  });
  let builds = 0;
  const build = (state: LocalState) => {
    builds++;
    return (state as LocalState & { n: number }).n;
  };
  return {
    fake,
    code,
    builds: () => builds,
    view: () => render(() => module.useBundle(build)),
  };
}

describe("useBundle under the React Compiler", () => {
  it("is compiled (memoized by the compiler, not left as written)", () => {
    expect(load().code).toContain("react/compiler-runtime");
  });

  it("rebuilds after a write to the same state object", () => {
    const t = load();
    expect(t.view()).toBe(1);
    t.fake.write(2);
    expect(t.view()).toBe(2);
    t.fake.write(3);
    expect(t.view()).toBe(3);
  });

  it("builds once per change, not on every render", () => {
    const t = load();
    t.view();
    t.view();
    expect(t.builds()).toBe(1);
    t.fake.write(2);
    t.view();
    t.view();
    expect(t.builds()).toBe(2);
  });

  it("doesn't rebuild on a sync status change (the state didn't move)", () => {
    const t = load();
    t.view();
    t.fake.status();
    t.fake.status();
    expect(t.view()).toBe(1);
    expect(t.builds()).toBe(1);
  });
});
