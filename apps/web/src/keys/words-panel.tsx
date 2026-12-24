"use client";
// _J’ai mes 12 mots_ on a browser without its key (pairing.md § J’ai mes 12
// mots): its twelve fields (words-fields.tsx) and what opens the budget with
// them. Loaded when it is opened (unlock.tsx).
import {
  base64urlToBytes,
  KEYS_COPY as C,
  dataKeyFromWords,
  NoEnvelopeError,
  OlderKeyError,
  wordsEntryNote,
} from "@pocket/shared";
import { useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/ui/system/button";
import { Icon } from "@/ui/system/icon";
import { Reveal } from "@/ui/system/reveal";
import { provider, useKeysDevice } from "./gate";
import { keysErrorMessage } from "./key-errors";
import { noteRemember } from "./remember";
import { SignOutButton } from "./sign-out";
import type { OnKey } from "./unlock";
import { useWordsFields } from "./words-fields";

/** _Retour_ (09-content § Back a step). */
const BACK = "Retour";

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
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { check, refuse, fields } = useWordsFields(typed, onTyped);

  const submit = async () => {
    setNote(null);
    const words = check();
    if (!words) return;
    setBusy(true);
    try {
      const { envelope } = await api.keysEnvelopeGet();
      // The home hasn't put its envelope up yet (sync just turned back on).
      if (!envelope) throw new NoEnvelopeError();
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
      if (!refuse(error)) {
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
          {fields("words-hint")}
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
