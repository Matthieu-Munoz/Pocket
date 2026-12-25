// The confirmation of a code a link brought, in the root layout: only with
// Pocket open and in front, once per code, and nothing sent before the tap.
import { KEYS_COPY as C } from "@pocket/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Live, live, mount } from "@/test/live-render";

const CODE =
  "https://pocket-app.fr/appareil#v1:0190a000-0000-7000-8000-000000000001:BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc:CQkJCQkJCQkJCQkJCQkJCQ";
const OTHER = CODE.replace("000000000001", "000000000002");

const w = vi.hoisted(() => ({
  lock: "open" as "open" | "locked",
  app: "active",
  busy: false,
  session: { status: "signedIn" } as { status: string },
  dialog: null as null | {
    label: string | null;
    onApprove(): void;
    onClose(): void;
  },
  others: 0,
  listeners: new Set<() => void>(),
  facts: vi.fn(),
  approve: vi.fn(async () => {}),
  show: vi.fn(),
}));
const subscribe = (l: () => void) => {
  w.listeners.add(l);
  return () => void w.listeners.delete(l);
};
const tell = () => {
  for (const l of [...w.listeners]) l();
};

vi.mock("react-native", () => ({
  AppState: {
    get currentState() {
      return w.app;
    },
    addEventListener: (_: string, l: () => void) => ({ remove: subscribe(l) }),
  },
}));
vi.mock("@/safety/lock-device", () => ({
  appLock: { subscribe, getState: () => w.lock },
}));
vi.mock("@/data/auth", () => ({ useSession: () => w.session }));
vi.mock("@/ui/system/snackbar", () => {
  const snackbar = { show: w.show };
  return { useSnackbar: () => snackbar };
});
vi.mock("./key-work", () => ({ keyWork: { subscribe, busy: () => w.busy } }));
vi.mock("./services", async () => ({
  approvalFacts: w.facts,
  approveCode: w.approve,
  wordsNotice: (await import("@/ui/session-store")).sessionStore(null),
}));
vi.mock("./dialogs", () => ({
  ApproveDialog: (p: NonNullable<typeof w.dialog>) => {
    w.dialog = p;
    return null;
  },
}));

const { PendingPairing } = await import("./PendingPairing");
const { usePairingLockNote } = await import("./pairing-lock-note");
const { pendingCode } = await import("./pending-code");

function Other() {
  w.others++;
  return null;
}
const tree = (ready = true) => (
  <PendingPairing ready={ready} otherwise={<Other />} />
);
let root: Live | null = null;

/** Whether the dialog is on screen after a fresh render. */
async function shown(): Promise<boolean> {
  w.dialog = null;
  w.others = 0;
  await root?.rerender(tree());
  // Compiled components may keep their children: a change of props renders.
  return w.dialog !== null;
}

beforeEach(() => {
  w.lock = "open";
  w.app = "active";
  w.busy = false;
  w.session = { status: "signedIn" };
  w.dialog = null;
  w.others = 0;
  w.facts.mockReset().mockResolvedValue({
    signedIn: true,
    keyEpoch: 1,
    stopped: false,
    setupDone: true,
    me: {
      deviceId: null,
      pocket: { keyEpoch: 1, pendingKeyEpoch: null },
      // The device that shows the code, under the key it carries.
      devices: [
        {
          id: "firefox",
          label: "Firefox sur Mac",
          publicKey: CODE.split(":")[3],
          revokedAt: null,
        },
      ],
    },
  });
  w.approve.mockClear();
  w.show.mockClear();
  pendingCode.take();
});
afterEach(async () => {
  await root?.unmount();
  root = null;
});

