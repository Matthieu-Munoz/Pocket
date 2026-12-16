"use client";

import { ACCOUNTS_COPY, type Transaction } from "@pocket/shared";
import Link from "next/link";
import { type ReactNode, useId } from "react";
import { RowAvatarView } from "@/ui/activity/row-avatar";
import type { ActivityWorld } from "@/ui/activity/rows";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { MoneyInText, MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { TOOLTIPS_END } from "@/ui/system/tooltip";
import type { AccountDetail, LoanDetail, PotDetail } from "./accounts-view";
import {
  type HistoryRow,
  type HistorySubject,
  historyDays,
  type LeftoverMonths,
} from "./history";
import { PotAvatar, PotBar } from "./parts";

/**
 * A detail's top: _Retour_ below large (the detail is then a page), the
 * name (h2 under the page's h1) and the overflow menu.
 */
function DetailHeader({
  title,
  headingId,
  menu,
  star,
  onBack,
}: {
  title: string;
  /** An account's star, before the menu. */
  star?: ReactNode;
  headingId: string;
  menu: readonly MenuItem[];
  onBack: () => void;
}) {
  return (
    <div className="flex min-h-top-app-bar-small items-center gap-1 large:pt-4">
      <span className="-ms-3 large:hidden">
        <IconButton icon="arrow_back" label="Retour" onClick={onBack} />
      </span>
      <h2
        id={headingId}
        className="min-w-0 flex-1 truncate text-title-large text-on-surface max-[24.375rem]:wrap-break-word max-[24.375rem]:whitespace-normal max-[18.75rem]:text-title-medium large:text-headline-small"
      >
        {title}
      </h2>
      {star}
      {menu.length > 0 ? (
        <span className={cx("-me-3", TOOLTIPS_END)}>
          <Menu items={menu} label={`Plus d’actions pour ${title}`} />
        </span>
      ) : null}
    </div>
  );
}

function Section({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cx("mt-8 flex flex-col", className)}
    >
      <h3 id={id} className="pb-2 text-title-medium text-on-surface">
        {title}
      </h3>
      {children}
    </section>
  );
}

/**
 * A row's second line: the pieces joined with _, _, each meta icon right
 * after its words (`bolt` after _automatique_), as on Activity's rows. It
 * wraps; nothing is cut.
 */
function Secondary({ segments }: { segments: HistoryRow["segments"] }) {
  return (
    <span className="text-body-medium text-on-surface-variant">
      {segments.map((segment, i) => {
        const last = i === segments.length - 1;
        const icon = segment.icon ? (
          <Icon
            name={segment.icon}
            size={18}
            className="inline-block align-text-bottom"
          />
        ) : null;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: segments keep their order
          <span key={i}>
            {segment.iconBefore ? icon : null}
            {segment.iconBefore && icon ? "\u00a0" : null}
            {segment.text}
            {!segment.iconBefore && icon ? "\u00a0" : null}
            {segment.iconBefore ? null : icon}
            {last ? null : ", "}
          </span>
        );
      })}
    </span>
  );
}

