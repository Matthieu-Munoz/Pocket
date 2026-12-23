"use client";
import {
  type ComptesPage,
  type ComptesSelection,
  type ComptesView,
  COMPTES_COPY as copy,
  formatMoney,
  type Id,
  potTrial,
  pressLook,
  spokenMoney,
  transferStarts,
} from "@pocket/shared";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { lineEditHref } from "@/ui/activity/action-links";
import { useRun } from "@/ui/plan/local-data";
import { MoneyInText, wideSeparators } from "@/ui/pocket/money-text";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { Button } from "@/ui/system/button";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { ICON_END } from "@/ui/system/header-end";
import { IconButton } from "@/ui/system/icon-button";
import { Menu, type MenuSection } from "@/ui/system/menu";
import { pressClasses } from "@/ui/system/press";
import { usePressKey } from "@/ui/system/press-key";
import { Reveal } from "@/ui/system/reveal";
import { useValueFade } from "@/ui/system/use-value-motion";
import { AccountAmount } from "./account-balance";
import type { AccountSheetRequest, SheetClose } from "./account-sheet";
import { potHref } from "./accounts-view";
import styles from "./comptes-detail.module.css";
import { accountActivity } from "./comptes-links";
import { useLatestState, useSaid } from "./comptes-write";
import { HoldRepeat } from "./hold-repeat";
import { PastRow, type PastRows, usePastRows } from "./past-row";
import { saveTrial } from "./save-trial";

type Account = Extract<ComptesView["detail"], { kind: "account" }>;
type Pot = Extract<ComptesView["detail"], { kind: "pot" }>["pot"];
type Props = {
  page: ComptesPage;
  correction?: { id: Id; editing: boolean; confirmed: string | null };
  headingId: string;
  onBack: () => void;
  /** Its ⋮: the same items as a right click on it. */
  menu: readonly MenuSection[];
  onCreatePot: (accountId: Id) => void;
  onSheet: (sheet: AccountSheetRequest, finish?: SheetClose) => void;
  onCreateLine: (id: Id) => void;
  /** `trial`: the monthly amount being tried. */
  drawPot: (pot: Pot, trial?: string) => ReactNode;
};

type Dated =
  | NonNullable<Account["upcoming"]>["rows"][number]
  | Account["history"]["rows"][number];

