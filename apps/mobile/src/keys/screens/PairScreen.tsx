// This phone being added to a Pocket (pairing.md: the new device's side;
// sign-in.md § Key missing with `?etat=cle`): its code as a QR, read by a
// phone already in the Pocket, polled every 2 s; _J’ai mes 12 mots_ instead.
import { KEYS_COPY as C, CryptoError, type OpenPairing } from "@pocket/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/ui/system/Button";
import { Page, Para, QrImage } from "../parts";
import {
  openPhonePairing,
  pollPhonePairing,
  startWithHandover,
} from "../services";

const POLL_MS = 2_000;
const STEPS = C.addSteps.map((step, i) => `${i + 1}. ${step}`);

type CodeState =
  | { kind: "loading" }
  | { kind: "valid"; pairing: OpenPairing }
  | { kind: "expired" }
  | { kind: "offline" }
  | { kind: "failed" }
  | { kind: "confirming" };

export function PairScreen() {
  const { etat } = useLocalSearchParams<{ etat?: string }>();
  const keyMissing = etat === "cle";
  const [state, setState] = useState<CodeState>({ kind: "loading" });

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
          router.replace("/");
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

  return (
    <Page
      heading={keyMissing ? C.keyMissingTitle : C.addTitle}
      footer={
        <Button
          variant="secondary"
          label={C.haveWords}
          onPress={() => router.push("/pair/words")}
          fullWidth
        />
      }
    >
      {keyMissing ? <Para>{C.keyMissingBody}</Para> : null}
      {STEPS.map((line) => (
        <Para key={line}>{line}</Para>
      ))}
      {state.kind === "valid" ? (
        <>
          <QrImage text={state.pairing.qr} />
          <Para small>{C.validFor}</Para>
        </>
      ) : null}
      {state.kind === "confirming" ? <Para live>{C.firstSync}</Para> : null}
      {state.kind === "expired" || state.kind === "failed" ? (
        <>
          <Para live>
            {state.kind === "expired" ? C.expired : C.pairingFailed}
          </Para>
          <Button variant="tonal" label={C.newCode} onPress={fresh} />
        </>
      ) : null}
      {state.kind === "offline" ? (
        <>
          <Para live>{C.online}</Para>
          <Button variant="tonal" label={C.retry} onPress={fresh} />
        </>
      ) : null}
    </Page>
  );
}
