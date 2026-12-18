"use client";
// A browser without the key (docs/design/screens/pairing.md § Web layout: a
// new browser, § J’ai mes 12 mots, § Web: unlocking a browser), outside the
// app shell: the wordmark, the masked address, then the code with its steps
// and _Se souvenir de ce navigateur_, or the 12 words; the locked page of a
// browser that didn't remember its key; the first sync.
import {
  base64urlToBytes,
  KEYS_COPY as C,
  CryptoError,
  dataKeyFromWords,
  type MeResponse,
  maskEmail,
  NoEnvelopeError,
  notInList,
  type OpenPairing,
  openPairing,
  PhraseError,
  percentText,
  pollPairing,
  resolveWord,
  wordEntryErrors,
  wordLabel,
  wordsEntryNote,
} from "@pocket/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { Icon } from "@/ui/system/icon";
import { TextField } from "@/ui/system/text-field";
import { PocketGlyph, Wordmark } from "@/ui/system/wordmark";
import { provider, STALE_KEY, useKeysDevice } from "./gate";
import { forgetfulKey, noteRemember } from "./remember";

const POLL_MS = 2_000;

type Mode = "locked" | "code" | "words";

/** The key came: the store opens with it (or, a stale key's store, moves under it). */
export type OnKey = (
  key: { dataKey: Uint8Array; epoch: number },
  remember: boolean,
) => Promise<void>;

export function UnlockPage({
  route,
  me,
  onUnlocked,
  onKey,
}: {
  route: "pair" | "dataHome";
  me: MeResponse | null;
  onUnlocked: () => void;
  onKey: OnKey;
}) {
  const device = useKeysDevice();
  // A browser unlocked before without remembering its key: the locked page
  // first (not after a stale key was forgotten: the code at once).
  const [mode, setMode] = useState<Mode>(() => {
    const stale = sessionStorage.getItem(STALE_KEY) !== null;
    sessionStorage.removeItem(STALE_KEY);
    const forgetful =
      device !== null &&
      localStorage.getItem(forgetfulKey(device.pocketId)) !== null;
    return forgetful && !stale ? "locked" : "code";
  });
  const [remember, setRemember] = useState(true);
  const email = me?.user.email ?? null;

  return (
    <div className="fixed inset-0 z-(--z-gate) overflow-y-auto bg-surface text-on-surface">
      <header className="flex items-center justify-between px-6 py-4">
        <span className="flex items-center gap-2">
          <PocketGlyph tone="primary" className="h-6 w-auto" />
          <Wordmark tone="primary" className="h-6" />
        </span>
        {email ? (
          <span className="text-body-medium text-on-surface-variant">
            {maskEmail(email)}
          </span>
        ) : null}
      </header>
      <main className="mx-auto max-w-180 px-6 pt-6 pb-12">
        {route === "dataHome" ? (
          <DataHomeNote />
        ) : mode === "locked" ? (
          <LockedPanel
            onCode={() => setMode("code")}
            onWords={() => setMode("words")}
          />
        ) : mode === "code" ? (
          <CodePanel
            remember={remember}
            onRemember={setRemember}
            onWords={() => setMode("words")}
            onUnlocked={onUnlocked}
            onKey={onKey}
          />
        ) : (
          <WordsPanel
            remember={remember}
            onUnlocked={onUnlocked}
            onKey={onKey}
          />
        )}
      </main>
    </div>
  );
}

function signOut() {
  api
    .authLogout()
    .catch(() => undefined)
    .finally(() => window.location.assign("/connexion"));
}

function LockedPanel({
  onCode,
  onWords,
}: {
  onCode: () => void;
  onWords: () => void;
}) {
  return (
    <section className="flex flex-col items-start gap-4">
      <Icon name="visibility_off" size={48} className="text-primary" />
      <h1 className="text-headline-medium">{C.lockedTitle}</h1>
      <p className="text-body-large text-on-surface-variant">{C.lockedBody}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" icon="smartphone" onClick={onCode}>
          {C.scanWithPhone}
        </Button>
        <Button variant="secondary" onClick={onWords}>
          {C.haveWords}
        </Button>
        <Button variant="text" icon="logout" onClick={signOut}>
          {C.signOut}
        </Button>
      </div>
    </section>
  );
}

