"use client";

import {
  ACCOUNT_MONTH_COPY,
  ACCOUNT_START_OPTIONS,
  type IsoDate,
} from "@pocket/shared";
import { useState } from "react";
import { useRun } from "@/ui/plan/local-data";
import { RadioGroup } from "@/ui/system/radio-group";
import { Reveal } from "@/ui/system/reveal";
import { Select } from "@/ui/system/select";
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
      <RadioGroup<Choice>
        legend={ACCOUNT_MONTH_COPY.label}
        className="-mx-4 [&>label+label]:after:absolute [&>label+label]:after:inset-x-4 [&>label+label]:after:top-0 [&>label+label]:after:h-px [&>label+label]:after:bg-rule [&>legend]:sr-only"
        value={choice}
        onChange={setChoice}
        options={[
          { value: "1", label: dayLabel(1) },
          { value: "5", label: dayLabel(5) },
          { value: "other", label: "Un autre jour" },
        ]}
      />
      <Reveal show={choice === "other"}>
        <Select
          label="Un autre jour"
          className="mt-2 max-w-60"
          value={String(other)}
          options={DAY_OPTIONS}
          onChange={(event) => setOther(Number(event.target.value))}
        />
      </Reveal>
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
