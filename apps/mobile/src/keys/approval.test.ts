// What a scanned or opened code leads to (09-content § Keys, owner round 4):
// the confirmation, or the one sentence that says why not; and nothing sent
// before _Ajouter_.
import {
  ApiError,
  KEYS_COPY as C,
  type Device,
  type Id,
  type MeResponse,
} from "@pocket/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type ApprovalFacts,
  approvalState,
  createApproval,
  refusalNote,
} from "./approval";

const ID = "0190a000-0000-7000-8000-000000000001";
const KEY = "BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc";
const OTHER_KEY = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
const SECRET = "CQkJCQkJCQkJCQkJCQkJCQ";
const REST = `v1:${ID}:${KEY}:${SECRET}`;
const CODE = `https://pocket-app.fr/appareil#${REST}`;
const PHONE = "0190a000-0000-7000-8000-0000000000f1" as Id;

const device = (over: Partial<Device>): Device =>
  ({
    id: "0190a000-0000-7000-8000-0000000000f2" as Id,
    platform: "web",
    label: "Firefox sur Mac",
    publicKey: KEY,
    appVersion: null,
    createdAt: "2026-12-13T09:00:00.000Z",
    lastSeenAt: "2026-12-13T09:00:00.000Z",
    revokedAt: null,
    ...over,
  }) as Device;

const meOf = (devices: Device[], epoch = 1) =>
  ({
    deviceId: PHONE,
    pocket: { keyEpoch: epoch, pendingKeyEpoch: null },
    devices: [
      device({ id: PHONE, label: "Pixel 8", publicKey: OTHER_KEY }),
      ...devices,
    ],
  }) as unknown as MeResponse;

const good = (over: Partial<ApprovalFacts> = {}): ApprovalFacts => ({
  signedIn: true,
  keyEpoch: 1,
  stopped: false,
  setupDone: true,
  me: meOf([device({})]),
  ...over,
});
const note = (text: string) => ({ kind: "note", text });

describe("approvalState", () => {
  it("asks, with the device's name; a code no device of the Pocket has the key of can't be answered", () => {
    expect(approvalState(CODE, good())).toEqual({
      kind: "ask",
      label: "Firefox sur Mac",
    });
    expect(approvalState(`pocket:pair:${REST}`, good())).toEqual({
      kind: "ask",
      label: "Firefox sur Mac",
    });
    expect(approvalState(CODE, good({ me: meOf([]) }))).toEqual(
      note(C.codeUsed),
    );
  });

  it("has one sentence per case", () => {
    const offline = new ApiError(0, "network", "x");
    const cases: [string, Partial<ApprovalFacts>, string][] = [
      ["signed out", { signedIn: false }, C.codeSignedOut],
      [
        "the session gone on the server",
        { me: new ApiError(401, "unauthorized", "x") },
        C.codeSignedOut,
      ],
      ["no key", { keyEpoch: null }, C.codeNoKey],
      // Another device changed the key: handing over the old one adds nothing.
      ["an old key", { me: meOf([device({})], 2) }, C.codeNoKey],
      ["setup not done", { setupDone: false }, C.codeSetup],
      ["offline", { me: offline }, C.codeOffline],
      [
        "this phone's own code",
        {
          me: {
            ...meOf([]),
            devices: [device({ id: PHONE, label: "Pixel 8" })],
          },
        },
        C.codeOwn,
      ],
    ];
    for (const [what, over, text] of cases) {
      expect(approvalState(CODE, good(over)), what).toEqual(note(text));
    }
    expect(
      approvalState("https://pocket-app.fr/appareil#v1:x", good()),
    ).toEqual(note(C.codeIncomplete));
  });

  it("signed out comes before the rest, the key before setup", () => {
    expect(
      approvalState(
        CODE,
        good({ signedIn: false, keyEpoch: null, setupDone: false }),
      ),
    ).toEqual(note(C.codeSignedOut));
    expect(
      approvalState(CODE, good({ keyEpoch: null, setupDone: false })),
    ).toEqual(note(C.codeNoKey));
  });
});

