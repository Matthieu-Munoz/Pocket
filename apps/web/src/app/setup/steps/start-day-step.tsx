"use client";

import {
  ACCOUNT_MONTH_COPY,
  ACCOUNT_START_OPTIONS,
  type IsoDate,
} from "@pocket/shared";
import { useState } from "react";
import { useRun } from "@/ui/plan/local-data";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { RadioGroup } from "@/ui/system/radio-group";
import { Reveal } from "@/ui/system/reveal";
import { useValueFade } from "@/ui/system/use-value-motion";
import { startDayPreview } from "../setup-steps";
import { StepButtons, useSetupNav } from "./step-frame";

type Choice = "1" | "5" | "other";

/** _Le 1er du mois_ … _Le 31_: the account form's days, without _Comme le budget_. */
const DAY_OPTIONS = ACCOUNT_START_OPTIONS.filter((o) => /^\d+$/.test(o.value));
const dayLabel = (day: number) =>
  DAY_OPTIONS.find((o) => o.value === String(day))?.label ?? String(day);

/**
 * Step 1, _Début du mois_: _Le 1er du mois_, _Le 5_ (default, one tap) or
 * _Un autre jour_, with the live preview of the current budget month.
 */
export function StartDayStep({
  today,
  startDay,
}: {
  today: IsoDate;
  startDay: number;
}) {
  const { busy, advance, errorBox } = useSetupNav("start-day");
  const run = useRun();
  const [choice, setChoice] = useState<Choice>(
    startDay === 1 ? "1" : startDay === 5 ? "5" : "other",
  );
  const [other, setOther] = useState(
    startDay === 1 || startDay === 5 ? 27 : startDay,
  );
  const day = choice === "other" ? other : Number(choice);
  const preview = startDayPreview(today, day);
  const sentence = useValueFade<HTMLParagraphElement>(preview.sentence);

  return (
    <>
      {errorBox}
      <div className="relative">
        <RadioGroup<Choice>
          legend={ACCOUNT_MONTH_COPY.label}
          className={cx(
            // Its words keep clear of the list in their row.
            choice === "other" && "[&>label:last-of-type]:pe-21",
            "-mx-4 [&>label+label]:after:absolute [&>label+label]:after:inset-x-4 [&>label+label]:after:top-0 [&>label+label]:after:h-px [&>label+label]:after:bg-rule [&>legend]:sr-only",
          )}
          value={choice}
          onChange={setChoice}
          options={[
            { value: "1", label: dayLabel(1) },
            { value: "5", label: dayLabel(5) },
            { value: "other", label: "Un autre jour" },
          ]}
        />
        {/* In its row, small (locked): not the form's field. */}
        <div
          className={cx(
            "absolute end-0 bottom-0 flex min-h-list-one-line items-center transition-[opacity,visibility] duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
            choice !== "other" && "invisible opacity-0",
          )}
        >
          <select
            aria-label="Un autre jour"
            className="pocket-select h-11 cursor-pointer appearance-none rounded-medium border-(length:--spacing-field-border) border-outline-variant bg-object ps-3 pe-8 text-body-large text-on-surface focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"
            value={String(other)}
            onChange={(event) => setOther(Number(event.target.value))}
          >
            {DAY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.value}
              </option>
            ))}
          </select>
          <Icon
            name="expand_more"
            size={20}
            className="pocket-select-icon pointer-events-none absolute end-2 text-on-surface-variant"
          />
        </div>
      </div>
      <div aria-live="polite" className="mt-4 flex flex-col gap-1 px-1">
        <p ref={sentence} className="text-object-name/5.25 text-pencil">
          {preview.sentence}
        </p>
        <Reveal
          show={preview.february !== null}
          className="[--reveal-gap:--spacing(1)]"
        >
          <p className="text-object-name/5.25 text-pencil">
            {preview.february}
          </p>
        </Reveal>
      </div>
      <StepButtons
        busy={busy}
        onContinue={() =>
          void advance(async () => {
            await run({ type: "settings.startDay", body: { startDay: day } });
          })
        }
      />
    </>
  );
}