describe("PendingPairing", () => {
  it("what became of new recovery words is said once, when Pocket is open", async () => {
    const { wordsNotice } = await import("./services");
    w.lock = "locked";
    root = await mount(tree());
    await live(() =>
      wordsNotice.set("Tes nouveaux mots remplacent les anciens."),
    );
    expect(w.show).not.toHaveBeenCalled();
    w.lock = "open";
    await live(tell);
    expect(w.show.mock.calls).toEqual([
      [{ message: "Tes nouveaux mots remplacent les anciens." }],
    ]);
    expect(wordsNotice.get()).toBeNull();
  });

  it("asks for a code that came before it mounted, and for one that comes after", async () => {
    pendingCode.put(CODE);
    root = await mount(tree());
    expect(await shown()).toBe(true);
    expect(w.approve).toHaveBeenCalledTimes(0);
    await live(() => w.dialog?.onClose());
    expect(await shown()).toBe(false);
    expect(w.others).toBeGreaterThan(0);
    await live(() => pendingCode.put(CODE));
    expect(await shown()).toBe(true);
    expect(w.approve).toHaveBeenCalledTimes(0);
    await live(() => w.dialog?.onApprove());
    expect(w.approve).toHaveBeenCalledTimes(1);
    expect(w.approve).toHaveBeenCalledWith(CODE);
    expect(await shown()).toBe(false);
  });

  it("the launch's other dialogs wait from the code's arrival to its answer: none is swapped under the finger", async () => {
    const facts = await w.facts();
    let answer = (_: unknown) => {};
    w.facts.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    // Waiting (a key moves), then read while `GET me` runs.
    w.busy = true;
    pendingCode.put(CODE);
    root = await mount(tree());
    expect(await shown()).toBe(false);
    expect(w.others).toBe(0);
    await live(() => {
      w.busy = false;
      tell();
    });
    expect(pendingCode.waiting()).toBe(false);
    expect(await shown()).toBe(false);
    expect(w.others).toBe(0);
    await live(() => answer(facts));
    expect(await shown()).toBe(true);
    expect(w.others).toBe(0);
    // The key being sent.
    let sent = () => {};
    w.approve.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        sent = resolve;
      }),
    );
    await live(() => w.dialog?.onApprove());
    expect(await shown()).toBe(false);
    expect(w.others).toBe(0);
    await live(() => sent());
    expect(await shown()).toBe(false);
    expect(w.others).toBeGreaterThan(0);
  });

  it("one link delivered twice: one dialog", async () => {
    root = await mount(tree());
    await live(() => pendingCode.put(CODE));
    await live(() => pendingCode.put(CODE));
    expect(await shown()).toBe(true);
    await live(() => w.dialog?.onClose());
    expect(await shown()).toBe(false);
    expect(w.facts).toHaveBeenCalledTimes(1);
  });

  it("another code never changes the dialog under the finger: it is asked next", async () => {
    root = await mount(tree());
    await live(() => pendingCode.put(CODE));
    await live(() => pendingCode.put(OTHER));
    expect(await shown()).toBe(true);
    await live(() => w.dialog?.onApprove());
    expect(w.approve).toHaveBeenLastCalledWith(CODE);
    expect(await shown()).toBe(true);
    await live(() => w.dialog?.onApprove());
    expect(w.approve).toHaveBeenLastCalledWith(OTHER);
  });

  it("locked: nothing is read or shown until Pocket is open", async () => {
    w.lock = "locked";
    root = await mount(tree());
    await live(() => pendingCode.put(CODE));
    expect(await shown()).toBe(false);
    expect(w.facts).not.toHaveBeenCalled();
    await live(() => {
      w.lock = "open";
      tell();
    });
    expect(await shown()).toBe(true);
  });

  it("the lock coming on over the dialog hides it; open again, it is back", async () => {
    root = await mount(tree());
    await live(() => pendingCode.put(CODE));
    await live(() => {
      w.lock = "locked";
      tell();
    });
    expect(await shown()).toBe(false);
    await live(() => {
      w.lock = "open";
      tell();
    });
    expect(await shown()).toBe(true);
    expect(w.approve).not.toHaveBeenCalled();
  });

  it("waits for Pocket in front (the lock decides then), the session read, key work done, the splash gone", async () => {
    w.app = "background";
    root = await mount(tree());
    await live(() => pendingCode.put(CODE));
    expect(w.facts).not.toHaveBeenCalled();
    w.busy = true;
    await live(() => {
      w.app = "active";
      tell();
    });
    expect(w.facts).not.toHaveBeenCalled();
    w.session = { status: "loading" };
    await live(() => {
      w.busy = false;
      tell();
    });
    await root.rerender(tree(false));
    expect(w.facts).not.toHaveBeenCalled();
    w.session = { status: "signedIn" };
    await root.rerender(tree(false));
    expect(w.facts).not.toHaveBeenCalled();
    await root.rerender(tree(true));
    expect(await shown()).toBe(true);
  });

  it("a case that can't go on is said in a snackbar", async () => {
    w.facts.mockResolvedValue({
      signedIn: false,
      keyEpoch: null,
      setupDone: false,
      me: null,
    });
    root = await mount(tree());
    await live(() => pendingCode.put(CODE));
    expect(w.show).toHaveBeenCalledWith({ message: C.codeSignedOut });
    expect(await shown()).toBe(false);
  });
});

let said: string | null = null;
function Probe() {
  said = usePairingLockNote();
  return null;
}

describe("usePairingLockNote", () => {
  it("the lock screen's sentence, only while a code waits", async () => {
    const probe = await mount(<Probe />);
    expect(said).toBeNull();
    await live(() => pendingCode.put(CODE));
    expect(said).toBe(C.codeLocked);
    await live(() => pendingCode.take());
    expect(said).toBeNull();
    await probe.unmount();
  });
});
