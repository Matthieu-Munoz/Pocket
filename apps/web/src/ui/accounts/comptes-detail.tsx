"use client";
import {
  accountUndoCheck,
  type ComptesPage,
  type ComptesSelection,
  type ComptesView,
  COMPTES_COPY as copy,
  formatMoney,
  HOME_COPY,
  type Id,
  potTrial,
  pressLook,
  spokenMoney,
  transferStart,
} from "@pocket/shared";
import Link from "next/link";
import { type ReactNode, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useLatestStore } from "@/lib/latest-store";
import { useStoreWriter } from "@/ui/plan/local-data";
import { MoneyInText, wideSeparators } from "@/ui/pocket/money-text";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { Button } from "@/ui/system/button";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { ICON_END } from "@/ui/system/header-end";
import { IconButton } from "@/ui/system/icon-button";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { pressClasses } from "@/ui/system/press";
import { usePressKey } from "@/ui/system/press-key";
import { Reveal } from "@/ui/system/reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { useValueFade } from "@/ui/system/use-value-motion";
import { AccountAmount } from "./account-balance";
import type { AccountSheetRequest } from "./account-sheet";
import { potHref } from "./accounts-view";
import styles from "./comptes-detail.module.css";
import { accountActivity } from "./comptes-links";
import { saveTrial } from "./comptes-write";

type Account = Extract<ComptesView["detail"], { kind: "account" }>;
type Pot = Extract<ComptesView["detail"], { kind: "pot" }>["pot"];
type Props = {
  page: ComptesPage;
  correction?: { id: Id; editing: boolean; confirmed: string | null };
  headingId: string;
  onBack: () => void;
  onEdit: (choice: ComptesSelection) => void;
  onArchive: (choice: ComptesSelection) => void;
  onSheet: (sheet: AccountSheetRequest) => void;
  onCreateLine: (id: Id) => void;
  /** `trial`: the monthly amount being tried. */
  drawPot: (pot: Pot, trial?: string) => ReactNode;
};

type Dated =
  | NonNullable<Account["upcoming"]>["rows"][number]
  | Account["history"]["rows"][number];

