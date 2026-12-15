// S9 (Phase 7, security pass): no `pocket://` link writes anything without a
// tap. `+native-intent.tsx` keeps an allowlist (the root, the quick-add
// shortcut, the reminders' links, and the dev doors in the builds that hold
// them) and sends every other link Home. One test per route of the root
// stack (`routes.ts`), so a new screen can't be opened by a link unchecked.
import type { MonthKey, Settings } from "@pocket/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OPEN_ROUTES, SIGNED_IN_ROUTES } from "./routes";

const DONE: Pick<Settings, "setupStep" | "setupDoneAt"> = {
  setupStep: "already",
  setupDoneAt: "2026-07-05T10:00:00.000Z",
};

vi.mock("@/notifications/link-context", () => ({
  currentLinkContext: async () => ({
    settings: DONE,
    monthToClose: "2026-11" as MonthKey,
  }),
}));

const { redirectSystemPath } = await import("@/app/+native-intent");

const ID = "0b6c8f8e-2f4e-4c1a-9a51-3d1f8b0c7e21";

/** A link to the route, its dynamic segments filled in. */
function linkTo(route: string): string {
  const path = route
    .replace(/\/index$/, "")
    .replace("[month]", "2026-11")
    .replace("[step]", "accounts")
    .replace("[id]", ID);
  return `pocket://${path}`;
}

/** The tabs group: each tab's own link. */
const TABS = ["", "activity", "plan", "accounts"];

/** What a link to each route opens in a release build. */
const RELEASE: Record<string, string> = {
  "(tabs)": "/",
  add: "/add?via=shortcut",
};

async function go(path: string, initial = false) {
  return await redirectSystemPath({ path, initial });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("+native-intent, the allowlist (S9)", () => {
  for (const route of [...SIGNED_IN_ROUTES, ...OPEN_ROUTES]) {
    it(`release build: a link to ${route} opens ${RELEASE[route] ?? "Home"}`, async () => {
      vi.stubGlobal("__DEV__", false);
      if (route === "(tabs)") {
        for (const tab of TABS) expect(await go(`pocket://${tab}`)).toBe("/");
        return;
      }
      if (route === "add") {
        // `/add` itself isn't the shortcut's link: Home.
        expect(await go(linkTo(route))).toBe("/");
        expect(await go("pocket://ajouter")).toBe("/add?via=shortcut");
        return;
      }
      expect(await go(linkTo(route))).toBe("/");
      expect(await go(linkTo(route), true)).toBe("/");
    });
  }

  it("the writing screens never open from a link, with any query", async () => {
    vi.stubGlobal("__DEV__", false);
    for (const path of [
      "pocket://sync/upload",
      "pocket://sync/upload?keep=1",
      "pocket:///sync/upload?keep=1",
      "/sync/upload",
      "sync/upload",
      "pocket://migration",
      "pocket://SYNC/UPLOAD",
      "pocket://ajouter/../sync/upload",
      "pocket://dev/seed-local",
      "pocket://dev/pair?payload=x",
    ]) {
      expect(await go(path), path).toBe("/");
    }
  });

  it("the root opens Home", async () => {
    vi.stubGlobal("__DEV__", false);
    for (const path of ["pocket://", "pocket:///", "/", "", "pocket://?x=1"]) {
      expect(await go(path), path).toBe("/");
    }
  });

  it("the shortcut and the reminders keep their links", async () => {
    vi.stubGlobal("__DEV__", false);
    expect(await go("pocket://ajouter")).toBe("/add?via=shortcut");
    expect(await go(`pocket://ajouter?pot=${ID}`)).toBe(`/add?pot=${ID}`);
    expect(await go("pocket://ajouter?pot=nope")).toBe("/add?via=shortcut");
    expect(await go("pocket://point")).toBe("/check-in");
    expect(await go("pocket://cloture")).toBe("/close/2026-11");
  });

  it("a development build opens its dev doors, and nothing else more", async () => {
    vi.stubGlobal("__DEV__", true);
    expect(await go("pocket:///kit")).toBe("/kit");
    expect(await go("pocket://dev/crypto-selftest")).toBe(
      "/dev/crypto-selftest",
    );
    expect(await go("pocket://dev/seed-local")).toBe("/dev/seed-local");
    expect(await go("pocket://dev/pair?payload=pocket:pair:v1:abc")).toBe(
      "/dev/pair?payload=pocket:pair:v1:abc",
    );
    expect(await go("pocket://dev/store-bench?mode=views&runs=5")).toBe(
      "/dev/store-bench?mode=views&runs=5",
    );
    expect(await go("pocket://sync/upload")).toBe("/");
    expect(await go("pocket://migration")).toBe("/");
    // A development client's own link (home-ready.ts) passes through.
    const client =
      "exp+pocket://expo-development-client/?url=http%3A%2F%2F10.0.2.2%3A8081";
    expect(await go(client)).toBe(client);
  });

  it("the emulator's bench release build opens the store bench only", async () => {
    vi.stubGlobal("__DEV__", false);
    vi.stubEnv("EXPO_PUBLIC_POCKET_BENCH", "1");
    expect(await go("pocket://dev/store-bench?mode=open")).toBe(
      "/dev/store-bench?mode=open",
    );
    expect(await go("pocket://dev/seed-local")).toBe("/");
    expect(await go("pocket:///kit")).toBe("/");
  });

  it("a development client's link is Home in a release build", async () => {
    vi.stubGlobal("__DEV__", false);
    expect(
      await go("exp+pocket://expo-development-client/?url=http%3A%2F%2Fx"),
    ).toBe("/");
  });
});
