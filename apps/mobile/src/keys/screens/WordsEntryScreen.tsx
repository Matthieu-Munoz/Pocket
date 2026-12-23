// _J’ai mes 12 mots_ (pairing.md § The 12-word fallback): the words typed,
// pasted or not, checked against the list (`WordFields`);
// the envelope opened with them, then the store with its key, then the
// first sync's progress (_Récupération de tes données…_) until the store has
// pulled to the end, then Home (ledger Y4, as pairing's PairScreen).
import { KEYS_COPY as C, wordsEntryNote } from "@pocket/shared";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { type RelaySyncStatus, useRelaySync } from "@/data/local-store";
import { Button } from "@/ui/system/Button";
import { firstSyncShows } from "../first-sync";
import { Appear, FirstSyncProgress, Note, Page, Para } from "../parts";
import { unlockWithWords } from "../services";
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
  const entry = useWordEntry();
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
  const sync = useRelaySync();
  const stage = wordsStage(opened, sync);
  useEffect(() => {
    if (stage === "home") router.replace("/");
  }, [stage]);
  const discard = useDiscardWords(entry.any && !opened);

  const open = () => {
    if (busy) return;
    setNote(null);
    const words = entry.check();
    if (!words) return;
    setBusy(true);
    unlockWithWords(words).then(
      () => setOpened(true),
      (error: unknown) => {
        setBusy(false);
        // Wrong words, the envelope not up yet, offline (and anything else).
        setNote(wordsEntryNote(error) ?? C.online);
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
          label={C.openBudget}
          onPress={open}
          loading={busy}
          fullWidth
        />
      }
    >
      <Para small>{C.entryHint}</Para>
      <WordFields entry={entry} />
      <Note text={note} />
      {discard}
    </Page>
  );
}
