"use client";
// The 12 words on the web (docs/design/screens/recovery-phrase.md): one
// page, the words visible at once in their numbered grid, read row by row
// (four columns of three when wide, three otherwise, two at large text);
// the warning; _Imprimer le kit de récupération_ and _C’est noté_, which
// notes them and goes on to Home. Then the printable kit.
import {
  KEYS_COPY as C,
  dayMonthYear,
  kitCreated,
  maskEmail,
  NBSP,
  shownWord,
  wordLabel,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useToday } from "@/local/react";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { PocketGlyph, Wordmark } from "@/ui/system/wordmark";
import { useKeysDevice } from "./gate";
import { KEY_ERRORS } from "./key-errors";
import { wordsWait } from "./rotation-key";
import { phraseChanged, usePhraseOrLeave } from "./use-phrase";
import { phraseVault } from "./vault";

/** _Retour_ (09-content § Back a step): the kit's way back to the words. */
const BACK = "Retour";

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

const GRID = "grid grid-cols-2 gap-2 medium:grid-cols-3 expanded:grid-cols-4";
const CELL =
  "flex items-baseline gap-2 rounded-medium bg-surface-container-low px-3 py-2";

/** The numbered grid, row by row: _Mot n° 1, abeille_ to a screen reader. */
export function WordGrid({ words }: { words: readonly string[] }) {
  return (
    <ol aria-label={C.gridLabel} className={GRID}>
      {words.map((word, i) => (
        <li
          key={word + String(i)}
          aria-label={`${wordLabel(i + 1)}, ${shownWord(word)}`}
          className={CELL}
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
  const router = useRouter();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const noting = useRef(false);
  // Also when the page, kept behind Home, shows again: the button works again.
  useEffect(() => {
    noting.current = false;
    titleRef.current?.focus();
  }, []);

  const note = () => {
    if (!device || noting.current) return;
    noting.current = true;
    const goOn = () => router.push("/");
    // Not kept as noted: on all the same, Home's reminder asks again.
    phraseVault()
      .markNoted(device.pocketId)
      .then(phraseChanged)
      .then(goOn, goOn);
  };

  return (
    <article className={PAGE}>
      <h1
        ref={titleRef}
        tabIndex={-1}
        className="text-headline-small focus:outline-none"
      >
        {C.phraseTitle}
      </h1>
      <p className="text-body-large">
        {kept?.doubted
          ? KEY_ERRORS.wordsMayBeOld
          : kept && !kept.noted && device && wordsWait(device.pocketId)
            ? KEY_ERRORS.wordsToNote
            : C.phraseIntro}
      </p>
      {kept ? (
        <WordGrid words={kept.words} />
      ) : (
        // The grid's twelve cells, empty: nothing under them moves, not even
        // with no words here, until the page gives way to Réglages.
        <div aria-hidden data-skeleton="" className={GRID}>
          {Array.from({ length: 12 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: twelve fixed cells
            <div key={i} className={cx(CELL, "text-title-medium")}>
              {NBSP}
            </div>
          ))}
        </div>
      )}
      <Warning />
      <p className="text-body-small text-on-surface-variant">{C.phraseHint}</p>
      {/* Words to check are neither printed nor noted as the good ones. */}
      {kept && !kept.doubted ? (
        <div
          data-recovery-actions=""
          className="flex flex-wrap justify-end gap-2"
        >
          <Button variant="secondary" icon="print" href="/phrase/kit">
            {C.printKit}
          </Button>
          <Button variant="primary" onClick={note}>
            {C.noted}
          </Button>
        </div>
      ) : null}
    </article>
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
  // The account's address once `me()` has answered; null when it failed:
  // the kit prints all the same, the line left blank (WX14).
  const [account, setAccount] = useState<{ email: string | null } | null>(null);
  const printed = useRef(false);
  useEffect(() => {
    api.me().then(
      (me) => setAccount({ email: me.user.email }),
      () => setAccount({ email: null }),
    );
  }, []);
  useEffect(() => {
    if (!device) return;
    const done = () => {
      void phraseVault().markNoted(device.pocketId).then(phraseChanged);
    };
    window.addEventListener("afterprint", done);
    return () => window.removeEventListener("afterprint", done);
  }, [device]);
  useEffect(() => {
    if (!kept || kept.doubted || !device || account === null || printed.current)
      return;
    printed.current = true;
    window.print();
  }, [kept, device, account]);
  const router = useRouter();
  const doubted = kept?.doubted ?? false;
  useEffect(() => {
    if (doubted) router.replace("/phrase");
  }, [doubted, router]);
  if (!kept || doubted) return null;
  const email = account?.email ?? null;
  const created = dayMonthYear(today);
  return (
    <div className="pocket-kit mx-auto max-w-180 bg-object p-8 text-ink">
      {/* On screen only: back to the words, or the print dialog again
          (after a cancel). */}
      <div className="mb-4 flex flex-wrap justify-between gap-2 print:hidden">
        <Button variant="text" icon="arrow_back" href="/phrase" flush="start">
          {BACK}
        </Button>
        <Button variant="secondary" icon="print" onClick={() => window.print()}>
          {C.printKit}
        </Button>
      </div>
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
        <Icon name="shield" size={24} />
        {C.kitCare}
      </p>
    </div>
  );
}