/** _Ce navigateur a été retiré de ton Pocket._ (/unlock?etat=retire). */
export function RevokedPanel() {
  return (
    <section className="flex flex-col items-start gap-4">
      <Icon name="devices" size={48} className="text-primary" />
      <h1 className="text-headline-medium">{C.revokedTitle}</h1>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" href="/">
          {C.addAgain}
        </Button>
        <Button variant="text" icon="logout" onClick={signOut}>
          {C.signOut}
        </Button>
      </div>
    </section>
  );
}

function DataHomeNote() {
  return (
    <section className="flex flex-col items-start gap-4">
      <h1 className="text-headline-medium">{C.dataHomeTitle}</h1>
      <Button variant="text" icon="logout" onClick={signOut}>
        {C.signOut}
      </Button>
    </section>
  );
}

type CodeState =
  | { kind: "loading" }
  | {
      kind: "valid";
      pairing: OpenPairing;
      QrCode: typeof import("./qr-code").QrCode;
    }
  | { kind: "expired" }
  | { kind: "offline" };

function CodePanel({
  remember,
  onRemember,
  onWords,
  onUnlocked,
  onKey,
}: {
  remember: boolean;
  onRemember: (remember: boolean) => void;
  onWords: () => void;
  onUnlocked: () => void;
  onKey: OnKey;
}) {
  const device = useKeysDevice();
  const [state, setState] = useState<CodeState>({ kind: "loading" });
  const [failed, setFailed] = useState(false);
  const rememberRef = useRef(remember);
  rememberRef.current = remember;

  const fresh = useCallback(() => {
    setState({ kind: "loading" });
    // Only online pairing needs the encoder. Keep the existing loading
    // state until the tile and its code can be shown together.
    Promise.all([
      import("./qr-code"),
      openPairing(
        provider,
        api,
        window.location.origin,
        device?.keyPair ?? undefined,
      ),
    ]).then(
      ([{ QrCode }, pairing]) => setState({ kind: "valid", pairing, QrCode }),
      () => setState({ kind: "offline" }),
    );
  }, [device?.keyPair]);

  useEffect(fresh, [fresh]);

  // Polls the code until it's answered, gone or expired.
  useEffect(() => {
    if (state.kind !== "valid") return;
    const { pairing } = state;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (!live) return;
      if (Date.now() >= Date.parse(pairing.expiresAt)) {
        setState({ kind: "expired" });
        return;
      }
      try {
        const answer = await pollPairing(provider, api, pairing);
        if (!live) return;
        if (answer.status === "approved") {
          const { dataKey, epoch } = answer.handover;
          onUnlocked();
          if (device) noteRemember(device.pocketId, rememberRef.current);
          await onKey({ dataKey, epoch }, rememberRef.current);
          return;
        }
        if (answer.status === "gone") {
          setFailed(true);
          fresh();
          return;
        }
      } catch (error) {
        if (!live) return;
        if (error instanceof CryptoError) {
          setFailed(true);
          fresh();
          return;
        }
        // A network blip: the next tick tries again.
      }
      timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [state, onKey, onUnlocked, fresh, device]);

  return (
    <section
      aria-labelledby="pair-title"
      className="grid gap-8 expanded:grid-cols-[1fr_auto]"
    >
      <div className="flex flex-col gap-4">
        <h1 id="pair-title" className="text-headline-medium">
          {C.addTitle}
        </h1>
        <ol className="flex list-decimal flex-col gap-2 pl-6 text-body-large">
          {C.addSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {failed ? (
          <p role="status" className="text-body-medium text-on-surface-variant">
            {C.pairingFailed}
          </p>
        ) : null}
        {/* The way that needs no camera comes first by keyboard, right
            after the steps (10-accessibility; Phase 7, WA1). */}
        <div>
          <Button variant="text" onClick={onWords} className="-mx-3">
            {C.noPhone}
          </Button>
        </div>
        <div>
          <Checkbox
            label={C.remember}
            checked={remember}
            onChange={onRemember}
            className="-mx-4"
          />
          <p className="text-body-small text-on-surface-variant">
            {C.rememberHelp}
          </p>
        </div>
      </div>
      <div
        className="flex min-h-64 flex-col items-center gap-2"
        aria-live="polite"
      >
        {state.kind === "valid" ? (
          <>
            <state.QrCode
              text={state.pairing.qr}
              testDoor={device?.testDoor ?? false}
            />
            <p className="flex items-center gap-1 text-body-medium text-on-surface-variant">
              <Icon name="schedule" size={18} />
              {C.validFor}
            </p>
          </>
        ) : state.kind === "expired" ? (
          <div className="flex size-60 flex-col items-center justify-center gap-3 rounded-large bg-surface-container text-center">
            <Icon name="schedule" size={40} />
            <p className="text-body-large">{C.expired}</p>
            <Button variant="secondary" icon="sync" onClick={fresh}>
              {C.newCode}
            </Button>
          </div>
        ) : state.kind === "offline" ? (
          <div className="flex size-60 flex-col items-center justify-center gap-3 rounded-large bg-surface-container text-center">
            <Icon name="cloud_off" size={40} />
            <p className="text-body-large">{C.online}</p>
            <Button variant="secondary" icon="sync" onClick={fresh}>
              Réessayer
            </Button>
          </div>
        ) : (
          <div
            aria-hidden
            data-skeleton=""
            className="size-60 rounded-large bg-surface-container"
          />
        )}
      </div>
    </section>
  );
}

const EMPTY = Array.from({ length: 12 }, () => "");

function WordsPanel({
  remember,
  onUnlocked,
  onKey,
}: {
  remember: boolean;
  onUnlocked: () => void;
  onKey: OnKey;
}) {
  const device = useKeysDevice();
  const [typed, setTyped] = useState<string[]>(EMPTY);
  const [errors, setErrors] = useState<(string | null)[]>(
    EMPTY.map(() => null),
  );
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const unknown = wordEntryErrors(typed);
    setErrors(unknown);
    setNote(null);
    if (unknown.some((e) => e !== null)) return;
    setBusy(true);
    try {
      const { envelope } = await api.keysEnvelopeGet();
      // The home hasn't put its envelope up yet (sync just turned back on).
      if (!envelope) throw new NoEnvelopeError();
      const dataKey = await dataKeyFromWords(
        provider,
        typed.map((t) => resolveWord(t) ?? t),
        base64urlToBytes(envelope.blob),
        envelope.epoch,
      );
      onUnlocked();
      if (device) noteRemember(device.pocketId, remember);
      await onKey({ dataKey, epoch: envelope.epoch }, remember);
    } catch (error) {
      if (error instanceof PhraseError && error.index !== null) {
        const next = EMPTY.map(() => null as string | null);
        next[error.index] = typed[error.index]?.trim() || " ";
        setErrors(next);
      } else {
        setNote(wordsEntryNote(error) ?? C.wrongWords);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <h1 className="text-headline-medium">{C.entryTitle}</h1>
      <p id="words-hint" className="text-body-medium text-on-surface-variant">
        {C.entryHint}
      </p>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2 medium:grid-cols-3">
        {typed.map((value, i) => (
          <TextField
            // biome-ignore lint/suspicious/noArrayIndexKey: the 12 fields are fixed, by position
            key={i}
            label={wordLabel(i + 1)}
            value={value}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby="words-hint"
            errorText={errors[i] ? notInList(errors[i] as string) : null}
            onChange={(event) => {
              const next = [...typed];
              next[i] = event.target.value;
              setTyped(next);
            }}
          />
        ))}
      </div>
      {note ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-medium border border-outline-variant p-3 text-body-medium"
        >
          <Icon name="info" size={20} />
          {note}
        </p>
      ) : null}
      <Button variant="primary" type="submit" loading={busy} fullWidth>
        {C.openBudget}
      </Button>
    </form>
  );
}

/**
 * _Récupération de tes données… 42 %_ while the first pull runs: a
 * determinate bar (pairing.md § Added: first sync). `progress`: the sync's
 * (0 to 1), null until the relay has said how much there is.
 */
export function FirstSync({ progress }: { progress: number | null }) {
  const percent = percentText(progress ?? 0);
  const value = Number.parseInt(percent, 10);
  return (
    <div className="fixed inset-0 z-(--z-gate) grid place-items-center bg-surface text-on-surface">
      <div className="flex w-80 flex-col gap-3" aria-live="polite">
        <p className="flex justify-between gap-4 text-title-medium">
          <span id="first-sync">{C.firstSync}</span>
          <span className="tabular-nums">{percent}</span>
        </p>
        <div
          role="progressbar"
          aria-labelledby="first-sync"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={value}
          className="h-1 overflow-hidden rounded-full bg-surface-container-highest"
        >
          <div
            className="h-full rounded-full bg-primary motion-safe:transition-[width] motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default"
            style={{ width: `${value}%` }}
          />
        </div>
      </div>
    </div>
  );
}
