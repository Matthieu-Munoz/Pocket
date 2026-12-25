// The keys at launch, as a hook the root layout mounts (launch.ts holds the
// rule).
import type { RotationStep } from "@pocket/shared";
import { router, usePathname } from "expo-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import {
  useFirstEnvelope,
  useLocalPhase,
  useRelaySync,
} from "@/data/local-store";
import { useOnline } from "@/ui/plan/useOnline";
import { launchAction } from "./launch";
import { RotationRefusedError } from "./rotation-refused";
import { WordsToNoteError } from "./rotation-words";
import {
  changeWaitsForWords,
  keyMoved,
  keyWork,
  migrationState,
  phoneKeyIsStale,
  resumePhoneWords,
  rotateFromPhone,
  settleRotation,
  wordsWait,
} from "./services";

/** Waits before a saved rotation is looked at again: from the second on, a sync doesn't shorten them. */
const LOOK_AGAIN_MS = [30_000, 120_000, 600_000];

/** While the app stays open: whether another device changed the key. */
const KEY_AGAIN_MS = 5 * 60_000;

/** Waits before the stale-key check is tried again. */
const CHECK_AGAIN_MS = [5_000, 15_000, 60_000, 300_000, 600_000];

/**
 * The keys at launch (launch.ts), the root layout calls it: a rotation left
 * halfway goes on first; signed in with no key, a new Pocket's first run
 * or this phone added to the Pocket (`/first-run` sends it on when the
 * Pocket already exists); the store present but its key gone, the restore
 * (sign-in.md); the store open under a key another device's rotation made
 * stale (checked at each open, and when a push is refused as
 * `epoch_stale`), pairing again (`/pair`): the store stays, and moves under
 * the new key once it comes. Nothing while key work runs on this phone (a
 * rotation, a key moving the store, `key-work.ts`): its phase and saved
 * step change under it, and its own pushes may come back `epoch_stale`.
 */
