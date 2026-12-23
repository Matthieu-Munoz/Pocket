"use client";

import type { Cents, transferAmountSheet } from "@pocket/shared";
import { useId, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { rawCents, rawFromCents } from "@/ui/add/amount";
import { Button } from "@/ui/system/button";
import { Reveal } from "@/ui/system/reveal";
import { AmountEntry } from "./amount-entry";
import { useSheetDraft } from "./sheet";
import { SheetError } from "./sheet-error";
import { SheetKeypad, useSheetAmount } from "./sheet-keypad";
import { SheetActions } from "./sheet-rows";
import { Spoken } from "./spoken";

/**
 * The inside of _Autre montant_ on a transfer to make (`transferAmountSheet`):
 * what it is about, its amount filled in, how far the one typed is from it,
 * and _Enregistrer_. `onSave` resolves once saved: the sheet is its owner's
 * to close. A refusal is said here, with what is typed kept.
 */
export function AmountForm({
  view,
  amount: start,
  onSave,
}: {
  view: ReturnType<typeof transferAmountSheet>;
  amount: Cents;
  onSave: (amount: Cents) => Promise<void>;
}) {
  const uid = useId();
  const first = rawFromCents(start);
  const { raw, entry, onKey } = useSheetAmount(first);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Read live: two presses in one task both see `saving` false.
  const busy = useRef(false);
  useSheetDraft(raw !== first || entry.refused !== null);
  const amount = rawCents(raw) as Cents | null;
  const ready = amount !== null && amount > 0;
  const hint = view.hint(amount);

  const save = async () => {
    if (busy.current || !ready) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave(amount);
    } catch (cause) {
      // Saved, it stays busy: a press while the sheet leaves does nothing.
      busy.current = false;
      setError(apiErrorMessage(cause));
    }
    setSaving(false);
  };

  return (
    <form
      noValidate
      className="text-on-surface"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <p className="text-center text-body-medium text-pencil">
        <Spoken name={view.note.spoken}>{view.note.text}</Spoken>
      </p>
      <AmountEntry
        ink
        {...entry}
        readOnly={saving}
        error={error ? `${uid}-error` : undefined}
      />
      <p
        aria-live="polite"
        className="min-h-5 text-center text-body-medium text-pencil"
      >
        {hint}
      </p>
      <Reveal show={error !== null}>
        <div id={`${uid}-error`} className="mt-2">
          <SheetError message={error ?? ""} />
        </div>
      </Reveal>
      <SheetActions>
        <Button type="submit" size="object" disabled={!ready} loading={saving}>
          {view.button}
        </Button>
      </SheetActions>
      <SheetKeypad
        onKey={(key) => {
          if (!saving) onKey(key);
        }}
      />
    </form>
  );
}
