// _J’ai mes 12 mots_ (pairing.md § The 12-word fallback): the words typed,
// each checked against the list as it is typed (four letters are enough);
// the envelope opened with them, then the store with its key.
import {
  KEYS_COPY as C,
  PhraseError,
  resolveWord,
  WrongWordsError,
  wordEntryErrors,
  wordLabel,
} from "@pocket/shared";
import { router } from "expo-router";
import { useState } from "react";
import { Button } from "@/ui/system/Button";
import { TextField } from "@/ui/system/TextField";
import { Page, Para } from "../parts";
import { unlockWithWords } from "../services";

const EMPTY = Array.from({ length: 12 }, () => "");

export function WordsEntryScreen() {
  const [typed, setTyped] = useState<string[]>(EMPTY);
  const [errors, setErrors] = useState<(string | null)[]>(
    EMPTY.map(() => null),
  );
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const open = () => {
    if (busy) return;
    const found = wordEntryErrors(typed);
    setErrors(found);
    setNote(null);
    if (found.some((e) => e !== null)) return;
    setBusy(true);
    unlockWithWords(typed.map((t) => resolveWord(t) ?? t)).then(
      () => router.replace("/"),
      (error: unknown) => {
        setBusy(false);
        if (error instanceof WrongWordsError) setNote(C.wrongWords);
        else if (error instanceof PhraseError) setNote(C.wrongWords);
        else setNote(C.online);
      },
    );
  };

  return (
    <Page
      title={C.entryTitle}
      onBack={() => router.back()}
      footer={
        <Button
          variant="primary"
          label={C.openBudget}
          onPress={open}
          loading={busy}
          fullWidth
        />
      }
    >
      <Para small>{C.entryHint}</Para>
      {typed.map((value, i) => (
        <TextField
          // biome-ignore lint/suspicious/noArrayIndexKey: the 12 fields are fixed
          key={i}
          label={wordLabel(i + 1)}
          value={value}
          onChangeText={(text) =>
            setTyped((t) => t.map((v, j) => (j === i ? text : v)))
          }
          errorText={errors[i]}
          returnKeyType={i === 11 ? "done" : "next"}
          inputProps={{ autoCapitalize: "none", autoCorrect: false }}
        />
      ))}
      {note ? <Para live>{note}</Para> : null}
    </Page>
  );
}