export function useKeysRedirect(signedIn: boolean): void {
  const { phase } = useLocalPhase();
  const { error, lastSyncedAt } = useRelaySync();
  const online = useOnline();
  const refused = error === "epoch_stale" || error === "key_refused";
  // A new Pocket's envelope not sent yet (the first run again), or refused
  // (pairing): the store's push waits meanwhile.
  const firstEnvelope = useFirstEnvelope();
  const busy = useSyncExternalStore(keyWork.subscribe, keyWork.busy);
  const [rotation, setRotation] = useState<
    RotationStep | "later" | null | undefined
  >(undefined);
  // Bumped to look again at a rotation that couldn't be settled or ended.
  const [look, setLook] = useState(0);
  const wait = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tries = useRef(0);
  const lookLater = () => {
    if (wait.current) return;
    const delay = LOOK_AGAIN_MS[tries.current] ?? LOOK_AGAIN_MS.at(-1);
    tries.current++;
    wait.current = setTimeout(() => {
      wait.current = null;
      setLook((n) => n + 1);
    }, delay);
  };
  useEffect(
    () => () => {
      if (wait.current) clearTimeout(wait.current);
      wait.current = null;
    },
    [],
  );
  const [migration, setMigration] = useState<
    "begun" | "due" | "no" | undefined
  >(undefined);
  const resuming = useRef(false);
  const pathname = usePathname();
  /** The screen a change was on when it stopped for its new words. */
  const toNoteFrom = useRef<string | null>(null);
  // Signing in: the sign-in screen leaves by itself once the session is
  // there (back, or Home) while the gate's routes change. Nothing is sent
  // anywhere until it has gone: a redirect made meanwhile would be undone by
  // that leave, or land while the routes change (ROUTE_NAMES_CHANGED).
  const signingIn = pathname === "/sign-in";
  const restoring = pathname === "/restore";
  // Each redirect once: not again to the screen already shown.
  const go = (to: string) => {
    if (pathname !== to.split("?")[0]) router.replace(to as never);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: read again at each phase and screen
  useEffect(() => {
    if (!signedIn) return;
    // What the work changes (its saved step, the key) is read again once it
    // ends: until then nothing read before or during it counts.
    if (busy) {
      setRotation(undefined);
      return;
    }
    let live = true;
    if (toNoteFrom.current !== pathname) toNoteFrom.current = null;
    if (wait.current) setRotation("later");
    else
      settleRotation()
        // Its new words not noted yet: it waits for them (Home's slip, or
        // Réglages), and the phone goes on as it was.
        .then(async (saved) =>
          saved && !(await changeWaitsForWords()) ? saved.step : null,
        )
        .then(
          (step) => {
            if (!live) return;
            if (step === null) tries.current = 0;
            // Read while a try was failing: that one waits its turn.
            if (step !== null && wait.current) setRotation("later");
            // Its words are noted on another screen: not again before.
            else setRotation(toNoteFrom.current === pathname ? null : step);
          },
          () => {
            // The relay couldn't be asked: as if there were none, for now.
            if (!live) return;
            setRotation(null);
            lookLater();
          },
        );
    migrationState().then(
      (state) => {
        if (live) setMigration(state);
      },
      // Unreadable: never the first run over data that may be there.
      () => {
        if (live) setMigration("due");
      },
    );
    return () => {
      live = false;
    };
  }, [signedIn, phase, pathname, busy, look]);

  // The connection back, or a sync that went through: what waits for the
  // server is tried again at once, new words noted here with it. A change of
  // key that failed twice keeps its wait through the syncs (a try may send
  // the budget again); the connection back still ends it. Not for a sync of
  // the try's own (no wait is set while it runs).
  const connected = useRef(online);
  const doing = useRef(busy);
  doing.current = busy;
  useEffect(() => {
    const back = online && !connected.current;
    connected.current = online;
    if (!signedIn || !online || doing.current) return;
    void lastSyncedAt;
    if (wait.current) {
      if (!back && tries.current > 1) return;
      clearTimeout(wait.current);
      wait.current = null;
      setLook((n) => n + 1);
      return;
    }
    wordsWait().then(
      (waits) => (waits ? resumePhoneWords() : undefined),
      () => {},
    );
  }, [signedIn, online, lastSyncedAt]);

  // The app coming back: words changed on another device meanwhile stop
  // showing _Notés_ (`resumePhoneWords` checks the kept words, Y5). Not
  // while key work runs (a rotation keeps its own new words).
  useEffect(() => {
    if (!signedIn || phase !== "ready" || busy) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void resumePhoneWords();
    });
    return () => subscription.remove();
  }, [signedIn, phase, busy]);

  // Left open with nothing to send, no push would tell this phone that
  // another device changed the key: asked when the app comes back, and now
  // and then while it stays open. Once it did, pairing is next.
  const watching =
    online &&
    launchAction({
      signedIn: signedIn && !signingIn,
      phase,
      rotation,
      migration,
      busy,
      firstEnvelope,
      restoring,
    }) === "checkStale";
  const goNow = useRef(go);
  goNow.current = go;
  useEffect(() => {
    if (!watching) return;
    let live = true;
    let here = AppState.currentState !== "background";
    let asking = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    const later = () => {
      clearTimeout(next);
      if (live && here) next = setTimeout(ask, KEY_AGAIN_MS);
    };
    const ask = () => {
      clearTimeout(next);
      if (!live || !here || asking) return;
      asking = true;
      keyMoved()
        .catch(() => false)
        .then((moved) => {
          asking = false;
          if (!live) return;
          if (moved) goNow.current("/pair");
          else later();
        });
    };
    later();
    const subscription = AppState.addEventListener("change", (state) => {
      here = state === "active";
      if (here) ask();
      else clearTimeout(next);
    });
    return () => {
      live = false;
      clearTimeout(next);
      subscription.remove();
    };
  }, [watching]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a refused push checks again
  useEffect(() => {
    const action = launchAction({
      signedIn: signedIn && !signingIn,
      phase,
      rotation,
      migration,
      busy,
      firstEnvelope,
      restoring,
    });
    if (action === "resumeRotation") {
      if (resuming.current) return;
      resuming.current = true;
      const at = pathname;
      rotateFromPhone(() => {}, { resume: true })
        .then(
          () => {
            tries.current = 0;
            setRotation(null);
          },
          (error: unknown) => {
            // Another device holds the new key: this phone pairs.
            if (error instanceof RotationRefusedError) {
              setRotation(null);
              go("/pair");
              return;
            }
            // Its words are to be noted first: read again once they are.
            if (error instanceof WordsToNoteError) {
              toNoteFrom.current = at;
              setRotation(null);
              return;
            }
            // Kept as it is: another try, not at once.
            lookLater();
            setRotation("later");
          },
        )
        .finally(() => {
          resuming.current = false;
        });
    } else if (action === "migrate") go("/migration");
    else if (action === "firstRun") go("/first-run");
    else if (action === "restoreKey") go("/pair?etat=cle");
    else if (action === "pair") go("/pair");
    else if (action === "checkStale") {
      let live = true;
      let again: ReturnType<typeof setTimeout> | undefined;
      // Until the relay has answered: another key may be the Pocket's.
      const check = (tried: number) => {
        // New words whose envelope didn't land go up again first (their tag).
        resumePhoneWords()
          .then(() => phoneKeyIsStale())
          .then(
            (stale) => {
              if (live && stale) go("/pair");
            },
            () => {
              if (!live) return;
              const delay = CHECK_AGAIN_MS[tried] ?? CHECK_AGAIN_MS.at(-1);
              again = setTimeout(() => check(tried + 1), delay);
            },
          );
      };
      check(0);
      return () => {
        live = false;
        clearTimeout(again);
      };
    }
  }, [
    signedIn,
    signingIn,
    phase,
    rotation,
    migration,
    refused,
    busy,
    firstEnvelope,
    restoring,
  ]);
}
