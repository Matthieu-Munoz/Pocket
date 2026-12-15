"use client";
// The 12 words on the web (docs/design/screens/recovery-phrase.md): hidden
// first, every time (it may be opened in public); the numbered grid read row
// by row (four columns of three when wide, three otherwise, two at large
// text); the warning; _Imprimer le kit de récupération_ and _Je les ai
// notés_. Then _Vérifions trois mots_, and the printable kit.
import {
  KEYS_COPY as C,
  checkVerifyWords,
  dayMonthYear,
  kitCreated,
  maskEmail,
  notThatWord,
  shownWord,
  type VerifyMark,
  verifyPositions,
  wordLabel,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useToday } from "@/local/react";
import { Button } from "@/ui/system/button";
import { Icon } from "@/ui/system/icon";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/text-field";
import { PocketGlyph, Wordmark } from "@/ui/system/wordmark";
import { useKeysDevice } from "./gate";
import { phraseChanged, usePhrase, usePhraseOrLeave } from "./use-phrase";
import { phraseVault } from "./vault";

/** The reading page (recovery-phrase.md § Web layout), with the app's side margins. */
const PAGE =
  "mx-auto flex max-w-180 flex-col gap-4 px-4 py-4 medium:px-6 expanded:px-8";

function Warning() {
  return (
    <p className="flex items-start gap-3 rounded-medium border border-outline p-4 text-body-large">
      <Icon name="info" size={24} className="shrink-0 text-primary" />
      {C.phraseWarning}
    </p>
  );
}

