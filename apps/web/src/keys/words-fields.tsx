"use client";
// The twelve fields of the recovery words (pairing.md § J’ai mes 12 mots):
// they take several words pasted at once, complete a word as it is left, and
// say which one is blank or not in the list, the first of them focused. No
// word is ever offered to copy. Used by the pairing page and by the backup
// saved before sync goes off.
import {
  completeWord,
  notInList,
  PhraseError,
  pasteWords,
  resolveWord,
  wordEntryErrors,
  wordLabel,
} from "@pocket/shared";
import { type ClipboardEvent, useRef, useState } from "react";
import { TextField } from "@/ui/system/text-field";

const NO_ERRORS = Array.from({ length: 12 }, () => null as string | null);

/** `check`: the twelve words, or null once a field says what is wrong. `refuse`: the word a `PhraseError` names. */
export function useWordsFields(
  typed: readonly string[],
  onTyped: (typed: string[]) => void,
) {
  const [errors, setErrors] = useState(NO_ERRORS);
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

  const show = (next: (string | null)[]) => {
    setErrors(next);
    fields.current[next.findIndex((e) => e !== null)]?.focus();
  };

  const check = (): string[] | null => {
    const found = wordEntryErrors(typed);
    setErrors(found);
    if (found.some((e) => e !== null)) {
      show(found);
      return null;
    }
    return typed.map((t) => resolveWord(t) ?? t);
  };

  const refuse = (error: unknown): boolean => {
    if (!(error instanceof PhraseError) || error.index === null) return false;
    const at = error.index;
    show(typed.map((t, i) => (i === at ? notInList(t.trim()) : null)));
    return true;
  };

  return {
    check,
    refuse,
    fields: (hintId: string) =>
      typed.map((value, i) => (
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
          {...(errors[i] ? null : { "aria-describedby": hintId })}
          onChange={(event) => change(i, event.target.value)}
          onPaste={(event) => paste(i, event)}
          onBlur={() => leave(i)}
        />
      )),
  };
}
