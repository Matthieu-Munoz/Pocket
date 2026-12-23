// This phone being added to a Pocket (pairing.md: the new device's side;
// sign-in.md § Key missing with `?etat=cle`): its code as a QR, read by a
// phone already in the Pocket, polled every 2 s; _J’ai mes 12 mots_ instead,
// or a backup when the key went missing, or _Se déconnecter_.
// Once the key came: _Récupération de tes données…_ with the first pull's
// progress, then Home (`first-sync.ts`).
import { KEYS_COPY as C, CryptoError, type OpenPairing } from "@pocket/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRelaySync } from "@/data/local-store";
import { SAFETY_COPY } from "@/safety/copy";
import { SignOutButton } from "@/ui/account/SignOutButton";
import { useOnline } from "@/ui/plan/useOnline";
import { Button } from "@/ui/system/Button";
import { CrossFade } from "@/ui/system/CrossFade";
import { Reveal } from "@/ui/system/Reveal";
import { firstSyncShows } from "../first-sync";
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
  | { kind: "failed" }
  | { kind: "confirming" }
  | { kind: "syncing" };

/** What the page says in place of the code, and the button under it. */
function saidOf(kind: CodeState["kind"]): {
  text: string;
  action: string | null;
} | null {
  switch (kind) {
    case "confirming":
      return { text: C.firstSync, action: null };
    case "expired":
      return { text: C.expired, action: C.newCode };
    case "failed":
      return { text: C.pairingFailed, action: C.newCode };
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

  const fresh = useCallback(() => {
    setState({ kind: "loading" });
    openPhonePairing().then(
      (pairing) => setState({ kind: "valid", pairing }),
      () => setState({ kind: "offline" }),
    );
  }, []);

  useEffect(fresh, [fresh]);

  useEffect(() => {
    if (state.kind !== "valid") return;
    const { pairing } = state;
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
          setState({ kind: "confirming" });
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
        if (error instanceof CryptoError) {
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
  }, [state]);

  if (syncing) {
    return (
      <Page>
        <Appear>
          <FirstSyncProgress progress={sync.progress ?? null} />
        </Appear>
      </Page>
    );
  }

  const said = saidOf(state.kind);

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
              <Button variant="tonal" label={said.action} onPress={fresh} />
            ) : null}
          </View>
        </CrossFade>
      </Reveal>
    </Page>
  );
}

const styles = StyleSheet.create({ state: { gap: PAGE_GAP } });
