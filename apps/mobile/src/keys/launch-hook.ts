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
import { launchAction } from "./launch";
import { RotationRefusedError } from "./rotation-refused";
import {
  keyWork,
  migrationState,
  phoneKeyIsStale,
  resumePhoneWords,
  rotateFromPhone,
  rotations,
} from "./services";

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
  const refused = useRelaySync().error === "epoch_stale";
  // A new Pocket's envelope not sent yet (the first run again), or refused
  // (pairing): the store's push waits meanwhile.
  const firstEnvelope = useFirstEnvelope();
  const busy = useSyncExternalStore(keyWork.subscribe, keyWork.busy);
  const [rotation, setRotation] = useState<RotationStep | null | undefined>(
    undefined,
  );
  const [migration, setMigration] = useState<
    "begun" | "due" | "no" | undefined
  >(undefined);
  const resuming = useRef(false);
  const pathname = usePathname();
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
    rotations.read().then(
      (saved) => {
        if (live) setRotation(saved?.step ?? null);
      },
      () => {
        if (live) setRotation(null);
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
  }, [signedIn, phase, pathname, busy]);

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
      rotateFromPhone(() => {}, { resume: true })
        .then(
          () => setRotation(null),
          (error: unknown) => {
            // Another device holds the new key: this phone pairs.
            if (error instanceof RotationRefusedError) {
              setRotation(null);
              go("/pair");
            }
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
      // New words whose envelope didn't land go up again first (their tag).
      resumePhoneWords()
        .then(() => phoneKeyIsStale())
        .then(
          (stale) => {
            if (live && stale) go("/pair");
          },
          () => {},
        );
      return () => {
        live = false;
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
