// What a launch opens (onboarding design § Who sees what), decided once, on
// Accueil, when what this phone holds is the whole Pocket.
import type { Settings } from "@pocket/shared";
import { beforeEach, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";

type Sync = { state: string; pulled?: boolean };
const phone = vi.hoisted(() => ({
  settings: null as null | Pick<Settings, "setupStep" | "setupDoneAt">,
  pathname: "/",
  sync: { state: "idle", pulled: true } as Sync,
  tour: false,
  push: vi.fn(),
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({
  router: { push: phone.push },
  usePathname: () => phone.pathname,
}));
vi.mock("@/data/local-store", () => ({ useRelaySync: () => phone.sync }));
vi.mock("../plan/pocket-store", () => ({
  useStoreView: () => phone.settings,
}));
vi.mock("../discover/device-record", () => ({
  readDiscovery: () => ({ tour: phone.tour }),
}));

const { useFirstRun } = await import("./useFirstRun");
const Root = () => {
  useFirstRun();
  return null;
};
const NEW = { setupStep: "start-day", setupDoneAt: null } as const;

beforeEach(() => {
  phone.settings = NEW;
  phone.pathname = "/";
  phone.sync = { state: "idle", pulled: true };
  phone.tour = false;
  phone.push.mockClear();
});

/** The app through these moments, one after the other. */
async function run(...moments: Partial<typeof phone>[]) {
  const app = await mount(<Root />);
  for (const moment of moments) {
    Object.assign(phone, moment);
    await app.rerender(<Root />);
  }
  await app.unmount();
  return phone.push.mock.calls.map(([to]) => to);
}

it("opens the tour, once in the run", async () => {
  expect(await run({ pathname: "/tour" }, { pathname: "/" })).toEqual([
    "/tour",
  ]);
});

it("opens setup once the tour was seen here, and nothing once setup began", async () => {
  phone.tour = true;
  expect(await run()).toEqual(["/setup/start-day"]);
  phone.push.mockClear();
  phone.tour = false;
  phone.settings = { setupStep: "accounts", setupDoneAt: null };
  expect(await run()).toEqual([]);
});

it.each([
  "/first-run",
  "/phrase",
  "/phrase/verify",
  "/pair/scan",
  "/sign-in",
  "/restore",
  "/migration",
])("waits while %s is shown: the words come first", async (pathname) => {
  phone.pathname = pathname;
  expect(await run({})).toEqual([]);
  phone.pathname = pathname;
  expect(await run({ pathname: "/" })).toEqual(["/tour"]);
});

it("waits for the first whole pull: a phone added to a Pocket has its setup in it", async () => {
  phone.sync = { state: "sending", pulled: false };
  expect(
    await run({
      sync: { state: "idle", pulled: true },
      settings: { setupStep: null, setupDoneAt: "2026-12-10T10:00:00.000Z" },
    }),
  ).toEqual([]);
  phone.settings = NEW;
  phone.sync = { state: "sending", pulled: false };
  expect(await run({ sync: { state: "idle", pulled: true } })).toEqual([
    "/tour",
  ]);
});

it("a Pocket kept on this phone has nothing to wait for", async () => {
  phone.sync = { state: "local", pulled: false };
  expect(await run()).toEqual(["/tour"]);
});

it("leaves a launch by the Add shortcut where it is", async () => {
  phone.pathname = "/add";
  expect(await run({ pathname: "/" })).toEqual([]);
});