export function DatedRows({
  rows,
  past,
  onPending,
}: {
  rows: readonly Dated[];
  /** Past operations and what is done with one; absent, planned rows. */
  past?: PastRows;
  /** A transfer to make, pressed among the planned rows. */
  onPending?: (id: Id) => void;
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
                past ? "num-ink" : cx("num-pencil", styles.planned),
              )}
            >
              {row.amountLabel}
            </span>
          </>
        );
        const classes = cx(styles.row, same && styles.same);
        const opens = "opens" in row ? row.opens : null;
        return (
          <li
            key={row.id}
            className={same || at === 0 ? undefined : styles.rule}
          >
            {past ? (
              <PastRow
                id={row.id as Id}
                rows={past}
                className={cx(classes, styles.past)}
              >
                {content}
              </PastRow>
            ) : opens?.kind === "line" ? (
              <Link
                href={lineEditHref(opens.id, opens.month)}
                className={cx(classes, "state-layer")}
              >
                {content}
              </Link>
            ) : opens && onPending ? (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => onPending(opens.id)}
                className={cx(classes, "state-layer w-full text-start")}
              >
                {content}
              </button>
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
  const { rows, menu } = usePastRows(subject);
  return (
    <>
      <h3 className={styles.section}>{copy.history}</h3>
      {history.rows.length ? (
        <DatedRows rows={history.rows} past={rows} />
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
      {menu}
    </>
  );
}

function DetailHeader({
  title,
  headingId,
  onBack,
  menu,
}: { title: string } & Pick<Props, "headingId" | "onBack" | "menu">) {
  return (
    <header className={styles.header}>
      <span className={styles.back}>
        <IconButton icon="arrow_back" label={copy.back} onClick={onBack} />
      </span>
      <h2 id={headingId} tabIndex={-1}>
        {title}
      </h2>
      <Menu label={copy.actions} sections={menu} className={ICON_END} />
    </header>
  );
}

function AccountBody({
  month,
  correction,
  detail,
  onSheet,
  onCreatePot,
  transfer,
}: {
  month: ComptesPage["bundle"]["current"];
  correction: Props["correction"];
  detail: Account;
  transfer: (() => void) | null;
} & Pick<Props, "onSheet" | "onCreatePot">) {
  const { account, checked, savings, upcoming } = detail;
  const correct = () => onSheet({ kind: "correct", id: account.id });
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-description={copy.correct}
        className="state-layer block max-w-full rounded-small text-start"
        onClick={correct}
      >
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
      </button>
      <Reveal show={Boolean(checked)}>
        <p className={styles.note}>{checked}</p>
      </Reveal>
      <div className={styles.actions}>
        <Button variant="tonal" onClick={correct}>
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
      <Reveal show={savings?.pots.length === 0}>
        <Button
          flush="start"
          variant="text"
          className="mt-1"
          aria-haspopup="dialog"
          onClick={() => onCreatePot(account.id)}
        >
          {copy.createPot}
        </Button>
      </Reveal>
      {upcoming ? (
        <>
          <h3 className={styles.section}>
            <span>{upcoming.heading}</span>
            <b className="num-pencil">
              <CrossFade text={upcoming.endLabel} />
            </b>
          </h3>
          <DatedRows
            rows={upcoming.rows}
            onPending={(id) => onSheet({ kind: "pending", id })}
          />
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
  onRepeat,
}: {
  step: { amount: number; spoken: string } | null;
  plus?: boolean;
  disabled: boolean;
  onChange: (amount: number) => void;
  /** Held down: it goes on by itself until let go. */
  onRepeat: (repeating: boolean) => void;
}) {
  const { pressed, ...events } = usePressKey();
  const off = disabled || !step;
  const now = useRef({ step, off, onChange, onRepeat });
  now.current = { step, off, onChange, onRepeat };
  const [hold] = useState(
    () =>
      new HoldRepeat(
        () => {
          const { step, off, onChange } = now.current;
          if (!step || off) return false;
          onChange(step.amount);
          return true;
        },
        (repeating) => now.current.onRepeat(repeating),
      ),
  );
  useEffect(() => {
    const stop = () => hold.stop();
    window.addEventListener("blur", stop);
    return () => {
      stop();
      window.removeEventListener("blur", stop);
    };
  }, [hold]);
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
      {...events}
      onClick={(e) => {
        const held = hold.endsHold();
        if (step && !(held && e.detail)) onChange(step.amount);
      }}
      onPointerDown={(e) => {
        if (e.isPrimary && e.button === 0) hold.start();
      }}
      onPointerUp={() => hold.stop()}
      onPointerLeave={() => hold.stop()}
      onPointerCancel={() => hold.stop()}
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
  onSheet,
}: Pick<Props, "page" | "drawPot" | "onCreateLine" | "onSheet"> & {
  pot: Pot;
}) {
  const [draft, setDraft] = useState<number>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);
  const run = useRun();
  const latest = useLatestState();
  const said = useSaid();
  /** The amount as − or + was held on it: one fade for the whole run. */
  const [held, setHeld] = useState<string>();
  const stepBox = useRef<HTMLDivElement>(null);
  const focusStep = () =>
    stepBox.current
      ?.querySelector<HTMLButtonElement>("button:enabled")
      ?.focus({ preventScroll: true });
  const pot =
    (draft !== undefined
      ? potTrial(page.input, page.bundle.today, saved.id, draft)
      : null) ?? saved;
  const { editor, result, pay, create } = pot;
  const change = editor?.change;
  const monthly = useValueFade<HTMLSpanElement>(held ?? editor?.amountText);
  const repeat = (on: boolean) => setHeld(on ? editor?.amountText : undefined);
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
        latest,
        page.bundle.today,
        pot.id,
        editor.lineId,
        editor.amount,
        run,
      );
      setDraft(undefined);
      requestAnimationFrame(focusStep);
      said(patch.message, patch.undo);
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
            <Step
              step={editor.decrease}
              disabled={saving}
              onChange={edit}
              onRepeat={repeat}
            />
            <button
              type="button"
              aria-haspopup="dialog"
              disabled={saving}
              className={cx("state-layer num-pencil", styles.monthly)}
              onClick={() =>
                onSheet(
                  { kind: "monthly", id: pot.id, amount: draft },
                  (end) => {
                    if (end === "kept") edit();
                  },
                )
              }
            >
              <span className="sr-only">{editor.spoken}</span>
              <span ref={monthly} aria-hidden>
                {editor.amountText}
              </span>
            </button>
            <Step
              step={editor.increase}
              plus
              disabled={saving}
              onChange={edit}
              onRepeat={repeat}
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
  const { page, headingId, onSheet, onBack } = props;
  const detail = page.view.detail;
  if (!detail || detail.kind === "gone") return null;
  const item = detail.kind === "pot" ? detail.pot : detail.account;
  const subject = { kind: detail.kind, id: item.id };
  const draft = transferStarts(page.bundle, subject).transfer;
  return (
    <section aria-labelledby={headingId} className={styles.detail}>
      <DetailHeader
        title={item.name}
        headingId={headingId}
        onBack={onBack}
        menu={props.menu}
      />
      {detail.kind === "account" ? (
        <AccountBody
          month={page.bundle.current}
          correction={props.correction}
          detail={detail}
          onSheet={onSheet}
          onCreatePot={props.onCreatePot}
          transfer={draft ? () => onSheet({ kind: "transfer", draft }) : null}
        />
      ) : (
        <PotBody
          key={JSON.stringify([detail.pot.id, detail.pot.editor?.lineId])}
          {...props}
          pot={detail.pot}
        />
      )}
      <History key={item.id} history={detail.history} subject={subject} />
    </section>
  );
}
