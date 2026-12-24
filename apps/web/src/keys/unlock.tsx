"use client";
// A browser without the key (docs/design/screens/pairing.md § Web layout: a
// new browser, § J’ai mes 12 mots, § Web: unlocking a browser), outside the
// app shell: the wordmark, the masked address, then the code with its steps
// and _Se souvenir de ce navigateur_, or the 12 words; the locked page of a
// browser that didn't remember its key; the first sync.
import {
  KEYS_COPY as C,
  CryptoError,
  type MeResponse,
  maskEmail,
  OlderKeyError,
  type OpenPairing,
  openPairing,
  percentText,
  pollPairing,
} from "@pocket/shared";
import {
  type Ref,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { api } from "@/lib/api";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { Icon } from "@/ui/system/icon";
import { Reveal } from "@/ui/system/reveal";
import { SnackbarProvider, useSnackbar } from "@/ui/system/snackbar";
import { PocketGlyph, Wordmark } from "@/ui/system/wordmark";
import { provider, STALE_KEY, useKeysDevice } from "./gate";
import { keysErrorMessage } from "./key-errors";
import { forgetfulKey, noteRemember } from "./remember";
import { RevokedSignOut, SignOutButton } from "./sign-out";

const POLL_MS = 2_000;

type Mode = "locked" | "code" | "words";

const NO_WORDS = Array.from({ length: 12 }, () => "");

/** The key came: the store opens with it (or, a stale key's store, moves under it). */
export type OnKey = (
  key: { dataKey: Uint8Array; epoch: number },
  remember: boolean,
  /** The 12 words that gave it. */
  opened?: readonly string[],
) => Promise<void>;

type UnlockProps = {
  route: "pair" | "dataHome";
  me: MeResponse | null;
  onUnlocked: () => void;
  onKey: OnKey;
};

/**
 * The page covers the app, its snackbars included (04-layout § Layers), so it
 * has its own: a sign-out that failed, the 12 words that couldn't load.
 *
 * It covers at once and leaves at once, and so does each panel and the code:
 * the words and the code are never kept or copied for an exit. Only what
 * comes in fades (06-motion § Other changes).
 */
export function UnlockPage(props: UnlockProps) {
  return (
    <div className="fixed inset-0 z-(--z-gate) overflow-y-auto bg-surface text-on-surface">
      <SnackbarProvider>
        <UnlockContent {...props} />
      </SnackbarProvider>
    </div>
  );
}

function UnlockContent({ route, me, onUnlocked, onKey }: UnlockProps) {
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
  const words = useWords(mode, setMode);
  const main = useRef<HTMLElement>(null);
  const shown = useRef(mode);
  useLayoutEffect(() => {
    // The button that asked went with its panel: the focus to the new one.
    if (shown.current !== mode) main.current?.focus();
    shown.current = mode;
  }, [mode]);

  return (
    <>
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
      <main
        ref={main}
        tabIndex={-1}
        className="mx-auto max-w-180 px-6 pt-6 pb-12 outline-none"
      >
        <Reveal show fade swap={mode}>
          {route === "dataHome" ? (
            <DataHomeNote />
          ) : mode === "locked" ? (
            <LockedPanel onCode={() => setMode("code")} onWords={words.open} />
          ) : mode === "code" || !words.Panel ? (
            <CodePanel
              remember={remember}
              onRemember={setRemember}
              onWords={words.open}
              onUnlocked={onUnlocked}
              onKey={onKey}
            />
          ) : (
            <words.Panel
              typed={words.typed}
              onTyped={words.setTyped}
              onBack={words.leave}
              onOpened={words.done}
              remember={remember}
              onUnlocked={onUnlocked}
              onKey={onKey}
            />
          )}
        </Reveal>
      </main>
    </>
  );
}

/**
 * _J’ai mes 12 mots_ over the page it was opened from: its own history
 * entry, so _Retour_ and the browser's Back both lead there. What was typed
 * stays while this page does. Its code comes when it is asked for, as the
 * QR code's: the entry needs a connection anyway.
 */
function useWords(mode: Mode, setMode: (mode: Mode) => void) {
  const snackbar = useSnackbar();
  const [typed, setTyped] = useState(NO_WORDS);
  const [Panel, setPanel] = useState<
    typeof import("./words-panel").WordsPanel | null
  >(null);
  const from = useRef<Mode>(mode);
  const opened = useRef(false);
  useEffect(() => {
    if (mode !== "words") return;
    const back = () => {
      if (!opened.current) setMode(from.current);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [mode, setMode]);
  const open = () => {
    import("./words-panel").then(
      ({ WordsPanel }) => {
        from.current = mode;
        setPanel(() => WordsPanel);
        window.history.pushState(null, "");
        setMode("words");
      },
      () => snackbar.show(C.online),
    );
  };
  const leave = () => window.history.back();
  /** The budget opened: the entry goes too, and no page shows meanwhile. */
  const done = () => {
    opened.current = true;
    leave();
  };
  return { typed, setTyped, Panel, open, leave, done };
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
        <SignOutButton />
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
        <RevokedSignOut />
      </div>
    </section>
  );
}

function DataHomeNote() {
  return (
    <section className="flex flex-col items-start gap-4">
      <h1 className="text-headline-medium">{C.dataHomeTitle}</h1>
      <SignOutButton flush="start" />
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
  const [failed, setFailed] = useState<string | null>(null);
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
  const expired = state.kind === "expired";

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
          setFailed(C.pairingFailed);
          fresh();
          return;
        }
      } catch (error) {
        if (!live) return;
        const older = error instanceof OlderKeyError;
        if (older || error instanceof CryptoError) {
          setFailed(older ? keysErrorMessage(error) : C.pairingFailed);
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
        <Reveal show={failed !== null} className="[--reveal-gap:--spacing(4)]">
          <p role="status" className="text-body-medium text-on-surface-variant">
            {failed}
          </p>
        </Reveal>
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
        {/* Signed in with the wrong Google account: the way out. */}
        <div>
          <SignOutButton flush="start" />
        </div>
      </div>
      <div className="min-h-64" aria-live="polite">
        <Reveal
          show
          fade
          swap={state.kind}
          className="flex flex-col items-center gap-2"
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
          ) : state.kind === "loading" ? (
            <div
              aria-hidden
              data-skeleton=""
              className="size-60 rounded-large bg-surface-container"
            />
          ) : (
            <div className="flex size-60 flex-col items-center justify-center gap-3 rounded-large bg-surface-container text-center">
              <Icon name={expired ? "schedule" : "cloud_off"} size={40} />
              <p className="text-body-large">
                {expired ? C.expired : C.online}
              </p>
              <Button variant="secondary" icon="sync" onClick={fresh}>
                {expired ? C.newCode : "Réessayer"}
              </Button>
            </div>
          )}
        </Reveal>
      </div>
    </section>
  );
}

/**
 * _Récupération de tes données… 42 %_ while the first pull runs: a
 * determinate bar (pairing.md § Added: first sync). `progress`: the sync's
 * (0 to 1), null until the relay has said how much there is. It covers at
 * once; `leaving`: it fades out over the budget.
 */
export function FirstSync({
  progress,
  leaving = false,
  ref,
}: {
  progress: number | null;
  leaving?: boolean;
  ref?: Ref<HTMLDivElement>;
}) {
  const percent = percentText(progress ?? 0);
  const value = Number.parseInt(percent, 10);
  return (
    <div
      ref={ref}
      data-out={leaving || undefined}
      className="m-fade fixed inset-0 z-(--z-gate) grid place-items-center bg-surface text-on-surface"
    >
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
            className="h-full rounded-full bg-primary motion-safe:transition-[translate] motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default"
            style={{ translate: `${value - 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}