/** The numbered grid, row by row: _Mot n° 1, abeille_ to a screen reader. */
export function WordGrid({ words }: { words: readonly string[] }) {
  return (
    <ol
      aria-label={C.gridLabel}
      className="grid grid-cols-2 gap-2 medium:grid-cols-3 expanded:grid-cols-4"
    >
      {words.map((word, i) => (
        <li
          key={word + String(i)}
          aria-label={`${wordLabel(i + 1)}, ${shownWord(word)}`}
          className="flex items-baseline gap-2 rounded-medium bg-surface-container-low px-3 py-2"
        >
          <span
            aria-hidden
            className="text-body-medium text-on-surface-variant"
          >
            {i + 1}
          </span>
          <span aria-hidden className="text-title-medium tracking-wide">
            {shownWord(word)}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function PhraseScreen() {
  const device = useKeysDevice();
  const kept = usePhraseOrLeave(device?.pocketId ?? null);
  const [shown, setShown] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (shown) gridRef.current?.focus();
  }, [shown]);

  return (
    <article className={PAGE}>
      <h1 className="text-headline-small">{C.phraseTitle}</h1>
      <p className="text-body-large">{C.phraseIntro}</p>
      {kept === undefined ? (
        <div
          aria-hidden
          data-skeleton=""
          className="h-48 rounded-large bg-surface-container"
        />
      ) : kept === null ? null : shown ? (
        <div ref={gridRef} tabIndex={-1} className="outline-none">
          <WordGrid words={kept.words} />
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-large border-2 border-dashed border-outline-variant p-6 text-center">
          <Icon name="visibility_off" size={40} />
          <p className="text-body-large">{C.hiddenTitle}</p>
          <Button
            variant="secondary"
            icon="visibility"
            onClick={() => setShown(true)}
          >
            {C.showWords}
          </Button>
        </div>
      )}
      <Warning />
      <p className="text-body-small text-on-surface-variant">{C.phraseHint}</p>
      {kept ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" icon="download" href="/phrase/kit">
            {C.printKit}
          </Button>
          <Button variant="primary" href="/phrase/verify">
            {C.noted}
          </Button>
        </div>
      ) : null}
    </article>
  );
}

export function VerifyScreen() {
  const device = useKeysDevice();
  const kept = usePhraseOrLeave(device?.pocketId ?? null);
  const router = useRouter();
  const snackbar = useSnackbar();
  const hintId = useId();
  const [positions] = useState(() =>
    verifyPositions((n) => {
      const r = new Uint32Array(1);
      crypto.getRandomValues(r);
      return (r[0] as number) % n;
    }),
  );
  const [typed, setTyped] = useState(["", "", ""]);
  const [marks, setMarks] = useState<VerifyMark[] | null>(null);

  const submit = async () => {
    if (!kept || !device) return;
    const next = checkVerifyWords(kept.words, positions, typed);
    setMarks(next);
    if (next.every((m) => m === "ok")) {
      await phraseVault().markNoted(device.pocketId);
      phraseChanged();
      snackbar.show(C.verified);
      router.push("/");
    }
  };

  return (
    <form
      className={PAGE}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <h1 className="text-headline-small">{C.verifyTitle}</h1>
      <p id={hintId} className="text-body-medium text-on-surface-variant">
        {C.verifyHint}
      </p>
      {positions.map((position, i) => (
        <TextField
          key={position}
          label={wordLabel(position + 1)}
          value={typed[i] ?? ""}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby={hintId}
          errorText={marks?.[i] === "wrong" ? notThatWord(position + 1) : null}
          trailing={
            marks?.[i] === "ok" ? (
              <Icon name="check" size={20} className="text-primary" />
            ) : undefined
          }
          onChange={(event) => {
            const next = [...typed];
            next[i] = event.target.value;
            setTyped(next);
          }}
        />
      ))}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="text" href="/phrase">
          {C.reviewWords}
        </Button>
        <Button variant="primary" type="submit">
          {C.verify}
        </Button>
      </div>
    </form>
  );
}

/**
 * The recovery kit (recovery-phrase.md § The recovery kit): black on white
 * whatever the theme, printed alone (the app's shell hidden from the
 * printout). Printing it counts as noting the words.
 */
export function KitPage() {
  // The day the kit is printed, at the store's corrected clock (R4).
  const today = useToday();
  const device = useKeysDevice();
  const kept = usePhraseOrLeave(device?.pocketId ?? null);
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    api.me().then(
      (me) => setEmail(me.user.email),
      () => {},
    );
  }, []);
  useEffect(() => {
    if (!kept || !device || email === null) return;
    const done = () => {
      void phraseVault().markNoted(device.pocketId).then(phraseChanged);
    };
    window.addEventListener("afterprint", done);
    window.print();
    return () => window.removeEventListener("afterprint", done);
  }, [kept, device, email]);
  if (!kept) return null;
  const created = dayMonthYear(today);
  return (
    <div className="pocket-kit mx-auto max-w-180 bg-object p-8 text-ink">
      <style>{`@media print { body * { visibility: hidden; } .pocket-kit, .pocket-kit * { visibility: visible; } .pocket-kit { position: absolute; inset: 0; } }`}</style>
      <p className="flex items-center gap-2">
        <PocketGlyph tone="onSurface" className="h-6 w-auto" />
        <Wordmark tone="onSurface" className="h-6" decorative />
      </p>
      <h1 className="mt-4 text-headline-small">{C.kitTitle}</h1>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 text-body-large">
        <dt>{C.kitAccount}</dt>
        <dd>{email ? maskEmail(email) : ""}</dd>
      </dl>
      <p className="text-body-large">{kitCreated(created)}</p>
      <h2 className="mt-6 text-title-medium">{C.kitWords}</h2>
      <ol className="mt-2 grid grid-cols-3 gap-3">
        {kept.words.map((word, i) => (
          <li
            key={word + String(i)}
            className="rounded-small border-2 border-ink px-3 py-3 text-title-large tracking-widest"
          >
            <span className="text-body-medium">{i + 1}. </span>
            {shownWord(word)}
          </li>
        ))}
      </ol>
      <p className="mt-6 text-body-large">{C.kitHowTo}</p>
      <p className="mt-4 flex items-start gap-2 text-body-large">
        <Icon name="info" size={24} />
        {C.kitCare}
      </p>
    </div>
  );
}

/**
 * Home's first banner until the words are checked (home.md § Banners), on
 * the browser that holds them: _Note tes 12 mots de récupération_, _Les
 * noter_. No close.
 */
export function PhraseBanner() {
  const device = useKeysDevice();
  const kept = usePhrase(device?.pocketId ?? null);
  const id = useId();
  if (!kept || kept.noted) return null;
  return (
    <section aria-labelledby={id} className="pb-6">
      <div className="mt-2 flex min-h-18 items-center gap-2 rounded-large bg-surface-container-low py-3 ps-4 pe-2 medium:mt-0 medium:gap-4">
        <Icon name="info" size={24} className="shrink-0 text-primary" />
        {/* Two lines at most at compact, as Home's other banners (M4). */}
        <div className="flex min-w-0 flex-1 items-center gap-x-2 medium:gap-x-4">
          <div className="flex min-w-0 flex-1 flex-col">
            <h2
              id={id}
              className="line-clamp-2 text-body-large text-on-surface medium:line-clamp-none"
            >
              {C.bannerTitle}
            </h2>
            <p className="text-body-small text-on-surface-variant max-medium:sr-only">
              {C.bannerBody}
            </p>
          </div>
          <Button variant="text" href="/phrase">
            {C.bannerAction}
          </Button>
        </div>
      </div>
    </section>
  );
}
