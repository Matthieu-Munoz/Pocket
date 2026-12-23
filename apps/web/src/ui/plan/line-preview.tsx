"use client";

import {
  type AccountWithBalance,
  addMonths,
  formatMoney,
  type Id,
  type IsoDate,
  inputOfMonth,
  type Line,
  type MonthInput,
  type MonthKey,
  monthName,
  monthWords,
  parseMonthKey,
  planGoal,
  planHistory,
  previewPlan,
  spokenMoney,
  withDe,
} from "@pocket/shared";
import Link from "next/link";
import { useMemo } from "react";
import { Spoken } from "@/ui/objects/spoken";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { BarFill } from "@/ui/system/bar-fill";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Reveal } from "@/ui/system/reveal";
import { GROUP_COLOR_CLASSES } from "./group-style";
import { type LineForm, lineBody } from "./line-form";

export function draftLine(
  input: MonthInput,
  form: LineForm,
  id: Id,
  today: IsoDate,
): Line {
  const existing = input.lines.find((l) => l.id === id);
  return {
    ...lineBody(form),
    id,
    createdAt: existing?.createdAt ?? `${today}T12:00:00.000Z`,
    updatedAt: existing?.updatedAt ?? `${today}T12:00:00.000Z`,
    archivedAt: existing?.archivedAt ?? null,
    sortOrder: existing?.sortOrder ?? input.lines.length,
  };
}

export function previewLine(
  input: MonthInput,
  form: LineForm,
  id: Id,
  today: IsoDate,
  only: boolean,
  preserve: boolean,
) {
  if (
    form.amount === null ||
    (form.endMonth && form.endMonth < form.startMonth)
  )
    return null;
  const draft = draftLine(input, form, id, today);
  if (
    draft.kind !== "spending" &&
    (!draft.dueDay || draft.dueDay < 1 || draft.dueDay > 31)
  )
    return null;
  const first = draft.anchorMonth ?? draft.startMonth;
  const selected = previewPlan(input, draft, only, preserve);
  const savedAmount =
    preserve && draft.kind === "savings" && draft.frequency === "monthly"
      ? input.overrides.find((o) => o.lineId === id && o.month === input.month)
      : undefined;
  // Keep the board on its selected month. A later one-off, annual charge
  // or first payment needs a second margin for the month it actually hits.
  const future =
    first > input.month && !only
      ? previewPlan(inputOfMonth(input, first), draft, false, true)
      : null;
  return {
    draft,
    only,
    savedAmount: savedAmount?.amount,
    ...selected,
    displayMonth: future ? first : input.month,
    displayPocket: future?.pocket,
    groupTotal: future?.groupTotal ?? selected.groupTotal,
  };
}

type Props = {
  input: MonthInput;
  today: IsoDate;
  current: MonthKey;
  form: LineForm;
  accounts: AccountWithBalance[];
  preview: ReturnType<typeof previewLine>;
  isNew: boolean;
  apply: (value: number) => void;
  disabled: boolean;
  /** A month's operations: its column opens them. */
  operationsHref?: (month: MonthKey) => string;
};

const monthLabel = (m: MonthKey) => monthName(parseMonthKey(m)[1], "short");

function meaning({ form, preview, input, current }: Props) {
  const when = monthWords(input.month, current);
  switch (form.frequency) {
    case "once":
      return `en ${monthWords(form.onceMonth, current)}`;
    case "weekly":
      return preview
        ? `par semaine, soit ${formatMoney(preview.amount)} en ${when}`
        : "par semaine";
    case "yearly":
      return `par an, en ${monthName(form.yearMonth, "long")}`;
    case "every2":
      return "tous les 2 mois";
    case "every3":
      return "tous les 3 mois";
    case "every6":
      return "tous les 6 mois";
    case "monthly": {
      const carry = preview?.draft.rollover
        ? input.carried
            .filter(
              (c) =>
                c.lineId === preview.draft.id &&
                c.intoMonth === input.month &&
                c.reason === "rollover",
            )
            .reduce((total, c) => total + c.amount, 0)
        : 0;
      if (carry)
        return `par mois, et ${formatMoney(carry)} reportés ${withDe(monthWords(addMonths(input.month, -1), current))}`;
      return "par mois";
    }
  }
}

