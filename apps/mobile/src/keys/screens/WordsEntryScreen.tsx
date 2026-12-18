// _J’ai mes 12 mots_ (pairing.md § The 12-word fallback): the words typed,
// each checked against the list as it is typed (four letters are enough);
// the envelope opened with them, then the store with its key, then the
// first sync's progress (_Récupération de tes données…_) until the store has
// pulled to the end, then Home (ledger Y4, as pairing's PairScreen).
import {
  KEYS_COPY as C,
  resolveWord,
  wordEntryErrors,
  wordLabel,
  wordsEntryNote,
} from "@pocket/shared";
import { router, usePreventRemove } from "expo-router";
import { useEffect, useState } from "react";
import { type RelaySyncStatus, useRelaySync } from "@/data/local-store";
import { Button } from "@/ui/system/Button";
import { DiscardDialog } from "@/ui/system/ConfirmDialog";
import { TextField } from "@/ui/system/TextField";
import { firstSyncShows } from "../first-sync";
import { FirstSyncProgress, Page, Para } from "../parts";
import { unlockWithWords } from "../services";

/** What the screen shows: the form, the first sync once the key opened, or Home. */
export function wordsStage(
  opened: boolean,
  status: RelaySyncStatus,
): "form" | "progress" | "home" {
  if (!opened) return "form";
  return firstSyncShows(status) ? "progress" : "home";
}

const EMPTY = Array.from({ length: 12 }, () => "");

export function WordsEntryScreen() {
  const [typed, setTyped] = useState<string[]>(EMPTY);
  const [errors, setErrors] = useState<(string | null)[]>(
    EMPTY.map(() => null),
  );
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
  const sync = useRelaySync();
  const stage = wordsStage(opened, sync);
  useEffect(() => {
    if (stage === "home") router.replace("/");
  }, [stage]);
  // Back with words typed asks before dropping them (MK-P1), as every form.
  const [left, setLeft] = useState(false);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const typedAny = typed.some((t) => t.trim() !== "");
  usePreventRemove(typedAny && !opened && !left, ({ repeat }) => {
    setDiscard(() => () => {
      setLeft(true);
      repeat();
    });
  });

  const open = () => {
    if (busy) return;
    const found = wordEntryErrors(typed);
    setErrors(found);
    setNote(null);
    if (found.some((e) => e !== null)) return;
    setBusy(true);
    unlockWithWords(typed.map((t) => resolveWord(t) ?? t)).then(
      () => setOpened(true),
      (error: unknown) => {
        setBusy(false);
        // Wrong words, the envelope not up yet, offline (and anything else).
        setNote(wordsEntryNote(error) ?? C.online);
      },
    );
  };

  if (opened) {
    return (
      <Page>
        <FirstSyncProgress progress={sync.progress ?? null} />
      </Page>
    );
  }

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
      {discard ? (
        <DiscardDialog
          onDiscard={() => {
            const go = discard;
            setDiscard(null);
            go();
          }}
          onKeep={() => setDiscard(null)}
        />
      ) : null}
    </Page>
  );
}
