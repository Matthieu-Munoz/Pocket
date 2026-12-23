"use client";

import type { IsoDate, MonthStartRule } from "@pocket/shared";
import { useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useRun } from "@/ui/close/months-store";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { GlideBox } from "@/ui/system/glide-box";
import { RadioGroup } from "@/ui/system/radio-group";
import { Reveal } from "@/ui/system/reveal";
import { Select } from "@/ui/system/select";
import { useSnackbar } from "@/ui/system/snackbar";
import { useValueFade } from "@/ui/system/use-value-motion";
import {
  SETTINGS_COPY as C,
  latestStartDay,
  START_DAY_OPTIONS,
  startDayLabel,
  startDayPreview,
} from "./settings-copy";

type Choice = "1" | "5" | "other";

const choiceOf = (day: number): Choice =>
  day === 1 ? "1" : day === 5 ? "5" : "other";

/**
 * The start day form (settings.md § Start day), web: a dialog with _Le 1er du
 * mois_, _Le 5_ and _Un autre jour_, the live sentence pinned above _Annuler_
 * and _Enregistrer_ (patterns § Computed results). Saving another day asks
 * once, naming the transition month (_Changer le début du mois ?_); an
 * unchanged day just closes (patterns, Decisions 15).
 */
export function StartDayDialog({
  open,
  rules,
  today,
  onClose,
}: {
  open: boolean;
  rules: MonthStartRule[];
  today: IsoDate;
  onClose: () => void;
}) {
  const current = latestStartDay(rules);
  const [choice, setChoice] = useState<Choice>(choiceOf(current));
  const [other, setOther] = useState(
    choiceOf(current) === "other" ? current : 27,
  );
  const [confirming, setConfirming] = useState(false);
  // _Annuler_ in the confirmation: focus back on _Enregistrer_, its trigger
  // (10-accessibility § Keyboard: focus returns to the trigger; WF-1). Run
  // after the dialogs' own effects (children first), which open the form
  // again and close the confirmation.
  const formRef = useRef<HTMLFormElement>(null);
  const [cancelled, setCancelled] = useState(0);
  useEffect(() => {
    if (cancelled === 0) return;
    formRef.current
      ?.querySelector<HTMLButtonElement>('button[type="submit"]')
      ?.focus();
  }, [cancelled]);
  const day = choice === "other" ? other : Number(choice);
  const preview = startDayPreview(rules, today, day);
  const sentence = useValueFade<HTMLParagraphElement>(preview.sentence);

  // Opening again starts from the stored day.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setChoice(choiceOf(current));
      setOther(choiceOf(current) === "other" ? current : 27);
    }
  }

  return (
    <>
      <Dialog
        open={open && !confirming}
        // Closing it for the confirmation isn't closing the form.
        onClose={() => {
          if (!confirming) onClose();
        }}
        title={C.startDay}
        form
      >
        <form
          ref={formRef}
          className="flex flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            if (preview.changed) setConfirming(true);
            else onClose();
          }}
        >
          <RadioGroup<Choice>
            legend={C.startDay}
            className="-mx-4 [&>legend]:sr-only"
            value={choice}
            onChange={setChoice}
            options={[
              { value: "1", label: C.firstOfMonth },
              { value: "5", label: startDayLabel(5) },
              { value: "other", label: C.otherDay },
            ]}
          />
          <Reveal key={String(open)} show={choice === "other"}>
            <Select
              label={C.otherDay}
              className="mt-2 max-w-60"
              value={String(other)}
              options={START_DAY_OPTIONS}
              onChange={(event) => setOther(Number(event.target.value))}
            />
          </Reveal>
          {/* The result strip (pocket-components § Result strip): a sentence
              in pencil, above the dialog's buttons. */}
          <GlideBox is={preview.sentence} className="mt-6">
            <p
              ref={sentence}
              aria-live="polite"
              className="text-body-medium text-pencil"
            >
              {preview.sentence}
            </p>
          </GlideBox>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button variant="text" onClick={onClose}>
              {C.cancel}
            </Button>
            <Button type="submit" writes>
              {C.save}
            </Button>
          </div>
        </form>
      </Dialog>
      <StartDayConfirm
        open={open && confirming}
        day={day}
        sentence={preview.sentence}
        onCancel={() => {
          setConfirming(false);
          setCancelled((n) => n + 1);
        }}
        onDone={() => {
          setConfirming(false);
          onClose();
        }}
      />
    </>
  );
}

/**
 * _Changer le début du mois ?_ / _Décembre garde ses dates. Janvier ira du 5
 * au 31 janvier, puis chaque mois commencera le 1er._ / _Annuler_, _Changer_
 * (settings.md § Start day; 09-content § Confirmations).
 */
function StartDayConfirm({
  open,
  day,
  sentence,
  onCancel,
  onDone,
}: {
  open: boolean;
  day: number;
  sentence: string;
  onCancel: () => void;
  onDone: () => void;
}) {
  const run = useRun();
  const snackbar = useSnackbar();
  const [saving, setSaving] = useState(false);
  const change = async () => {
    setSaving(true);
    try {
      await run({ type: "settings.startDay", body: { startDay: day } });
      onDone();
    } catch (problem) {
      snackbar.show(apiErrorMessage(problem));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog
      open={open}
      alert
      onClose={() => {
        if (!saving) onCancel();
      }}
      title={C.confirmTitle}
      actions={
        <>
          <Button variant="text" autoFocus onClick={onCancel} disabled={saving}>
            {C.cancel}
          </Button>
          <Button variant="text" loading={saving} onClick={() => void change()}>
            {C.change}
          </Button>
        </>
      }
    >
      <p>{sentence}</p>
    </Dialog>
  );
}