export function DatedRows({
  rows,
  subject,
}: {
  rows: readonly Dated[];
  subject?: ComptesSelection;
}) {
  return (
    <ul className={styles.dated}>
      {rows.map((row, at) => {
        const same = row.day !== null && row.dayLabel === null;
        // A grouped row still needs its day in speech. Read the amount with
        // its sign in French, while keeping only one copy exposed to AT.
        const content = (
          <>
            <span className="sr-only">{row.spoken}</span>
            <span aria-hidden className={styles.date}>
              {row.dayLabel}
            </span>
            <span aria-hidden className={styles.name}>
              {row.label}
            </span>
            <span
              aria-hidden
              className={cx(
                styles.amount,
                subject ? "num-ink" : cx("num-pencil", styles.planned),
              )}
            >
              {row.amountLabel}
            </span>
          </>
        );
        const classes = cx(styles.row, same && styles.same);
        return (
          <li
            key={row.id}
            className={same || at === 0 ? undefined : styles.rule}
          >
            {subject && "beforePocket" in row ? (
              <Link
                href={accountActivity(subject, row.id)}
                className={cx(classes, "state-layer")}
              >
                {content}
              </Link>
            ) : (
              <div className={classes}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function History({
  history,
  subject,
}: {
  history: Account["history"];
  subject: ComptesSelection;
}) {
  return (
    <>
      <h3 className={styles.section}>{copy.history}</h3>
      {history.rows.length ? (
        <DatedRows rows={history.rows} subject={subject} />
      ) : (
        <p className={styles.note}>{copy.emptyHistory}</p>
      )}
      {history.more ? (
        <Button
          flush="start"
          variant="text"
          href={accountActivity(subject)}
          className="mt-1"
        >
          {copy.seeAll}
        </Button>
      ) : null}
    </>
  );
}

function DetailHeader({
  title,
  headingId,
  onBack,
  items,
}: { title: string; items: MenuItem[] } & Pick<Props, "headingId" | "onBack">) {
  return (
    <header className={styles.header}>
      <span className={styles.back}>
        <IconButton icon="arrow_back" label={copy.back} onClick={onBack} />
      </span>
      <h2 id={headingId} tabIndex={-1}>
        {title}
      </h2>
      <Menu label={copy.actions} items={items} className={ICON_END} />
    </header>
  );
}

function AccountBody({
  month,
  correction,
  detail,
  onSheet,
  transfer,
}: {
  month: ComptesPage["bundle"]["current"];
  correction: Props["correction"];
  detail: Account;
  transfer: (() => void) | null;
} & Pick<Props, "onSheet">) {
  const { account, checked, savings, upcoming } = detail;
  return (
    <>
      <p>
        <span className="sr-only">{spokenMoney(account.balance)}</span>
        <span aria-hidden>
          <AccountAmount
            key={account.id}
            month={month}
            text={account.today}
            confirmed={
              correction?.id === account.id ? correction.confirmed : null
            }
            editing={correction?.id === account.id && correction.editing}
          />
        </span>
      </p>
      <Reveal show={Boolean(checked)}>
        <p className={styles.note}>{checked}</p>
      </Reveal>
      <div className={styles.actions}>
        <Button
          variant="tonal"
          onClick={() => onSheet({ kind: "correct", id: account.id })}
        >
          {copy.correct}
        </Button>
        {transfer ? (
          <Button variant="text" onClick={transfer}>
            {copy.transfer}
          </Button>
        ) : null}
      </div>
      {savings?.pots.length ? (
        <>
          <h3 className={styles.section}>{copy.inAccount}</h3>
          <ul>
            {savings.pots.map((p, at) => (
              <li key={p.id} className={at === 0 ? undefined : styles.rule}>
                <Link
                  href={potHref(p.id)}
                  className={cx(styles.link, "state-layer")}
                >
                  <span>{p.name}</span>
                  <b className="num-ink">
                    <CrossFade text={p.exactBalance} />
                  </b>
                </Link>
              </li>
            ))}
            {savings.loose !== 0 ? (
              <li className={styles.rule}>
                {savings.allocate ? (
                  <button
                    type="button"
                    className={cx(styles.link, "state-layer")}
                    onClick={() =>
                      onSheet({ kind: "allocate", id: savings.id })
                    }
                  >
                    <span>{copy.loose}</span>
                    <b className="num-ink">
                      <CrossFade
                        text={formatMoney(savings.loose, {
                          centsMode: "always",
                        })}
                      />
                    </b>
                  </button>
                ) : (
                  <p className={styles.note}>{savings.looseText}</p>
                )}
              </li>
            ) : null}
          </ul>
        </>
      ) : null}
      {upcoming ? (
        <>
          <h3 className={styles.section}>
            <span>{upcoming.heading}</span>
            <b className="num-pencil">
              <CrossFade text={upcoming.endLabel} />
            </b>
          </h3>
          <DatedRows rows={upcoming.rows} />
        </>
      ) : null}
    </>
  );
}

function Step({
  step,
  plus,
  disabled,
  onChange,
}: {
  step: { amount: number; spoken: string } | null;
  plus?: boolean;
  disabled: boolean;
  onChange: (amount: number) => void;
}) {
  const { pressed, ...events } = usePressKey();
  const off = disabled || !step;
  return (
    <button
      type="button"
      className={cx(
        styles.key,
        "state-layer",
        pressClasses(
          pressLook({
            variant: "key",
            pressed,
            disabled: off,
            reducedMotion: false,
          }),
        ),
      )}
      disabled={off}
      aria-label={step?.spoken ?? (plus ? copy.increase : copy.decrease)}
      onClick={() => step && onChange(step.amount)}
      {...events}
    >
      {plus ? "+" : "−"}
    </button>
  );
}

/** Under a pot's figure: each line that comes or goes opens or closes. */
export function PotNotes({
  pot,
}: {
  pot: Pick<Pot, "goal" | "owed" | "bill">;
}) {
  return (["goal", "owed", "bill"] as const).map((key) => (
    <Reveal key={key} show={Boolean(pot[key])}>
      <p className={styles.note}>
        <MoneyInText text={pot[key] ?? ""} />
      </p>
    </Reveal>
  ));
}

function PotBody({
  pot: saved,
  page,
  drawPot,
  onCreateLine,
}: Pick<Props, "page" | "drawPot" | "onCreateLine"> & { pot: Pot }) {
  const [draft, setDraft] = useState<number>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);
  const writer = useStoreWriter();
  const latest = useLatestStore();
  const stepBox = useRef<HTMLDivElement>(null);
  const focusStep = () =>
    stepBox.current
      ?.querySelector<HTMLButtonElement>("button:enabled")
      ?.focus({ preventScroll: true });
  const bar = useSnackbar();
  const pot =
    (draft !== undefined
      ? potTrial(page.input, page.bundle.today, saved.id, draft)
      : null) ?? saved;
  const { editor, result, pay, create } = pot;
  const change = editor?.change;
  const monthly = useValueFade<HTMLSpanElement>(editor?.amountText);
  const edit = (amount?: number) => {
    if (!locked.current) {
      setDraft(amount);
      setError(undefined);
    }
  };
  const keep = async () => {
    if (locked.current || !change || !editor) return;
    locked.current = true;
    setSaving(true);
    setError(undefined);
    try {
      const patch = await saveTrial(
        () => latest().state ?? writer.state(),
        page.bundle.today,
        pot.id,
        editor.lineId,
        editor.amount,
        writer.run,
      );
      setDraft(undefined);
      requestAnimationFrame(focusStep);
      bar.show(patch.message, {
        label: copy.undo,
        onAction: async () => {
          try {
            await patch.undo();
          } catch (e) {
            bar.show(apiErrorMessage(e));
          }
        },
      });
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      locked.current = false;
      setSaving(false);
    }
  };
  return (
    <>
      <div className={styles.pot}>
        <div aria-hidden>{drawPot(pot, draft?.toString())}</div>
        <div>
          <b className="num-ink">
            <CrossFade text={pot.balance} align="start" draw={wideSeparators} />
          </b>
          <PotNotes pot={pot} />
        </div>
      </div>
      {editor ? (
        <div ref={stepBox} className={styles.step}>
          <span>{editor.label}</span>
          <div>
            <Step step={editor.decrease} disabled={saving} onChange={edit} />
            <b className="num-pencil">
              <span className="sr-only">{editor.spoken}</span>
              <span ref={monthly} aria-hidden>
                {editor.amountText}
              </span>
            </b>
            <Step
              step={editor.increase}
              plus
              disabled={saving}
              onChange={edit}
            />
          </div>
        </div>
      ) : null}
      {result ? (
        <div className={styles.estimate}>
          <ResultStrip
            kind="real"
            sentence={result.text}
            strong={result.amount ?? undefined}
            spoken={result.spoken}
          />
          <Reveal as="span" fade show={Boolean(editor?.aim)}>
            {editor?.aim ? (
              <Button
                variant="text"
                flush="end"
                onClick={() => {
                  edit(editor.aim?.amount);
                  focusStep();
                }}
              >
                <span className="sr-only">{editor.aim.spoken}</span>
                <span aria-hidden>
                  <MoneyInText text={editor.aim.label} />
                </span>
              </Button>
            ) : null}
          </Reveal>
        </div>
      ) : null}
      <Reveal show={Boolean(change)}>
        {change ? (
          <>
            <p className={styles.note}>
              <MoneyInText text={change.effect} />
            </p>
            <Reveal show={Boolean(error)} swap={error}>
              <p role="alert" className="text-error">
                {error}
              </p>
            </Reveal>
            <div className={styles.actions}>
              <Button loading={saving} onClick={() => void keep()}>
                <MoneyInText text={error ? copy.retry : change.keep} />
              </Button>
              <Button
                variant="text"
                disabled={saving}
                onClick={() => {
                  edit();
                  focusStep();
                }}
              >
                {change.cancel}
              </Button>
            </div>
          </>
        ) : null}
      </Reveal>
      {create ? (
        <Button variant="text" onClick={() => onCreateLine(pot.id)}>
          {create.label}
        </Button>
      ) : null}
      {pot.lines.map((line) => (
        <Link
          className={cx(styles.link, styles.rule, "state-layer")}
          href={`/plan?line=${line.lineId}`}
          key={line.lineId}
        >
          <span className="sr-only">{line.spoken}</span>
          <span aria-hidden>{line.name}</span>
          <b aria-hidden className="num-pencil">
            {line.amount}
          </b>
        </Link>
      ))}
      <Reveal show={Boolean(pay)}>
        {pay ? (
          <div className={styles.actions}>
            <Button
              variant="tonal"
              disabled={pay.disabled}
              href={pay.disabled ? undefined : `/add?pot=${pay.potId}`}
            >
              {pay.label}
            </Button>
            {pay.hint ? <span className={styles.note}>{pay.hint}</span> : null}
          </div>
        ) : null}
      </Reveal>
    </>
  );
}

export function ComptesDetail(props: Props) {
  const { page, headingId, onSheet, onBack, onEdit, onArchive } = props;
  const detail = page.view.detail;
  const { run, state } = useStoreWriter();
  const latest = useLatestStore();
  const bar = useSnackbar();
  const locked = useRef(false);
  if (!detail || detail.kind === "gone") return null;
  const item = detail.kind === "pot" ? detail.pot : detail.account;
  const subject = { kind: detail.kind, id: item.id };
  const draft = transferStart(page.bundle, subject);
  const transfer = draft ? () => onSheet({ kind: "transfer", draft }) : null;
  const items: MenuItem[] = [];
  if (detail.kind === "pot" && transfer)
    items.push({
      icon: "swap_horiz",
      label: copy.transfer,
      onSelect: transfer,
    });
  if (detail.kind === "pot") {
    if (detail.pot.editor)
      items.push({
        label: HOME_COPY.editLine,
        icon: "edit_note",
        href: `/plan?line=${detail.pot.editor.lineId}`,
      });
    items.push({
      label: copy.monthsAhead,
      icon: "calendar_view_month",
      href: `/ahead#pot-${item.id}`,
    });
  }
  const choice = detail.kind === "account" && detail.visibility;
  if (choice)
    items.push({
      icon: choice.checked ? "visibility" : "visibility_off",
      label: choice.label,
      checked: choice.checked,
      onSelect: async () => {
        if (locked.current) return;
        locked.current = true;
        try {
          await run(choice.command);
          const check = accountUndoCheck(
            latest().state ?? state(),
            choice.undo,
          );
          bar.show(choice.message, {
            label: copy.undo,
            onAction: async () => {
              try {
                await run({ ...choice.undo, ...check.guard });
              } catch (e) {
                bar.show(apiErrorMessage(e));
              }
            },
          });
        } catch (e) {
          bar.show(apiErrorMessage(e));
        } finally {
          locked.current = false;
        }
      },
    });
  items.push(
    { label: copy.edit, icon: "edit", onSelect: () => onEdit(subject) },
    {
      label: copy.archive,
      icon: "archive",
      onSelect: () => onArchive(subject),
    },
  );
  return (
    <section aria-labelledby={headingId} className={styles.detail}>
      <DetailHeader
        title={item.name}
        headingId={headingId}
        onBack={onBack}
        items={items}
      />
      {detail.kind === "account" ? (
        <AccountBody
          month={page.bundle.current}
          correction={props.correction}
          detail={detail}
          onSheet={onSheet}
          transfer={transfer}
        />
      ) : (
        <PotBody
          key={JSON.stringify([detail.pot.id, detail.pot.editor?.lineId])}
          {...props}
          pot={detail.pot}
        />
      )}
      <History history={detail.history} subject={subject} />
    </section>
  );
}
