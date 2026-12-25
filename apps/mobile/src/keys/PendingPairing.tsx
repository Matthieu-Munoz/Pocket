// The confirmation of a pairing code a link brought (owner round 4), over
// whatever screen shows: the root layout mounts it inside the snackbar host
// and under the app lock. With the lock on, the fingerprint comes first: a
// code is read only with Pocket open and in front (coming back after 5
// minutes, the link can arrive before the lock does), and the dialog, a
// window of its own, goes while the lock shows.
import { deviceAdded } from "@pocket/shared";
import {
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { AppState } from "react-native";
import { useSession } from "@/data/auth";
import { appLock } from "@/safety/lock-device";
import { useSnackbar } from "@/ui/system/snackbar";
import { createApproval } from "./approval";
import { ApproveDialog } from "./dialogs";
import { keyWork } from "./key-work";
import { pendingCode } from "./pending-code";
import { approvalFacts, approveCode, wordsNotice } from "./services";

const inFront = () => AppState.currentState === "active";
const onAppState = (listener: () => void) => {
  const sub = AppState.addEventListener("change", listener);
  return () => sub.remove();
};

export function PendingPairing({
  ready,
  otherwise,
}: {
  /** The splash is gone: a dialog can show. */
  ready: boolean;
  /** The launch's other dialogs, while no code waits, is read, asks or is sent. */
  otherwise: ReactNode;
}): ReactNode {
  const snackbar = useSnackbar();
  const [approval] = useState(() =>
    createApproval({
      facts: approvalFacts,
      approve: approveCode,
      onNote: (message) => snackbar.show({ message }),
      onAdded: (label) => {
        if (label) snackbar.show({ message: deviceAdded(label) });
      },
    }),
  );
  const code = useSyncExternalStore(
    pendingCode.subscribe,
    pendingCode.peek,
    pendingCode.peek,
  );
  const asking = useSyncExternalStore(
    approval.subscribe,
    approval.asking,
    approval.asking,
  );
  const busy = useSyncExternalStore(
    approval.subscribe,
    approval.busy,
    approval.busy,
  );
  const lock = useSyncExternalStore(
    appLock.subscribe,
    appLock.getState,
    appLock.getState,
  );
  const active = useSyncExternalStore(onAppState, inFront, inFront);
  // A key moving on this phone (a rotation): the code waits for it.
  const moving = useSyncExternalStore(
    keyWork.subscribe,
    keyWork.busy,
    keyWork.busy,
  );
  const sessionRead = useSession().status !== "loading";
  const open = lock === "open";
  const free = ready && open && active && !moving && sessionRead;

  useEffect(() => {
    if (code === null) return;
    // Another code waits for its turn: the dialog never changes under the
    // finger. The same one delivered twice is one.
    if (busy) {
      if (approval.holds(code)) pendingCode.take();
      return;
    }
    if (!free) return;
    const taken = pendingCode.take();
    if (taken !== null) void approval.open(taken);
  }, [code, busy, free, approval]);

  // What became of new recovery words: said once Pocket is open and in front.
  const words = useSyncExternalStore(
    wordsNotice.subscribe,
    wordsNotice.get,
    wordsNotice.get,
  );
  const shows = ready && open && active;
  useEffect(() => {
    if (words === null || !shows) return;
    wordsNotice.set(null);
    snackbar.show({ message: words });
  }, [words, shows, snackbar]);

  if (!ready) return null;
  // From the code's arrival to its answer no other dialog shows: this one would
  // take its place, _Ajouter_ under a finger aimed at _Installer_.
  // Under the lock none shows: each is a window of its own, above it.
  if (!open) return null;
  if (!asking) return busy || code !== null ? null : otherwise;
  return (
    <ApproveDialog
      label={asking.label}
      fromLink
      onApprove={() => void approval.approve()}
      onClose={approval.close}
    />
  );
}
