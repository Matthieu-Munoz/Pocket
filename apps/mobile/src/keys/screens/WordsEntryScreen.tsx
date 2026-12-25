// _J’ai mes 12 mots_ (pairing.md § The 12-word fallback): the words typed,
// pasted or not, checked against the list (`WordFields`);
// the envelope opened with them, then the store with its key, then the
// first sync's progress (_Récupération de tes données…_) until the store has
// pulled to the end, then Home (ledger Y4, as pairing's PairScreen).

import { KEYS_COPY as C, wordsEntryNote } from "@pocket/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { type RelaySyncStatus, useRelaySync } from "@/data/local-store";
import { saveBackupNow } from "@/safety/BackupParts";
import { SAFETY_COPY as S } from "@/safety/copy";
import { Button } from "@/ui/system/Button";
import { useSnackbar } from "@/ui/system/snackbar";
import { keysErrorNote } from "../error-note";
import { firstSyncShows } from "../first-sync";
import { Appear, FirstSyncProgress, Note, Page, Para } from "../parts";
import { afterNoted, phraseAfter } from "../phrase-return";
import { keepTypedWords, unlockWithWords } from "../services";
import { useDiscardWords, useWordEntry, WordFields } from "../WordFields";

/** What the screen shows: the form, the first sync once the key opened, or Home. */
export function wordsStage(
  opened: boolean,
  status: RelaySyncStatus,
): "form" | "progress" | "home" {
  if (!opened) return "form";
  return firstSyncShows(status) ? "progress" : "home";
}

export function WordsEntryScreen() {
  // A backup asks for them (phrase-return.ts): this phone has its key already.
  const after = phraseAfter(useLocalSearchParams<{ after?: string }>().after);
  const snackbar = useSnackbar();
  const entry = useWordEntry();
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
  /** Kept for the backup that asked: back to it. */
  const [kept, setKept] = useState(false);
  const sync = useRelaySync();
  const stage = wordsStage(opened, sync);
  useEffect(() => {
    if (stage === "home") router.replace("/");
  }, [stage]);
  const discard = useDiscardWords(entry.any && !opened && !kept);
  useEffect(() => {
    if (!kept) return;
    afterNoted(after, true, {
      home: () => router.dismissTo("/"),
      back: (count) => router.dismiss(count),
      save: () => void saveBackupNow(snackbar),
    });
  }, [kept, after, snackbar]);

  const open = () => {
    if (busy) return;
    setNote(null);
    const words = entry.check();
    if (!words) return;
    setBusy(true);
    (after ? keepTypedWords(words) : unlockWithWords(words)).then(
      () => (after ? setKept(true) : setOpened(true)),
      (error: unknown) => {
        setBusy(false);
        // Wrong words, the envelope not up yet, offline (and anything else).
        setNote(wordsEntryNote(error) ?? keysErrorNote(error));
      },
    );
  };

  // The words typed go at once, with their fields: no copy fades out.
  if (opened) {
    return (
      <Page>
        <Appear>
          <FirstSyncProgress progress={sync.progress ?? null} />
        </Appear>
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
          label={after ? C.continue : C.openBudget}
          onPress={open}
          loading={busy}
          fullWidth
        />
      }
    >
      {after ? <Para>{S.wordsTyped}</Para> : null}
      <Para small>{C.entryHint}</Para>
      <WordFields entry={entry} />
      <Note text={note} />
      {discard}
    </Page>
  );
}
