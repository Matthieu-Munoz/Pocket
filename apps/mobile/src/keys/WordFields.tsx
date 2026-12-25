// The 12 fields of _J’ai mes 12 mots_ and of the restore's step 2 (pairing.md
// § J’ai mes 12 mots): several words pasted fill the fields from there on, a
// word is completed as its field is left, _Suivant_ goes to the next field,
// and once checked each field says what is wrong, the first of them focused.
// Leaving with words typed asks first (MK-P1). No word is ever offered to
// copy.
import {
  completeWord,
  pasteOver,
  resolveWord,
  wordEntryErrors,
  wordLabel,
} from "@pocket/shared";
import { usePreventRemove } from "expo-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { secureWindow } from "@/safety/secure-device";
import { DiscardDialog } from "@/ui/system/ConfirmDialog";
import { TextField } from "@/ui/system/TextField";

type Focusable = { focus: () => void };

export type WordEntry = {
  typed: readonly string[];
  /** What each field in error says. */
  errors: readonly (string | null)[];
  /** A word is typed. */
  any: boolean;
  /** The field's ref. */
  field: (index: number) => (field: Focusable | null) => void;
  change: (index: number, text: string) => void;
  /** The field lost the focus. */
  leave: (index: number) => void;
  /** _Suivant_. */
  next: (index: number) => void;
  /** The 12 words, whole; null when a field is in error (it says why). */
  check: () => string[] | null;
};

const EMPTY = Array.from({ length: 12 }, () => "");

export function useWordEntry(): WordEntry {
  const [typed, setTyped] = useState<readonly string[]>(EMPTY);
  const [errors, setErrors] = useState<readonly (string | null)[]>(
    EMPTY.map(() => null),
  );
  const fields = useRef<(Focusable | null)[]>([]);
  // As of now: a paste moves the focus, and the field it leaves reads its
  // new word before the next render.
  const now = useRef(typed);
  const set = (words: readonly string[]) => {
    now.current = words;
    setTyped(words);
  };
  const put = (i: number, text: string) =>
    set(now.current.map((t, j) => (j === i ? text : t)));

  return {
    typed,
    errors,
    any: typed.some((t) => t.trim() !== ""),
    field: (i) => (field) => {
      fields.current[i] = field;
    },
    change: (i, text) => {
      const before = now.current;
      const words = pasteOver(before, i, text);
      if (!words) return put(i, text);
      set(words);
      setErrors((all) =>
        all.map((e, j) => (words[j] === before[j] ? e : null)),
      );
      const blank = words.findIndex((t, j) => j > i && t.trim() === "");
      fields.current[blank < 0 ? words.length - 1 : blank]?.focus();
    },
    leave: (i) => {
      const value = now.current[i] ?? "";
      const word = completeWord(value);
      if (word !== value) put(i, word);
      if (resolveWord(value) !== null) {
        setErrors((all) => all.map((e, j) => (j === i ? null : e)));
      }
    },
    next: (i) => fields.current[i + 1]?.focus(),
    check: () => {
      const found = wordEntryErrors(now.current);
      setErrors(found);
      const first = found.findIndex((e) => e !== null);
      if (first < 0) return now.current.map(completeWord);
      fields.current[first]?.focus();
      return null;
    },
  };
}

export function WordFields({
  entry,
  disabled = false,
}: {
  entry: WordEntry;
  disabled?: boolean;
}): ReactNode {
  // As the page that shows them: no screenshot, nothing in the recents.
  useEffect(() => secureWindow.hold().release, []);
  return entry.typed.map((value, i) => {
    const last = i === entry.typed.length - 1;
    return (
      <TextField
        // biome-ignore lint/suspicious/noArrayIndexKey: the 12 fields are fixed
        key={i}
        ref={entry.field(i)}
        label={wordLabel(i + 1)}
        value={value}
        onChangeText={(text) => entry.change(i, text)}
        onBlur={() => entry.leave(i)}
        errorText={entry.errors[i] ?? null}
        onNext={last ? undefined : () => entry.next(i)}
        disabled={disabled}
        inputProps={{
          autoCapitalize: "none",
          autoCorrect: false,
          // Never kept or offered by a password manager.
          autoComplete: "off",
          importantForAutofill: "noExcludeDescendants",
        }}
      />
    );
  });
}

/**
 * Back with words typed asks before dropping them (MK-P1), as every form:
 * the dialog to render, or null.
 */
export function useDiscardWords(typed: boolean): ReactNode {
  const [left, setLeft] = useState(false);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  usePreventRemove(typed && !left, ({ repeat }) => {
    setDiscard(() => () => {
      setLeft(true);
      repeat();
    });
  });
  if (!discard) return null;
  return (
    <DiscardDialog
      onDiscard={() => {
        setDiscard(null);
        discard();
      }}
      onKeep={() => setDiscard(null)}
    />
  );
}