describe("refusalNote, after the tap", () => {
  it("expired, used, offline, signed out, or failed", () => {
    for (const status of [404, 409, 410]) {
      expect(refusalNote(new ApiError(status, "x" as never, "x"))).toBe(
        C.codeUsed,
      );
    }
    expect(refusalNote(new ApiError(0, "network", "x"))).toBe(C.codeOffline);
    expect(refusalNote(new ApiError(401, "unauthorized", "x"))).toBe(
      C.codeSignedOut,
    );
    expect(refusalNote(new ApiError(500, "x" as never, "x"))).toBe(
      C.pairingFailed,
    );
    expect(refusalNote(new Error("x"))).toBe(C.pairingFailed);
  });
});

function setUp(facts: () => Promise<ApprovalFacts> = async () => good()) {
  const approve = vi.fn(async (_qr: string) => {});
  const onNote = vi.fn();
  const onAdded = vi.fn();
  const read = vi.fn(facts);
  const approval = createApproval({ facts: read, approve, onNote, onAdded });
  return { approval, approve, onNote, onAdded, read };
}

describe("the approval", () => {
  afterEach(() => vi.restoreAllMocks());

  it("sends nothing with the dialog open, nor after Annuler or back", async () => {
    const { approval, approve } = setUp();
    await approval.open(CODE);
    expect(approval.asking()).toEqual({ label: "Firefox sur Mac" });
    expect(approve).toHaveBeenCalledTimes(0);
    approval.close();
    expect(approval.asking()).toBeNull();
    await approval.approve();
    expect(approve).toHaveBeenCalledTimes(0);
  });

  it("sends once on Ajouter, tapped twice", async () => {
    const { approval, approve, onAdded, onNote } = setUp();
    await approval.open(CODE);
    await Promise.all([approval.approve(), approval.approve()]);
    expect(approve).toHaveBeenCalledTimes(1);
    expect(approve).toHaveBeenCalledWith(CODE);
    expect(onAdded).toHaveBeenCalledWith("Firefox sur Mac");
    expect(onNote).not.toHaveBeenCalled();
  });

  it("the same code again, in any form, while it is read, asked or sent: one dialog", async () => {
    const { approval, read } = setUp();
    const first = approval.open(CODE);
    await approval.open(`pocket://appareil#${REST}`);
    await first;
    await approval.open(CODE);
    expect(read).toHaveBeenCalledTimes(1);
    expect(approval.busy()).toBe(true);
    await approval.approve();
    expect(approval.busy()).toBe(false);
  });

  it("refused after the tap: its sentence", async () => {
    const { approval, approve, onNote, onAdded } = setUp();
    approve.mockRejectedValueOnce(new ApiError(404, "not_found", "x"));
    await approval.open(CODE);
    await approval.approve();
    expect(onNote).toHaveBeenCalledWith(C.codeUsed);
    expect(onAdded).not.toHaveBeenCalled();
    expect(approval.busy()).toBe(false);
  });

  it("a case that can't go on says so and opens no dialog", async () => {
    const { approval, onNote } = setUp(async () => good({ keyEpoch: null }));
    await approval.open(CODE);
    expect(approval.asking()).toBeNull();
    expect(onNote).toHaveBeenCalledWith(C.codeNoKey);
    const broken = setUp(async () => {
      throw new Error("keystore");
    });
    await broken.approval.open(CODE);
    expect(broken.onNote).toHaveBeenCalledWith(C.pairingFailed);
    expect(broken.approval.busy()).toBe(false);
  });

  it("writes nothing of the code to the console", async () => {
    const lines: unknown[] = [];
    for (const name of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, name).mockImplementation((...a) => void lines.push(a));
    }
    const { approval, approve, onNote } = setUp();
    approve.mockRejectedValueOnce(new Error("boom"));
    await approval.open(CODE);
    await approval.approve();
    await approval.open(`${CODE}:extra`);
    expect(lines).toEqual([]);
    expect(JSON.stringify(onNote.mock.calls)).not.toMatch(
      new RegExp(`${KEY}|${SECRET}`),
    );
  });
});
