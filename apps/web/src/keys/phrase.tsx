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
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useLatestStore } from "@/lib/latest-store";
import { useStoreActions } from "@/local";
import { useToday } from "@/local/react";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { Reveal } from "@/ui/system/reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { PocketGlyph, Wordmark } from "@/ui/system/wordmark";
import { changedElsewhere, otherKey } from "./envelope";
import { envelopeDeps, useKeysDevice } from "./gate";
import { NEW_WORDS } from "./new-words-copy";
import { rotationWords } from "./rotation-key";
import { usePhraseOrLeave } from "./shown-phrase";
import { phraseChanged } from "./use-phrase";
import { type KeptPhrase, phraseVault } from "./vault";

/** _Retour_ (09-content § Back a step): the kit's way back to the words. */
const BACK = "Retour";

/** The reading page (recovery-phrase.md § Web layout), with the app's side margins. */
const PAGE =
  "mx-auto flex max-w-180 flex-col gap-4 px-4 py-4 medium:px-6 expanded:px-8";

/**
 * _C’est noté_: the words the page shows are marked here, or, new ones (a
 * change of key's, or /phrase/new's), put in place of the old ones. Resolves
 * true when they are. False, `note` says which words open the budget, and the
 * page stays with the same ones; another device's change leaves for Réglages.
 */
function useNoteWords() {
  const device = useKeysDevice();
  const { dataKey, syncNow } = useStoreActions();
  const latest = useLatestStore();
  const router = useRouter();
  const snackbar = useSnackbar();
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const noteWords = useCallback(
    async (kept: KeptPhrase): Promise<boolean> => {
      if (!device) return false;
      const { pocketId } = device;
      const ofKey = !kept.next && rotationWords(pocketId) !== null;
      if (!kept.next && !ofKey) {
        // Not kept as noted: on all the same, Home's reminder asks again.
        await phraseVault()
          .markNoted(pocketId)
          .then(phraseChanged)
          .catch(() => {});
        return true;
      }
      setBusy(true);
      setNote(null);
      try {
        if (ofKey) {
          const { takeRotationWords } = await import("./launch");
          const why = await takeRotationWords(
            {
              pocketId,
              envelope: envelopeDeps(),
              store: latest,
              refused: false,
              say: snackbar.show,
            },
            kept.words,
          );
          setNote(why);
          return why === null;
        }
        const { takeNewWords, newWordsMessage } = await import("./new-words");
        try {
          const deps = { ...envelopeDeps(), keys: { recall: dataKey } };
          await takeNewWords(deps, pocketId, kept.words);
          return true;
        } catch (error) {
          if (changedElsewhere(error) || otherKey(error)) {
            snackbar.show(newWordsMessage(error));
            router.replace("/settings");
            // Under another key now, this browser is asked to be added again.
            if (otherKey(error)) syncNow();
          } else setNote(newWordsMessage(error));
        }
      } catch {
        // Its code couldn't come: nothing was sent now.
        setNote(
          kept.waits === "unsure"
            ? NEW_WORDS.unsure
            : `${NEW_WORDS.unchanged} ${NEW_WORDS.retry}`,
        );
      } finally {
        setBusy(false);
      }
      return false;
    },
    [device, dataKey, syncNow, latest, router, snackbar],
  );
  return { noteWords, note, busy };
}

/** What the page says of new words noted before, not surely in place. */
const stillWaits = ({ waits }: KeptPhrase): string | null =>
  waits === "unsure"
    ? NEW_WORDS.unsure
    : waits
      ? `${NEW_WORDS.unchanged} ${NEW_WORDS.later}`
      : null;

/** Why the new words aren't in place, over the buttons. */
function NotInPlace({
  note,
  className,
}: {
  note: string | null;
  className: string;
}) {
  return (
    <Reveal show={note !== null} className={className}>
      <p
        role="status"
        className="flex items-center gap-2 rounded-medium border border-outline-variant p-3 text-body-medium"
      >
        <Icon name="info" size={20} className="shrink-0" />
        {note}
      </p>
    </Reveal>
  );
}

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

/** `fresh`: /phrase/new, the words that will replace the ones in use. */
export function PhraseScreen({ fresh = false }: { fresh?: boolean }) {
  const device = useKeysDevice();
  const kept = usePhraseOrLeave(device?.pocketId ?? null, fresh);
  const { noteWords, note: notInPlace, busy } = useNoteWords();
  const router = useRouter();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const noting = useRef(false);
  // Also when the page, kept behind Home, shows again: the button works again.
  useEffect(() => {
    noting.current = false;
    titleRef.current?.focus();
  }, []);

  // What the last press said holds while nothing settled it since.
  const settled = kept?.noted && !kept.waits && !kept.doubted;
  const said = settled
    ? null
    : (notInPlace ?? (kept ? stillWaits(kept) : null));

  const note = () => {
    if (!kept || noting.current) return;
    noting.current = true;
    void noteWords(kept).then((done) => {
      if (done) router.push("/");
      else noting.current = false;
    });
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
          ? NEW_WORDS.mayBeOld
          : kept?.next || (kept && device && rotationWords(device.pocketId))
            ? NEW_WORDS.toNote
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
      <NotInPlace note={said} className="[--reveal-gap:--spacing(4)]" />
      {/* Words to check are neither printed nor noted as the good ones. */}
      {kept && !kept.doubted ? (
        <div
          data-recovery-actions=""
          className="flex flex-wrap justify-end gap-2"
        >
          <Button
            variant="secondary"
            icon="print"
            href={kept.next ? "/phrase/new/kit" : "/phrase/kit"}
          >
            {C.printKit}
          </Button>
          <Button variant="primary" loading={busy} onClick={note}>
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
 * printout). Printing it counts as noting words in use; new ones that will
 * replace them wait for _C’est noté_, and the page says so.
 */
export function KitPage({ fresh = false }: { fresh?: boolean }) {
  // The day the kit is printed, at the store's corrected clock (R4).
  const today = useToday();
  const device = useKeysDevice();
  const kept = usePhraseOrLeave(device?.pocketId ?? null, fresh);
  const { noteWords } = useNoteWords();
  const waiting =
    kept?.next === true ||
    (device !== null && rotationWords(device.pocketId) !== null);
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
    if (!kept || kept.doubted || waiting) return;
    const done = () => void noteWords(kept);
    window.addEventListener("afterprint", done);
    return () => window.removeEventListener("afterprint", done);
  }, [kept, waiting, noteWords]);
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
        <Button
          variant="text"
          icon="arrow_back"
          href={fresh ? "/phrase/new" : "/phrase"}
          flush="start"
        >
          {BACK}
        </Button>
        <Button variant="secondary" icon="print" onClick={() => window.print()}>
          {C.printKit}
        </Button>
      </div>
      {/* A Reveal sets its own display: hidden on paper from around it. */}
      <div className="print:hidden">
        <NotInPlace
          note={waiting ? NEW_WORDS.printed : null}
          className={waiting ? "mb-4" : ""}
        />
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
