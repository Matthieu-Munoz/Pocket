// This phone being added to a Pocket (pairing.md: the new device's side;
// sign-in.md § Key missing with `?etat=cle`): its code as a QR, read by a
// phone already in the Pocket, polled every 2 s; _J’ai mes 12 mots_ instead,
// or a backup when the key went missing, or _Se déconnecter_.
// Once the key came: _Récupération de tes données…_ with the first pull's
// progress, then Home (`first-sync.ts`).
import {
  ApiError,
  KEYS_COPY as C,
  CryptoError,
  type OpenPairing,
} from "@pocket/shared";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRelaySync } from "@/data/local-store";
import { SAFETY_COPY } from "@/safety/copy";
import { SignOutButton } from "@/ui/account/SignOutButton";
import { useOnline } from "@/ui/plan/useOnline";
import { Button } from "@/ui/system/Button";
import { CrossFade } from "@/ui/system/CrossFade";
import { Reveal } from "@/ui/system/Reveal";
import { keyRefusedNote } from "../error-note";
import { firstSyncShows } from "../first-sync";
import { WrongKeyError } from "../handover";
import { onJoinedWithWords } from "../joined";
import {
  Appear,
  FirstSyncProgress,
  PAGE_GAP,
  Page,
  Para,
  QrImage,
} from "../parts";
import {
  openPhonePairing,
  pollPhonePairing,
  startWithHandover,
} from "../services";

const POLL_MS = 2_000;
/** The web's steps, the first one naming the other phone (G-17). */
const STEPS = [C.addFirstStepPhone, ...C.addSteps.slice(1)].map(
  (step, i) => `${i + 1}. ${step}`,
);

type CodeState =
  | { kind: "loading" }
  | { kind: "valid"; pairing: OpenPairing }
  | { kind: "expired" }
  | { kind: "offline" }
  | { kind: "failed"; text?: string }
  /** The Pocket takes no more devices: one leaves first (its own list). */
  | { kind: "full"; text: string }
  /** Its key came: the same pairing, its code gone from the page. */
  | { kind: "confirming"; pairing: OpenPairing }
  | { kind: "syncing" };

/** What the page says in place of the code, and the button under it. */
function saidOf(state: CodeState): {
  text: string;
  action: string | null;
} | null {
  switch (state.kind) {
    case "confirming":
      return { text: C.firstSync, action: null };
    case "expired":
      return { text: C.expired, action: C.newCode };
    case "failed":
      return { text: state.text ?? C.pairingFailed, action: C.newCode };
    case "full":
      return { text: state.text, action: C.devicesTitle };
    case "offline":
      return { text: C.online, action: C.retry };
    default:
      return null;
  }
}

export function PairScreen() {
  const { etat } = useLocalSearchParams<{ etat?: string }>();
  const keyMissing = etat === "cle";
  const online = useOnline();
  const [state, setState] = useState<CodeState>({ kind: "loading" });
  const sync = useRelaySync();
  const syncing = state.kind === "syncing";
  const synced = syncing && !firstSyncShows(sync);
  useEffect(() => {
    if (synced) router.replace("/");
  }, [synced]);

  // The code the page waits for: one that comes after the words opened the
  // budget, or after another was asked for, isn't shown nor followed.
  const asked = useRef(0);
  const fresh = useCallback(() => {
    const mine = ++asked.current;
    const say = (next: CodeState) => {
      if (mine === asked.current) setState(next);
    };
    setState({ kind: "loading" });
    openPhonePairing().then(
      (pairing) => say({ kind: "valid", pairing }),
      (error: unknown) =>
        say(
          error instanceof ApiError && error.code === "conflict"
            ? { kind: "full", text: error.message }
            : { kind: "offline" },
        ),
    );
  }, []);

  useEffect(fresh, [fresh]);
  // Joined with the words, typed over this page: its code isn't asked after
  // any more. Back here, another can be made.
  useEffect(
    () =>
      onJoinedWithWords(() => {
        asked.current++;
        setState({ kind: "expired" });
      }),
    [],
  );
  // Back from the devices, where one may have been removed.
  const full = state.kind === "full";
  const left = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (left.current && full) fresh();
      left.current = false;
    }, [fresh, full]),
  );

  // Followed until its key opened the budget: the page changing what it says
  // meanwhile doesn't end it.
  const pairing =
    state.kind === "valid" || state.kind === "confirming"
      ? state.pairing
      : null;
  useEffect(() => {
    if (!pairing) return;
    let live = true;
    const tick = async () => {
      if (!live) return;
      if (Date.now() >= Date.parse(pairing.expiresAt)) {
        setState({ kind: "expired" });
        return;
      }
      try {
        const answer = await pollPhonePairing(pairing);
        if (!live) return;
        if (answer.status === "approved") {
          setState({ kind: "confirming", pairing });
          await startWithHandover(answer.handover);
          // The store pulls the Pocket now: its progress, then Home.
          if (live) setState({ kind: "syncing" });
          return;
        }
        if (answer.status === "gone") {
          setState({ kind: "expired" });
          return;
        }
      } catch (error) {
        if (!live) return;
        const refused = keyRefusedNote(error);
        if (refused) {
          setState({ kind: "failed", text: refused });
          return;
        }
        if (error instanceof CryptoError || error instanceof WrongKeyError) {
          setState({ kind: "failed" });
          return;
        }
      }
      timer = setTimeout(tick, POLL_MS);
    };
    let timer = setTimeout(tick, POLL_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [pairing]);

  const openDevices = () => {
    left.current = true;
    router.push("/devices");
  };

  if (syncing) {
    return (
      <Page>
        <Appear>
          <FirstSyncProgress progress={sync.progress ?? null} />
        </Appear>
      </Page>
    );
  }

  const said = saidOf(state);

  return (
    <Page
      heading={keyMissing ? C.keyMissingTitle : C.addTitle}
      focusHeading
      footer={
        <>
          <Button
            variant="secondary"
            label={C.haveWords}
            onPress={() => router.push("/pair/words")}
            fullWidth
          />
          {keyMissing ? (
            <Button
              variant="text"
              label={SAFETY_COPY.restoreRow}
              onPress={() => router.push("/restore")}
              fullWidth
            />
          ) : null}
          {/* Signed in with the wrong Google account: the way out. */}
          <SignOutButton canPush={online} />
        </>
      }
    >
      {keyMissing ? <Para>{C.keyMissingBody}</Para> : null}
      {STEPS.map((line) => (
        <Para key={line}>{line}</Para>
      ))}
      {/* The code holds the pairing's secret: it fades in, and is gone at once
          when it expires or is used. Outside the cross-fade, whose outgoing
          copy would keep it. */}
      {state.kind === "valid" ? (
        <Appear style={styles.state}>
          <QrImage text={state.pairing.qr} />
          <Para small>{C.validFor}</Para>
        </Appear>
      ) : null}
      <Reveal open={said !== null} gap={PAGE_GAP}>
        <CrossFade value={state.kind} quiet>
          <View style={styles.state}>
            <Para live>{said?.text}</Para>
            {said?.action ? (
              <Button
                variant="tonal"
                label={said.action}
                onPress={full ? openDevices : fresh}
              />
            ) : null}
          </View>
        </CrossFade>
      </Reveal>
    </Page>
  );
}

const styles = StyleSheet.create({ state: { gap: PAGE_GAP } });