/** _Historique_ (or _Paiements_): days, then rows signed both ways. */
function History({
  title,
  transactions,
  subject,
  world,
  leftovers,
}: {
  title: string;
  transactions: readonly Transaction[];
  subject: HistorySubject;
  world: ActivityWorld;
  leftovers: LeftoverMonths;
}) {
  const days = historyDays(transactions, subject, world, leftovers);
  if (days.length === 0) return null;
  return (
    <Section title={title}>
      {days.map((day) => (
        <div key={day.date} className="flex flex-col">
          <h4 className="mt-3 mb-1 text-title-small text-on-surface">
            {day.label}
          </h4>
          <ul className="flex flex-col">
            {day.rows.map((row) => (
              <li
                key={row.id}
                className="flex min-h-touch-target items-center gap-3 py-1 max-[18.75rem]:flex-wrap max-[18.75rem]:gap-y-0"
              >
                <span aria-hidden className="contents">
                  <RowAvatarView avatar={row.avatar} />
                  {/* A phone at 200 %: the amount under the words, on their edge. */}
                  <span className="flex min-w-0 flex-1 flex-col max-[18.75rem]:basis-[calc(100%-2.75rem)]">
                    <span className="text-body-large text-on-surface">
                      {row.primary}
                    </span>
                    {row.segments.length > 0 ? (
                      <Secondary segments={row.segments} />
                    ) : null}
                  </span>
                  <MoneyText
                    cents={row.cents}
                    sign={row.sign}
                    inRow
                    className="max-[18.75rem]:ms-11"
                  />
                </span>
                <span className="sr-only">{row.label}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Section>
  );
}

/** Opens Les mois à venir at the pot's or loan's row (ahead.md § Entry points). */
const SEE_PROJECTION = "Voir la projection";

/** The detail's one big figure (`amount.display`) with its lines under it. */
function Figure({
  cents,
  sign,
  lines,
}: {
  cents: number;
  sign?: "none" | "negativeOnly";
  lines: (string | null)[];
}) {
  return (
    <div className="mt-2 flex flex-col">
      <MoneyText cents={cents} size="display" sign={sign} />
      {lines.map((line) =>
        line ? (
          <span key={line} className="text-body-medium text-on-surface-variant">
            {line}
          </span>
        ) : null,
      )}
    </div>
  );
}

export type DetailContext = {
  headingId: string;
  world: ActivityWorld;
  history: readonly Transaction[];
  /** Transfers that moved a closed month's leftover: _reste de novembre_. */
  leftovers: LeftoverMonths;
  onBack: () => void;
};

// ---- account ----

export function AccountDetailPane({
  detail,
  ctx,
  onCorrect,
  onEdit,
  onArchive,
  star,
}: {
  star: ReactNode;
  detail: AccountDetail;
  ctx: DetailContext;
  onCorrect: () => void;
  onEdit: () => void;
  onArchive: () => void;
}) {
  const { account } = detail.item;
  return (
    <>
      <DetailHeader
        title={account.name}
        star={star}
        headingId={ctx.headingId}
        onBack={ctx.onBack}
        menu={[
          {
            label: ACCOUNTS_COPY.edit,
            icon: "edit",
            onSelect: onEdit,
          },
          {
            label: ACCOUNTS_COPY.archive,
            icon: "archive",
            onSelect: onArchive,
          },
        ]}
      />
      <Figure cents={account.balance} lines={[detail.kind, detail.checked]} />
      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant="tonal" aria-haspopup="dialog" onClick={onCorrect}>
          {ACCOUNTS_COPY.correct.title}
        </Button>
        <Button
          variant="text"
          icon="swap_horiz"
          href={`/add?type=transfer&from=${account.id}`}
        >
          {ACCOUNTS_COPY.transfer}
        </Button>
      </div>
      {detail.inside ? (
        <Section title={ACCOUNTS_COPY.sections.inAccount}>
          <ul className="flex flex-col">
            {detail.inside.pots.map((pot) => (
              <li key={pot.pot.id}>
                <Link
                  href={pot.href}
                  className="state-layer flex min-h-list-one-line items-center gap-3 rounded-medium px-1 py-2 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                >
                  <PotAvatar
                    icon={pot.pot.icon}
                    color={pot.color}
                    size="dense"
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-body-large text-on-surface">
                      {pot.view.name}
                    </span>
                    {pot.view.owedNote ? (
                      <span className="text-body-medium text-pencil">
                        <MoneyInText text={pot.view.owedNote} />
                      </span>
                    ) : null}
                  </span>
                  <MoneyText cents={pot.pot.balance} />
                </Link>
              </li>
            ))}
            <li className="flex min-h-list-one-line items-center gap-3 px-1 py-2">
              <span className="size-avatar-dense shrink-0" />
              <span className="flex-1 text-body-large text-on-surface">
                {ACCOUNTS_COPY.unassigned}
              </span>
              <MoneyText cents={detail.inside.unassigned} />
            </li>
          </ul>
        </Section>
      ) : null}
      <History
        title={ACCOUNTS_COPY.sections.history}
        transactions={ctx.history}
        subject={{ kind: "account", id: account.id }}
        world={ctx.world}
        leftovers={ctx.leftovers}
      />
    </>
  );
}

// ---- pot ----

export function PotDetailPane({
  detail,
  ctx,
  onEdit,
}: {
  detail: PotDetail;
  ctx: DetailContext;
  onEdit: () => void;
}) {
  const { pot } = detail.item;
  const v = detail.item.view;
  return (
    <>
      <DetailHeader
        title={pot.name}
        headingId={ctx.headingId}
        onBack={ctx.onBack}
        menu={[
          {
            label: "Modifier la poche",
            icon: "edit",
            onSelect: onEdit,
          },
        ]}
      />
      <div className="mt-2 flex flex-col gap-2">
        <PotAvatar icon={pot.icon} color={detail.item.color} />
        <div className="flex flex-col">
          <MoneyText cents={pot.balance} size="display" />
          {/* Its transfer's card stays in the list, where it is settled
              (audit A2): here, what the balance still owes back. */}
          {v.owedNote ? (
            <span className="text-body-medium text-pencil">
              <MoneyInText text={v.owedNote} />
            </span>
          ) : null}
          {v.targetDetail ? (
            <span className="text-body-medium text-pencil">
              <MoneyInText text={v.targetDetail} />
            </span>
          ) : null}
        </div>
        {v.bar ? <PotBar bar={v.bar} color={detail.item.color} /> : null}
      </div>
      <div className="mt-4 flex flex-col gap-1 text-body-medium">
        {v.projection ? (
          <p
            className={
              v.projection.tone === "pencil" ? "text-pencil" : "text-ink"
            }
          >
            <MoneyInText
              text={v.projection.text}
              pencil={v.projection.tone === "pencil"}
            />
          </p>
        ) : null}
        {v.fact ? (
          <p className="text-on-surface">
            <MoneyInText text={v.fact.text} />
          </p>
        ) : null}
        <Button
          variant="text"
          className="-ms-3 self-start"
          href={`/ahead#pot-${pot.id}`}
        >
          {SEE_PROJECTION}
        </Button>
        {v.fact?.kind === "needed" && detail.savingsLineId ? (
          <Button
            variant="text"
            className="-ms-3 self-start"
            href={`/plan?line=${detail.savingsLineId}`}
          >
            {ACCOUNTS_COPY.changeSavings}
          </Button>
        ) : null}
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Button
          variant="tonal"
          icon="shopping_basket"
          href={v.empty ? undefined : `/add?pot=${pot.id}`}
          disabled={v.empty}
          aria-describedby={v.empty ? `${ctx.headingId}-vide` : undefined}
        >
          {ACCOUNTS_COPY.payWithPot}
        </Button>
        <Button
          variant="text"
          icon="swap_horiz"
          href={`/add?type=transfer&from=${pot.accountId}`}
        >
          {ACCOUNTS_COPY.transfer}
        </Button>
      </div>
      {v.empty ? (
        <p
          id={`${ctx.headingId}-vide`}
          className="mt-2 text-body-medium text-on-surface-variant"
        >
          {ACCOUNTS_COPY.potEmpty}
        </p>
      ) : null}
      {detail.fedBy.length > 0 ? (
        <Section title={ACCOUNTS_COPY.sections.fedBy}>
          <ul className="flex flex-col">
            {detail.fedBy.map((f) => (
              <li key={f.line.id}>
                <Link
                  href={`/plan?line=${f.line.id}`}
                  className="state-layer flex min-h-list-two-line items-center gap-3 rounded-medium px-1 py-2 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                >
                  <GroupAvatar color={f.color} icon={f.icon} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-baseline justify-between gap-3 max-[18.75rem]:flex-wrap">
                      <span className="truncate text-body-large text-on-surface max-[24.375rem]:whitespace-normal">
                        {f.line.name}
                      </span>
                      <span className="text-body-medium text-pencil">
                        {f.amount}
                      </span>
                    </span>
                    <span className="text-body-medium text-on-surface-variant">
                      {f.meta}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {detail.pays.length > 0 ? (
        <Section title={ACCOUNTS_COPY.sections.pays}>
          <ul className="flex flex-col">
            {detail.pays.map((p) => (
              <li key={p.line.id}>
                <Link
                  href={`/plan?line=${p.line.id}`}
                  className="state-layer flex min-h-list-one-line items-center rounded-medium px-1 py-2 text-body-large text-on-surface outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                >
                  {p.text}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      <History
        title={ACCOUNTS_COPY.sections.history}
        transactions={ctx.history}
        subject={{ kind: "pot", id: pot.id }}
        world={ctx.world}
        leftovers={ctx.leftovers}
      />
    </>
  );
}

// ---- loan ----

export function LoanDetailPane({
  detail,
  ctx,
  onCorrect,
  onEdit,
}: {
  detail: LoanDetail;
  ctx: DetailContext;
  onCorrect: () => void;
  onEdit: () => void;
}) {
  const { loan } = detail.item;
  const v = detail.item.view;
  const menu: MenuItem[] = [
    { label: ACCOUNTS_COPY.edit, icon: "edit", onSelect: onEdit },
  ];
  if (detail.lineId) {
    menu.push({
      label: ACCOUNTS_COPY.editPayment,
      icon: "edit_note",
      href: `/plan?line=${detail.lineId}`,
    });
  }
  return (
    <>
      <DetailHeader
        title={loan.name}
        headingId={ctx.headingId}
        onBack={ctx.onBack}
        menu={menu}
      />
      <Figure
        cents={loan.balance}
        sign="none"
        lines={[
          v.count === ACCOUNTS_COPY.paidOff
            ? ACCOUNTS_COPY.paidOff
            : v.remainingLabel,
          detail.checked,
        ]}
      />
      {v.rows.length > 0 ? (
        <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 text-body-large max-[18.75rem]:block">
          {v.rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-on-surface-variant max-[18.75rem]:mt-2">
                {row.label}
              </dt>
              <dd
                className={
                  row.label === "Mensualité" ? "text-pencil" : "text-on-surface"
                }
              >
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {v.mismatch ? (
        <p className="mt-4 text-body-medium text-on-surface">{v.mismatch}</p>
      ) : null}
      {v.count === ACCOUNTS_COPY.paidOff ? null : (
        <Button
          variant="text"
          className="-ms-3 mt-2 self-start"
          href={`/ahead#loan-${loan.id}`}
        >
          {SEE_PROJECTION}
        </Button>
      )}
      <div className="mt-6">
        <Button variant="tonal" aria-haspopup="dialog" onClick={onCorrect}>
          {ACCOUNTS_COPY.correct.loanTitle}
        </Button>
      </div>
      <History
        title={ACCOUNTS_COPY.sections.payments}
        transactions={ctx.history}
        subject={{ kind: "loan", id: loan.id }}
        world={ctx.world}
        leftovers={ctx.leftovers}
      />
    </>
  );
}
