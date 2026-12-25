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
  revision: vi.fn(async () => 1),
  words: false as false | "unnoted",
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
vi.mock("@/keys/use-phrase", () => ({ useUnnotedWords: () => tab.words }));
vi.mock("@/local/wipe", () => ({ outboxRevision: tab.revision }));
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
  ["pending keep", null],
  ["newly kept rows", 2],
  ["verified empty outbox", 0],
  ["words nobody noted", 0, true],
] as const)(
  "re-adding this browser with a zero live count and %s: asked before anything goes",
  async (_, count, words?: boolean) => {
    tab.words = words === true && "unnoted";
    const reload = vi.fn();
    vi.stubGlobal("document", { body: {} });
    vi.stubGlobal("window", { location: { reload } });
    vi.stubGlobal("localStorage", { getItem: () => null, removeItem: vi.fn() });
    const me = { pocket: { id: "one" } } as MeResponse;
    const screen = (
      <DataHomeScreen variant="stopped" me={me} recheck={async () => me} />
    );
    renderToStaticMarkup(screen);
    if (count === null) tab.count.mockRejectedValueOnce(new Error("pending"));
    else tab.count.mockResolvedValueOnce(count);
    tab.click();
    await new Promise<void>((done) => setImmediate(done));
    expect(tab.count).toHaveBeenCalledOnce();
    expect(tab.revision).toHaveBeenCalledTimes(count ? 1 : 0);
    expect(tab.wipe).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    expect(tab.notice).toHaveBeenCalledTimes(count === null ? 1 : 0);
  },
);
