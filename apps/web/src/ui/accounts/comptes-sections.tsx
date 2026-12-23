"use client";

import {
  type ComptesView,
  COMPTES_COPY as copy,
  formatMonth,
  type Id,
} from "@pocket/shared";
import Link from "next/link";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { MoneyInText, moneyInTextParts } from "@/ui/pocket/money-text";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { Button } from "@/ui/system/button";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { Menu, type MenuSection } from "@/ui/system/menu";
import { Reveal } from "@/ui/system/reveal";
import { SegmentedButtons } from "@/ui/system/segmented-buttons";
import { useBarHold } from "@/ui/system/use-bar-hold";
import type { AccountSheetRequest } from "./account-sheet";
import { accountHref, potHref } from "./accounts-view";
import { accountActivity } from "./comptes-links";
import styles from "./comptes-sections.module.css";

type Savings = ComptesView["savings"];
type Account = Savings["accounts"][number];
type Debt = NonNullable<ComptesView["debts"]>["rows"][number];

export type Keep = NonNullable<Debt["trials"][number]["keep"]>;

export type ComptesBarProps = {
  row: Debt;
  open: boolean;
  onToggle: () => void;
  /** Its panel closes at once: one under it was pressed and holds its place. */
  still?: boolean;
  children: ReactNode;
};

export type ComptesSectionsProps = {
  view: ComptesView;
  openLoan: Id | null;
  /** Only a direct loan link should move focus and bring the bar into view. */
  focusLoan?: Id | null;
  onToggleLoan: (id: Id) => void;
  /** A loan's ⋮: the same items as a right click on its bar. */
  loanMenu: (id: Id) => readonly MenuSection[];
  /** _Garder_ on the payment tried: whether it was kept. */
  onKeepPayment: (keep: Keep) => Promise<boolean>;
  onCreatePot: (accountId?: Id) => void;
  onSheet: (request: AccountSheetRequest) => void;
  drawPot: (pot: Account["pots"][number]) => ReactNode;
  renderBar: (bar: ComptesBarProps) => ReactNode;
};

/** An amount that settles in place when it changes. */
const Settling = ({ text }: { text: string }) => (
  <CrossFade text={text} draw={(shown) => <MoneyInText text={shown} />} />
);

function TotalHeading({
  id,
  title,
  total,
}: {
  id: string;
  title: string;
  total: Savings["total"] | null;
}) {
  return (
    <h2 id={id} className={styles.heading}>
      {title}
      {total && (
        <>
          <span className="sr-only">, {total.spoken}</span>
          <span aria-hidden className={styles.sum}>
            <Settling text={total.text} />
          </span>
        </>
      )}
    </h2>
  );
}

function SavingsLink({
  account,
  total,
  current,
}: {
  account: Account;
  total?: string;
  current: boolean;
}) {
  return (
    <Link
      href={accountHref(account.id)}
      aria-current={current ? "page" : undefined}
      className={cx(total ? styles.heading : styles.row, "state-layer")}
    >
      <span className="sr-only">
        {total ? `${copy.savings}, ${account.spoken}` : account.spoken}
      </span>
      {total ? (
        <span aria-hidden>{copy.savings}</span>
      ) : (
        <Icon name={account.icon as IconName} size={20} />
      )}
      <span aria-hidden className={styles.name}>
        {account.name}
      </span>
      <span aria-hidden className={styles.sum}>
        <Settling text={total ?? account.amount} />
      </span>
      <Icon name="chevron_right" size={20} className={styles.chevron} />
    </Link>
  );
}

function EmptyPocket({ onCreate }: { onCreate: () => void }) {
  return (
    <button
      type="button"
      className={cx(styles.empty, "state-layer")}
      onClick={onCreate}
    >
      <span className={styles.dashed}>
        <Icon name="add" />
      </span>
      <span>
        <b>{copy.createPot}</b>
        {copy.noPots}
      </span>
    </button>
  );
}

/** Keep the shared sentence intact while giving its monetary figure more weight. */
function WithFigure({ text }: { text: string }) {
  return moneyInTextParts(text).map((part) =>
    part.money ? (
      <b key={part.text}>
        <MoneyInText text={part.text} />
      </b>
    ) : (
      part.text
    ),
  );
}

