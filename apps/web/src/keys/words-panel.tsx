"use client";
// _J’ai mes 12 mots_ on a browser without its key (pairing.md § J’ai mes 12
// mots): twelve fields that take several words pasted at once, complete a
// word as it is left, and say which one is blank or not in the list, the
// first of them focused. Loaded when it is opened (unlock.tsx). No word is
// ever offered to copy.
import {
  base64urlToBytes,
  KEYS_COPY as C,
  completeWord,
  dataKeyFromWords,
  NoEnvelopeError,
  notInList,
  OlderKeyError,
  PhraseError,
  pasteWords,
  resolveWord,
  wordEntryErrors,
  wordLabel,
  wordsEntryNote,
} from "@pocket/shared";
import { type ClipboardEvent, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/ui/system/button";
import { Icon } from "@/ui/system/icon";
import { Reveal } from "@/ui/system/reveal";
import { TextField } from "@/ui/system/text-field";
import { provider, useKeysDevice } from "./gate";
import { keysErrorMessage } from "./key-errors";
import { noteRemember } from "./remember";
import { SignOutButton } from "./sign-out";
import type { OnKey } from "./unlock";

/** _Retour_ (09-content § Back a step). */
const BACK = "Retour";

const NO_ERRORS = Array.from({ length: 12 }, () => null as string | null);

export function WordsPanel({
  typed,
  onTyped,
  onBack,
  onOpened,
  remember,
  onUnlocked,
  onKey,
}: {
  /** The page's, so going back to the code loses none. */
  typed: readonly string[];
  onTyped: (typed: string[]) => void;
  onBack: () => void;
  /** The key opened the store: the page goes. */
  onOpened: () => void;
  remember: boolean;
  onUnlocked: () => void;
  onKey: OnKey;
}) {
  const device = useKeysDevice();
  const [errors, setErrors] = useState(NO_ERRORS);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fields = useRef<(HTMLInputElement | null)[]>([]);

  // What is typed as of now: a paste moves the focus, and the field it
  // leaves reads its new word, not the last render's.
  const now = useRef(typed);
  now.current = typed;
  const set = (next: string[]) => {
    now.current = next;
    onTyped(next);
  };
  const change = (i: number, value: string) =>
    set(now.current.map((t, j) => (j === i ? value : t)));

  const paste = (i: number, event: ClipboardEvent<HTMLInputElement>) => {
    const next = pasteWords(typed, i, event.clipboardData.getData("text"));
    // One word: the browser's own paste, where the caret is.
    if (!next) return;
    event.preventDefault();
    set(next);
    setErrors((all) => all.map((e, j) => (next[j] === typed[j] ? e : null)));
    const blank = next.findIndex((t, j) => j > i && t.trim() === "");
    fields.current[blank < 0 ? next.length - 1 : blank]?.focus();
  };

  const leave = (i: number) => {
    const value = now.current[i] ?? "";
    const word = completeWord(value);
    if (word !== value) change(i, word);
    if (resolveWord(value) !== null) {
      setErrors((all) => all.map((e, j) => (j === i ? null : e)));
    }
  };

  const refuse = (next: (string | null)[]) => {
    setErrors(next);
    fields.current[next.findIndex((e) => e !== null)]?.focus();
  };

  const submit = async () => {
    const found = wordEntryErrors(typed);
    setErrors(found);
    setNote(null);
    if (found.some((e) => e !== null)) return refuse(found);
    setBusy(true);
    try {
      const { envelope } = await api.keysEnvelopeGet();
      // The home hasn't put its envelope up yet (sync just turned back on).
      if (!envelope) throw new NoEnvelopeError();
      const words = typed.map((t) => resolveWord(t) ?? t);
      const dataKey = await dataKeyFromWords(
        provider,
        words,
        base64urlToBytes(envelope.blob),
        envelope.epoch,
      );
      onUnlocked();
      if (device) noteRemember(device.pocketId, remember);
      await onKey({ dataKey, epoch: envelope.epoch }, remember, words);
      onOpened();
    } catch (error) {
      if (error instanceof PhraseError && error.index !== null) {
        const at = error.index;
        refuse(typed.map((t, i) => (i === at ? notInList(t.trim()) : null)));
      } else {
        setNote(
          error instanceof OlderKeyError
            ? keysErrorMessage(error)
            : (wordsEntryNote(error) ?? C.wrongWords),
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div>
          <Button
            variant="text"
            icon="arrow_back"
            flush="start"
            onClick={onBack}
          >
            {BACK}
          </Button>
        </div>
        <h1 className="text-headline-medium">{C.entryTitle}</h1>
        <p id="words-hint" className="text-body-medium text-on-surface-variant">
          {C.entryHint}
        </p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 medium:grid-cols-3">
          {typed.map((value, i) => (
            <TextField
              // biome-ignore lint/suspicious/noArrayIndexKey: the 12 fields are fixed, by position
              key={i}
              ref={(el) => {
                fields.current[i] = el;
              }}
              label={wordLabel(i + 1)}
              value={value}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              errorText={errors[i]}
              // It quotes the word: gone as soon as it is.
              errorAtOnce
              // In error, the field is described by its error instead.
              {...(errors[i] ? null : { "aria-describedby": "words-hint" })}
              onChange={(event) => change(i, event.target.value)}
              onPaste={(event) => paste(i, event)}
              onBlur={() => leave(i)}
            />
          ))}
        </div>
        <Reveal show={note !== null} className="[--reveal-gap:--spacing(4)]">
          <p
            role="status"
            className="flex items-center gap-2 rounded-medium border border-outline-variant p-3 text-body-medium"
          >
            <Icon name="info" size={20} />
            {note}
          </p>
        </Reveal>
        <Button variant="primary" type="submit" loading={busy} fullWidth>
          {C.openBudget}
        </Button>
      </form>
      {/* Its dialog holds a form of its own: outside this one. */}
      <div>
        <SignOutButton flush="start" />
      </div>
    </div>
  );
}
