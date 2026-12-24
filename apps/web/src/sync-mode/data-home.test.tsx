import type { MeResponse } from "@pocket/shared";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { DataHomeScreen } from "./data-home";
import { SYNC_MODE_COPY as C } from "./logic";

// Capture the stopped browser's real handler. No DOM, store or navigation.
const tab = vi.hoisted(() => ({
  count: vi.fn<() => Promise<number>>(),
  wipe: vi.fn(async () => {}),
  click: vi.fn<() => void>(),
  notice: vi.fn(),
}));
vi.mock("react-dom", async (load) => ({
  ...(await load<typeof import("react-dom")>()),
  createPortal: (element: unknown) => element,
}));
vi.mock("@/local", () => ({
  useOptionalStoreActions: () => null,
  useOptionalStoreSelect: () => 0,
}));
vi.mock("@/local/react", () => ({
  useToday: () => "2026-12-11",
  useLocalUnsentKnown: () => true,
  useLocalUnsent: () => tab.count,
  useLocalWipe: () => tab.wipe,
}));
vi.mock("@/ui/settings/account-section", () => ({ SignOutDialog: () => null }));
vi.mock("@/ui/system/dialog", () => ({ Dialog: () => null }));
vi.mock("@/ui/system/snackbar", () => ({
  SnackbarProvider: ({ children }: { children: ReactNode }) => children,
  useSnackbar: () => ({ show: tab.notice }),
}));
vi.mock("@/ui/system/button", () => ({
  Button: ({
    children,
    onClick,
  }: {
    children: string;
    onClick: () => void;
  }) => {
    if (children === C.addThisBrowser) tab.click.mockImplementation(onClick);
    return null;
  },
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ["pending keep", null, 0],
  ["newly kept rows", 2, 0],
  ["verified empty outbox", 0, 1],
] as const)(
  "re-adding this browser with a zero live count and %s",
  async (_, count, wipes) => {
    const reload = vi.fn();
    vi.stubGlobal("document", { body: {} });
    vi.stubGlobal("window", { location: { reload } });
    vi.stubGlobal("localStorage", { getItem: () => null, removeItem: vi.fn() });
    const me = { pocket: { id: "one" } } as MeResponse;
    renderToStaticMarkup(
      <DataHomeScreen variant="stopped" me={me} recheck={async () => me} />,
    );
    if (count === null) tab.count.mockRejectedValueOnce(new Error("pending"));
    else tab.count.mockResolvedValueOnce(count);
    tab.click();
    await new Promise<void>((done) => setImmediate(done));
    expect(tab.wipe).toHaveBeenCalledTimes(wipes);
    expect(reload).toHaveBeenCalledTimes(wipes);
    expect(tab.count).toHaveBeenCalledOnce();
    expect(tab.notice).toHaveBeenCalledTimes(count === null ? 1 : 0);
  },
);