function SavingsSection({
  view: {
    savings: { accounts, total },
    detail,
  },
  drawPot,
  onCreatePot,
  onSheet,
}: Pick<ComptesSectionsProps, "view" | "drawPot" | "onCreatePot" | "onSheet">) {
  const title = useId();
  const only = accounts.length === 1 ? accounts[0] : null;
  const current = detail?.kind === "account" ? detail.account.id : null;
  return (
    <section aria-labelledby={title} className={styles.section}>
      {only ? (
        <h2 id={title}>
          <SavingsLink
            account={only}
            total={total.text}
            current={only.id === current}
          />
        </h2>
      ) : (
        <TotalHeading
          id={title}
          title={copy.savings}
          total={accounts.length ? total : null}
        />
      )}
      {!accounts.length && <EmptyPocket onCreate={() => onCreatePot()} />}
      {accounts.map((account) => (
        <div key={account.id} className={styles.group}>
          {!only && (
            <SavingsLink account={account} current={account.id === current} />
          )}
          {!account.pots.length ? (
            <EmptyPocket onCreate={() => onCreatePot(account.id)} />
          ) : (
            <div className={styles.pots}>
              {account.pots.map((pot) => (
                <Link
                  key={pot.id}
                  data-row=""
                  href={potHref(pot.id)}
                  aria-current={
                    detail?.kind === "pot" && detail.pot.id === pot.id
                      ? "page"
                      : undefined
                  }
                  className={cx(styles.pot, "obj-object active:brightness-95")}
                >
                  <span className="sr-only">{pot.spoken}</span>
                  <span className={styles.graphic} aria-hidden>
                    {drawPot(pot)}
                  </span>
                  <span aria-hidden className={styles.potName}>
                    {pot.name}
                  </span>
                  <b aria-hidden>
                    <Settling text={pot.balance} />
                  </b>
                  <span aria-hidden className={styles.fact}>
                    <MoneyInText text={pot.fact} />
                  </span>
                </Link>
              ))}
            </div>
          )}
          {(account.allocate || account.loose < 0) && (
            <div className={styles.loose}>
              <span>
                <span aria-hidden>
                  <WithFigure text={account.looseText} />
                </span>
                <span className="sr-only">{account.looseSpoken}</span>
              </span>
              {account.allocate && (
                <Button
                  variant="tonal"
                  onClick={() => onSheet({ kind: "allocate", id: account.id })}
                >
                  {copy.allocate}
                </Button>
              )}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

export function LoanTrial({
  row,
  selected,
  onChange,
  onKeep,
}: {
  row: Debt;
  selected: string;
  onChange: (value: string) => void;
  onKeep: (keep: Keep) => Promise<boolean>;
}) {
  const [saving, setSaving] = useState(false);
  const [first, second] = row.trials;
  const trial = row.trials.find((t) => String(t.payment) === selected);
  const sentence = trial?.result ?? row.result;
  const end = trial?.end ?? row.end;
  return (
    <>
      {row.trialPrompt &&
        row.paymentLabel &&
        first?.paymentLabel &&
        second?.paymentLabel && (
          <>
            <p className={styles.prompt}>{row.trialPrompt}</p>
            <SegmentedButtons
              label={row.trialPrompt}
              value={trial ? selected : ""}
              onChange={onChange}
              className={styles.choices}
              options={[
                { label: row.paymentLabel, value: "" },
                { label: first.paymentLabel, value: String(first.payment) },
                { label: second.paymentLabel, value: String(second.payment) },
              ]}
            />
          </>
        )}
      {sentence && (
        <ResultStrip
          kind="planned"
          sentence={sentence}
          strong={end ? formatMonth(end, "short") : undefined}
          spoken={trial?.spoken ?? row.resultSpoken ?? sentence}
        />
      )}
      <Reveal show={Boolean(trial)}>
        <p aria-hidden className={styles.note}>
          {trial?.note}
        </p>
      </Reveal>
      <Reveal show={Boolean(trial?.keep)}>
        {trial?.keep ? (
          <Button
            className="mt-2"
            loading={saving}
            onClick={async () => {
              if (saving || !trial.keep) return;
              setSaving(true);
              // Kept, it is the loan's own: nothing is being tried any more.
              if (await onKeep(trial.keep)) onChange("");
              setSaving(false);
            }}
          >
            <span className="sr-only">{trial.keep.spoken}</span>
            <span aria-hidden>
              <MoneyInText text={trial.keep.label} />
            </span>
          </Button>
        ) : null}
      </Reveal>
    </>
  );
}

type LoanActions = Pick<
  ComptesSectionsProps,
  "loanMenu" | "onKeepPayment" | "onSheet"
>;

function DebtPanel({
  row,
  open,
  loanMenu,
  onKeepPayment,
  onSheet,
}: LoanActions & { row: Debt; open: boolean }) {
  const [selected, setSelected] = useState("");
  // Each opening starts from the loan as it is; closing changes nothing seen.
  const [was, setWas] = useState(open);
  if (open !== was) {
    setWas(open);
    if (open) setSelected("");
  }
  return (
    <div className={styles.panel}>
      {row.remainingLabel && (
        <p className={styles.remaining}>
          <WithFigure text={row.remainingLabel} />
        </p>
      )}
      {row.countLabel && <p>{boldEnd(row.countLabel)}</p>}
      {row.kind === "loan" && (
        <LoanTrial
          row={row}
          selected={selected}
          onChange={setSelected}
          onKeep={onKeepPayment}
        />
      )}
      {row.discrepancyLabel && (
        <p className={styles.note}>{row.discrepancyLabel}</p>
      )}
      <div className={styles.actions}>
        {row.actions.map(({ kind, label, id }) =>
          kind === "correct" ? (
            <Button
              key={kind}
              variant="tonal"
              onClick={() => onSheet({ kind: "correct", id })}
            >
              {label}
            </Button>
          ) : (
            <Button
              key={kind}
              variant="text"
              href={
                kind === "payments"
                  ? accountActivity({ kind: "line", id })
                  : `/plan?line=${id}`
              }
            >
              {label}
            </Button>
          ),
        )}
        {/* The menu ends the action row, as on Android (FC-10). */}
        {row.menuLabel && (
          <div className={styles.rowMenu} data-row-menu="">
            <Menu sections={loanMenu(row.id)} label={row.menuLabel} />
          </div>
        )}
      </div>
    </div>
  );
}

/** _Fini en **mars 2028**_: the date in bold, as the lock sets it. */
function boldEnd(text: string): ReactNode {
  const m = /^(Fini en )(.+)$/.exec(text);
  return m ? (
    <>
      {m[1]}
      <b className={styles.date}>{m[2]}</b>
    </>
  ) : (
    text
  );
}

export function ComptesSections(props: ComptesSectionsProps) {
  const {
    view: { debts },
    openLoan,
    focusLoan,
    onToggleLoan,
    renderBar,
  } = props;
  const title = useId();
  const linked = useRef<HTMLLIElement>(null);
  const { list, still, press } = useBarHold<HTMLUListElement>(openLoan);
  const target =
    focusLoan === openLoan &&
    debts?.rows.some((row) => row.kind === "loan" && row.id === focusLoan)
      ? focusLoan
      : null;
  useEffect(() => {
    if (!target) return;
    const bar = linked.current?.querySelector<HTMLButtonElement>(
      "button[aria-expanded=true]",
    );
    bar?.focus({ preventScroll: true });
    // A link that lands here is not a keyboard press: the open tile stays the
    // card's header, no ring, until a key is pressed (FC-01).
    if (bar) {
      bar.dataset.landed = "";
      bar.addEventListener("keydown", () => delete bar.dataset.landed, {
        once: true,
      });
    }
    bar?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [target]);
  return (
    <>
      <SavingsSection
        view={props.view}
        onCreatePot={props.onCreatePot}
        onSheet={props.onSheet}
        drawPot={props.drawPot}
      />
      {debts && (
        <section aria-labelledby={title} className={styles.section}>
          <TotalHeading id={title} title={copy.loans} total={debts.total} />
          <ul ref={list} className={cx("@container/bars", styles.bars)}>
            {debts.rows.map((row) => (
              <li
                key={row.id}
                data-bar={row.id}
                ref={target === row.id ? linked : undefined}
              >
                {renderBar({
                  row,
                  open: openLoan === row.id,
                  still: still === row.id,
                  onToggle: () => {
                    press(row.id);
                    onToggleLoan(row.id);
                  },
                  children: (
                    <DebtPanel
                      row={row}
                      open={openLoan === row.id}
                      loanMenu={props.loanMenu}
                      onKeepPayment={props.onKeepPayment}
                      onSheet={props.onSheet}
                    />
                  ),
                })}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
