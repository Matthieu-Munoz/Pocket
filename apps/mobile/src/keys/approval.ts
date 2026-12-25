// Adding the device whose code was read, by the in-app scanner or by a link
// (pairing.md § Android layout: the approving phone): what this phone can do
// with it, then _Ajouter … à ton Pocket ?_, and the key sent only on
// _Ajouter_. A code can come from anyone, so nothing leaves the phone before
// the tap but `GET me`, which names the device. No React, no device here.
import {
  ApiError,
  bytesToBase64url,
  KEYS_COPY as C,
  isPocketCode,
  keyIsStale,
  labelForCode,
  type MeResponse,
  parsePairingQr,
} from "@pocket/shared";

export type ApprovalFacts = {
  /** This phone holds a live session. */
  signedIn: boolean;
  /** The epoch of the Pocket's key this phone holds, or null. */
  keyEpoch: number | null;
  /** This phone's copy stopped, or its budget kept off the relay: its key isn't one to give. */
  stopped: boolean;
  setupDone: boolean;
  /** `GET me`'s answer, or what it failed with; null when an earlier case made it useless. */
  me: unknown;
};

export type ApprovalState =
  | { kind: "ask"; label: string }
  | { kind: "note"; text: string };

const note = (text: string): ApprovalState => ({ kind: "note", text });

/** What a refused or failed call says, before or after the tap. */
export function refusalNote(error: unknown): string {
  if (error instanceof NotApprovableError) return error.message;
  if (!(error instanceof ApiError)) return C.pairingFailed;
  switch (error.status) {
    case 0:
      return C.codeOffline;
    case 401:
      return C.codeSignedOut;
    case 404:
    case 409:
    case 410:
      return C.codeUsed;
    default:
      return C.pairingFailed;
  }
}

function isMe(me: unknown): me is MeResponse {
  return typeof me === "object" && me !== null && "devices" in me;
}

/** The confirmation, or the sentence that says why this phone can't add the device. */
export function approvalState(
  code: string,
  facts: ApprovalFacts,
): ApprovalState {
  if (!isPocketCode(code)) return note(C.codeIncomplete);
  if (!facts.signedIn) return note(C.codeSignedOut);
  if (facts.keyEpoch === null) return note(C.codeNoKey);
  if (facts.stopped) return note(C.codeNoKey);
  if (!facts.setupDone) return note(C.codeSetup);
  const { me } = facts;
  if (!isMe(me)) return note(refusalNote(me));
  const stale = keyIsStale({
    keptEpoch: facts.keyEpoch,
    serverEpoch: me.pocket.keyEpoch,
    pending: me.pocket.pendingKeyEpoch,
  });
  if (stale) return note(C.codeNoKey);
  const key = bytesToBase64url(parsePairingQr(code).publicKey);
  if (me.devices.some((d) => d.id === me.deviceId && d.publicKey === key)) {
    return note(C.codeOwn);
  }
  const self = me.devices.find((d) => d.id === me.deviceId);
  if (me.pocket.syncMode === "local" || self?.stoppedAt || self?.revokedAt)
    return note(C.codeNoKey);
  // Each device registers with the pair its code carries: a code of no
  // device of this Pocket is someone else's, or an old one.
  const label = labelForCode(code, me.devices, me.deviceId);
  return label === null ? note(C.codeUsed) : { kind: "ask", label };
}

export type Asking = { label: string };

/** The code can no longer be answered: what the note says. */
export class NotApprovableError extends Error {
  constructor(text: string) {
    super(text);
    this.name = "NotApprovableError";
  }
}

export type Approval = {
  /** Reads what the code leads to: the dialog, or a note. Ignored while busy with one. */
  open(code: string): Promise<void>;
  /** The dialog to show, or null. */
  asking(): Asking | null;
  /** A code is being read, asked or sent. */
  busy(): boolean;
  /** Whether the code in hand is this one, whatever its form. */
  holds(code: string): boolean;
  /** _Ajouter_: the key, once. */
  approve(): Promise<void>;
  /** _Annuler_ or back: nothing was sent. */
  close(): void;
  subscribe(listener: () => void): () => void;
};

const idOf = (code: string) =>
  isPocketCode(code) ? parsePairingQr(code).pairingId : code;

export function createApproval(deps: {
  facts(): Promise<ApprovalFacts>;
  approve(code: string): Promise<void>;
  onNote(text: string): void;
  onAdded(label: string): void;
}): Approval {
  let code: string | null = null;
  let asking: Asking | null = null;
  const listeners = new Set<() => void>();
  const set = (nextCode: string | null, nextAsking: Asking | null) => {
    code = nextCode;
    asking = nextAsking;
    for (const listener of [...listeners]) listener();
  };
  return {
    async open(text) {
      if (code !== null) return;
      set(text, null);
      let state: ApprovalState;
      try {
        state = approvalState(text, await deps.facts());
      } catch (error) {
        state = note(refusalNote(error));
      }
      if (state.kind === "ask") {
        set(text, { label: state.label });
        return;
      }
      set(null, null);
      deps.onNote(state.text);
    },
    asking: () => asking,
    busy: () => code !== null,
    holds: (text) => code !== null && idOf(code) === idOf(text),
    async approve() {
      if (code === null || asking === null) return;
      const { label } = asking;
      const sent = code;
      set(sent, null);
      try {
        await deps.approve(sent);
      } catch (error) {
        set(null, null);
        deps.onNote(refusalNote(error));
        return;
      }
      set(null, null);
      deps.onAdded(label);
    },
    close() {
      if (asking !== null) set(null, null);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
