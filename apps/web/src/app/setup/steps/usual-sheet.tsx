"use client";

import {
  type Cents,
  type Id,
  type IsoDate,
  type Line,
  type MonthKey,
  newId,
  newUsualIds,
  type PotWithBalance,
  SETUP_FLOW_COPY,
  savingsPlace,
  type UsualLine,
  usualDay,
  usualDayStep,
  usualLineCommands,
} from "@pocket/shared";
import { useId, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { rawCents, rawFromCents } from "@/ui/add/amount";
import { AmountEntry } from "@/ui/objects/amount-entry";
import { useSheetDraft } from "@/ui/objects/sheet";
import { SheetError } from "@/ui/objects/sheet-error";
import { SheetKeypad, useSheetAmount } from "@/ui/objects/sheet-keypad";
import { SheetActions } from "@/ui/objects/sheet-rows";
import { useStoreWriter } from "@/ui/plan/local-data";
import { Button } from "@/ui/system/button";
import { IconButton } from "@/ui/system/icon-button";
import { Reveal } from "@/ui/system/reveal";
import { runAll } from "../setup-writes";
import { RemoveButton } from "./removal";

const COPY = SETUP_FLOW_COPY;
const STEP = "size-11! rounded-medium! bg-surface-container text-on-surface!";

/**
 * A usual line's short sheet (onboarding design § Setup): its amount, its day
 * with − and +, where _Épargne_'s money goes, one button. `line`: the stored
 * one it reopens, with _Supprimer_. What it makes takes ids chosen as it
 * opens, so pressing again after a failure finishes the job.
 */
export function UsualForm({
  usual,
  line,
  pots,
  accountId,
  groupIds,
  month,
  today,
  onSaving,
  onSaved,
  onRemove,
}: {
  usual: UsualLine;
  line: Line | null;
  pots: readonly PotWithBalance[];
  accountId: Id | null;
  /** The starter groups' ids, the step's: any of its sheets may make them. */
  groupIds: readonly Id[];
  month: MonthKey;
  today: IsoDate;
  /** The line about to be made, or null when it wasn't. */
  onSaving: (id: Id | null) => void;
  onSaved: (id: Id) => void;
  onRemove: (line: Line) => void;
}) {
  const uid = useId();
  const store = useStoreWriter();
  const [ids] = useState(() => ({ ...newUsualIds(newId), groups: groupIds }));
  const first = line ? rawFromCents(line.amount) : "";
  const firstDay = line ? line.dueDay : usual.day;
  const { raw, entry, onKey } = useSheetAmount(first);
  const [day, setDay] = useState(firstDay);
  const [place] = useState(() => {
    if (usual.kind !== "savings") return null;
    if (line) {
      const pot = pots.find((p) => p.id === line.potId);
      return pot ? COPY.savingsPot(pot.name) : null;
    }
    const to = savingsPlace(store.state());
    return to.kind === "pot"
      ? COPY.savingsPot(to.name)
      : to.kind === "newPot"
        ? COPY.savingsNewPot
        : COPY.savingsNewAccount;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Read live: two presses in one task both see `saving` false.
  const busy = useRef(false);
  useSheetDraft(raw !== first || day !== firstDay || entry.refused !== null);
  const amount = rawCents(raw) as Cents | null;
  const ready = amount !== null && amount > 0;

  const save = async () => {
    if (busy.current || !ready) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    if (!line) onSaving(ids.line);
    try {
      await runAll(
        store.run,
        usualLineCommands(
          store.state(),
          { usual, amount, day, line, accountId },
          ids,
          { month, today },
        ),
      );
      // Saved, it stays busy: a press while the sheet leaves does nothing.
      onSaved(line?.id ?? ids.line);
    } catch (cause) {
      busy.current = false;
      onSaving(null);
      setError(apiErrorMessage(cause));
    }
    setSaving(false);
  };
  const step = (by: 1 | -1) =>
    setDay((now) => (now === null || saving ? now : usualDayStep(now, by)));

  return (
    <form
      noValidate
      className="text-on-surface"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <AmountEntry
        ink
        {...entry}
        readOnly={saving}
        error={error ? `${uid}-error` : undefined}
        note={place ?? undefined}
      />
      <div className="mt-1.5 flex min-h-11 items-center justify-center gap-3 text-object-label-loose">
        {day === null ? (
          COPY.flowing
        ) : (
          <>
            <IconButton
              icon="remove"
              label={COPY.dayEarlier}
              className={STEP}
              onClick={() => step(-1)}
            />
            <span aria-live="polite">{usualDay(usual, day)}</span>
            <IconButton
              icon="add"
              label={COPY.dayLater}
              className={STEP}
              onClick={() => step(1)}
            />
          </>
        )}
      </div>
      <Reveal show={error !== null}>
        <div id={`${uid}-error`} className="mt-2">
          <SheetError message={error ?? ""} />
        </div>
      </Reveal>
      <SheetActions>
        {line ? <RemoveButton onClick={() => onRemove(line)} /> : null}
        <Button
          type="submit"
          size="medium"
          className="font-[550]! text-[0.9375rem]! narrow:h-12! narrow:min-h-12!"
          disabled={!ready}
          loading={saving}
        >
          {line ? COPY.save : COPY.addToPlan}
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