export function LinePreview(props: Props) {
  const {
    input,
    preview,
    form,
    today,
    current,
    isNew,
    apply,
    disabled,
    accounts,
    operationsHref,
  } = props;
  const history = useMemo(
    () =>
      !isNew && preview?.draft.kind === "spending"
        ? planHistory(
            input,
            preview.draft,
            today,
            form.amount ?? preview.draft.amount,
          )
        : null,
    [input, preview, today, isNew, form.amount],
  );
  const goal =
    preview?.draft.kind === "savings"
      ? planGoal(
          input,
          preview.draft,
          today,
          preview.savedAmount ?? form.amount ?? preview.draft.amount,
          preview.only || preview.savedAmount != null,
        )
      : null;
  const suggestion = history?.suggestion ?? goal?.suggestion;
  const loan = accounts.find(
    (a) => a.id === form.loanAccountId && a.kind === "loan",
  );
  const group = input.groups.find((g) => g.id === form.groupId);
  const columns =
    history && preview
      ? [
          ...history.months.map((m) => ({
            label: monthLabel(m.month),
            value: m.spent,
            key: m.month as string,
            href: operationsHref?.(m.month),
          })),
          {
            label: "prévu",
            value: preview.amount,
            key: "plan",
            href: undefined,
          },
        ]
      : [];
  const height = Math.max(1, ...columns.map((item) => item.value));
  // What the person asks for here: the bars move with it, not with a sync.
  const typed = JSON.stringify([form, preview?.only]);
  return (
    <>
      <ResultStrip
        kind="planned"
        className="pt-1 pb-0 [&_.num-pencil]:font-normal [&_.num-pencil]:not-italic [&_.num-pencil]:[font-variation-settings:normal] [&_p]:text-body-large [&_p]:text-on-surface-variant"
        sentence={meaning(props)}
      />
      <Reveal show={Boolean(loan)}>
        {loan ? (
          <p className="mt-1 text-on-surface-variant">
            Encore {formatMoney(Math.abs(loan.balance))} à rembourser
            {form.endMonth
              ? `, jusqu’en ${monthWords(form.endMonth, current)}`
              : ""}
          </p>
        ) : null}
      </Reveal>
      <Reveal show={columns.length > 1}>
        <div
          // Read as one picture, or, when its months open, month by month.
          {...(operationsHref
            ? { role: "group", "aria-label": "Dépensé" }
            : {
                role: "img",
                "aria-label": `Dépensé, ${columns.map((m) => `${m.label} ${spokenMoney(m.value)}`).join(", ")}`,
              })}
          className="mt-4 flex flex-wrap items-end gap-x-1 gap-y-3 text-center text-body-small text-on-surface-variant"
        >
          {columns.map(({ key, value, label, href }) => {
            const content = (
              <>
                <span
                  className={cx(
                    "block tabular",
                    key === "plan" && "num-pencil",
                  )}
                >
                  {formatMoney(value, { centsMode: "euro" })}
                </span>
                <BarFill
                  big
                  scope={typed}
                  className={cx(
                    "mt-1 mb-0.5 block rounded-t-extra-small",
                    key === "plan"
                      ? "border border-pencil-line border-b-0 border-dashed"
                      : GROUP_COLOR_CLASSES[group?.color ?? "ardoise"].fill,
                  )}
                  style={{
                    height: `${Math.max(1, (Math.max(value, 0) / height) * 54)}px`,
                  }}
                />
                {label}
              </>
            );
            // Equal columns (the lock's `1fr`), whatever their label.
            const column = {
              className: "min-w-min flex-1 basis-0 wrap-break-word",
              title: formatMoney(value),
            };
            const spoken = `${label} ${spokenMoney(value)}`;
            if (!operationsHref)
              return (
                <div key={key} {...column}>
                  {content}
                </div>
              );
            return href ? (
              <Link key={key} href={href} prefetch={false} {...column}>
                <Spoken name={spoken}>{content}</Spoken>
              </Link>
            ) : (
              <div key={key} {...column}>
                <Spoken name={spoken}>{content}</Spoken>
              </div>
            );
          })}
        </div>
      </Reveal>
      <Reveal show={Boolean(history || goal)}>
        <div className="mt-1 flex min-h-11 flex-wrap items-center justify-between gap-x-1 text-object-label-loose text-on-surface-variant">
          <p>{history?.sentence ?? goal?.sentence}</p>
          <Reveal
            as="span"
            fade
            show={suggestion != null}
            className="-me-2 flex"
          >
            {suggestion != null ? (
              <Button
                variant="text"
                disabled={disabled}
                onClick={() => apply(suggestion)}
              >
                {goal?.label ?? `Prévoir ${formatMoney(suggestion)}`}
              </Button>
            ) : null}
          </Reveal>
        </div>
      </Reveal>
    </>
  );
}
