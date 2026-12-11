// Comptes' rows and tiles (pocket-components § Account row, § Pot tile,
// § Loan row, § Instalment progress, § Avatars): each one link, one focus
// stop, its sentence read instead of its parts.
import type {
  AccountKind,
  Cents,
  GroupColor,
  InstalmentView,
} from "@pocket/shared";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { GROUP_COLOR_CLASSES } from "@/ui/plan/group-style";
import { MoneyText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { PocketShape, pocketRadius } from "@/ui/system/pocket-shape";
import { TOOLTIPS_END } from "@/ui/system/tooltip";
import type {
  AccountItem,
  InstalmentItem,
  LoanItem,
  PotItem,
} from "./accounts-view";

/** Account types' icons (07-iconography § Accounts). */
export const ACCOUNT_ICONS: Record<AccountKind, IconName> = {
  current: "account_balance",
  savings: "savings",
  mealVoucher: "restaurant",
  cash: "payments",
  loan: "request_quote",
};

/** Lengths move on the standard spring (06 § Other changes); reduced motion: instant. */
const MOVES =
  "motion-safe:transition-[width,inset-inline-start] motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default";

const pct = (part: number, whole: number) =>
  `${((whole > 0 ? Math.min(1, Math.max(0, part / whole)) : 0) * 100).toFixed(3)}%`;

/**
 * The account avatar (pocket-components § Avatars): the type's icon on
 * `secondaryContainer`; selected in the list-detail pane, on `surface`.
 */
export function AccountAvatar({
  kind,
  selected = false,
  size = "row",
}: {
  kind: AccountKind;
  selected?: boolean;
  /** `dense`: 32px, a pending row's source and destination. */
  size?: "row" | "dense";
}) {
  return (
    <span
      aria-hidden
      className={cx(
        "grid shrink-0 place-items-center rounded-full",
        size === "row" ? "size-avatar" : "size-avatar-dense",
        selected
          ? "bg-surface text-on-surface"
          : "bg-secondary-container text-on-secondary-container",
      )}
    >
      <Icon name={ACCOUNT_ICONS[kind]} size={size === "row" ? 24 : 20} />
    </span>
  );
}

/** A pot's avatar: pocket-shaped, its icon on its group's fill. */
export function PotAvatar({
  icon,
  color,
  size = "row",
}: {
  icon: string;
  color: GroupColor;
  size?: "row" | "dense";
}) {
  return (
    <span aria-hidden className="shrink-0">
      <PocketShape
        tone={color}
        topRadius={size === "row" ? 8 : 6}
        depth={size === "row" ? 10 : 8}
        className={cx(
          "grid place-items-center",
          size === "row" ? "size-avatar" : "size-avatar-dense",
        )}
      >
        <Icon name={icon as IconName} size={size === "row" ? 24 : 20} />
      </PocketShape>
    </span>
  );
}

/**
 * The target bar (pocket-components § Pot tile): the group accent up to
 * what the pot can still cover, the owed back as a dashed pencil segment
 * after it, the track to the target. Decorative.
 */
export function PotBar({
  bar,
  color,
  className,
}: {
  bar: { fill: Cents; owed: Cents; track: Cents };
  color: GroupColor;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cx(
        "relative block h-progress-bar rounded-full bg-surface-container-high",
        className,
      )}
    >
      {bar.fill > 0 ? (
        <span
          className={cx(
            "absolute inset-y-0 start-0 rounded-full",
            GROUP_COLOR_CLASSES[color].accent,
            MOVES,
          )}
          style={{
            width: `max(var(--spacing-progress-bar), ${pct(bar.fill, bar.track)})`,
          }}
        />
      ) : null}
      {bar.owed > 0 ? (
        <span
          data-owed=""
          className={cx(
            "absolute inset-y-0 rounded-full border-[1.5px] border-dashed border-pencil-line",
            MOVES,
          )}
          style={{
            insetInlineStart: pct(bar.fill, bar.track),
            width: `max(var(--spacing-progress-bar), ${pct(bar.owed, bar.track)})`,
          }}
        />
      ) : null}
    </span>
  );
}

/** Payments made ÷ total, in the loan line's group accent. Decorative. */
export function CountBar({
  made,
  total,
  color,
}: {
  made: number;
  total: number;
  color: GroupColor | null;
}) {
  return (
    <span
      aria-hidden
      className="relative block h-progress-bar rounded-full bg-surface-container-high"
    >
      {made > 0 ? (
        <span
          className={cx(
            "absolute inset-y-0 start-0 rounded-full",
            color ? GROUP_COLOR_CLASSES[color].accent : "bg-primary",
            MOVES,
          )}
          style={{ width: pct(made, total) }}
        />
      ) : null}
    </span>
  );
}

/** pencil hatch on `surfaceContainerHigh`: a payment still to come. */
const HATCH: CSSProperties = {
  backgroundImage:
    "repeating-linear-gradient(135deg, var(--color-pencil-hatch) 0 1.5px, transparent 1.5px 5.5px)",
};

/**
 * Instalment progress (pocket-components § Instalment progress): one
 * segment per payment up to 12, 2px apart, paid in the group accent,
 * to come hatched; the next one due this month outlined dashed. Above 12,
 * one continuous bar. Decorative.
 */
export function InstalmentBar({
  bar,
  color,
}: {
  bar: NonNullable<InstalmentView["bar"]>;
  color: GroupColor | null;
}) {
  const accent = color ? GROUP_COLOR_CLASSES[color].accent : "bg-primary";
  if (bar.kind === "continuous") {
    return <CountBar made={bar.made} total={bar.count} color={color} />;
  }
  return (
    <span aria-hidden className="flex h-progress-bar gap-0.5">
      {bar.segments.map((s) => (
        <span
          key={s.month}
          className={cx(
            "h-full flex-1 rounded-full",
            s.state === "paid" ? accent : "bg-surface-container-high",
            s.due && "outline-[1.5px] outline-dashed outline-pencil-line",
          )}
          style={s.state === "toPay" ? HATCH : undefined}
        />
      ))}
    </span>
  );
}

/** A row's link, less its end padding (`pe-6`, none before a menu). */
const ROW_LINK =
  "state-layer flex w-full items-center gap-4 rounded-medium ps-4 text-start outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary";
const ROW = `${ROW_LINK} pe-6`;

/** Seen once, said once: the parts hidden from the tree, the sentence read. */
function Spoken({ text, children }: { text: string; children: ReactNode }) {
  return (
    <>
      <span aria-hidden className="contents">
        {children}
      </span>
      <span className="sr-only">{text}</span>
    </>
  );
}

/**
 * pocket-components § Account row, list variant: 72px, two lines; the name
 * wraps (the row grows), the balance is never cut. On web the row ends with
 * its overflow menu, _Plus d’actions pour Compte courant_, a focus stop of
 * its own after the row's link.
 */
export function AccountRow({
  item,
  selected = false,
  menu = [],
}: {
  item: AccountItem;
  selected?: boolean;
  menu?: readonly MenuItem[];
}) {
  const withMenu = menu.length > 0;
  const link = (
    <Link
      href={item.href}
      aria-current={selected ? "page" : undefined}
      className={cx(
        ROW_LINK,
        "min-h-list-two-line py-2",
        withMenu
          ? "min-w-0 flex-1"
          : cx("pe-6", selected && "bg-secondary-container"),
      )}
    >
      <Spoken text={item.view.spoken}>
        <AccountAvatar kind={item.account.kind} selected={selected} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-large text-on-surface">
            {item.view.name}
          </span>
          <span className="text-body-medium text-on-surface-variant">
            {item.view.meta}
          </span>
        </span>
        <MoneyText cents={item.account.balance} inRow />
      </Spoken>
    </Link>
  );
  if (!withMenu) return link;
  return (
    <div
      className={cx(
        "flex items-center rounded-medium",
        selected && "bg-secondary-container",
      )}
    >
      {link}
      {/* The icon's own inset spaces it from the balance; its tooltip
          opens end-aligned so it never spills past the window. */}
      <span className={cx("shrink-0", TOOLTIPS_END)}>
        <Menu items={menu} label={`Plus d’actions pour ${item.account.name}`} />
      </span>
    </div>
  );
}

const TILE = { topRadius: 16 };

/**
 * pocket-components § Pot tile: a white pocket card, one link. Lines wrap,
 * money is never ellipsized; the pending line is plain text.
 */
export function PotTile({ item }: { item: PotItem }) {
  const v = item.view;
  return (
    <Link
      href={item.href}
      className="state-layer block w-full text-start outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      style={{ borderRadius: pocketRadius(TILE) }}
    >
      <Spoken text={v.spoken}>
        <PocketShape tone="object" {...TILE} className="p-4 pb-10">
          <span className="flex items-start gap-3">
            <PotAvatar icon={item.pot.icon} color={item.color} />
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="flex items-baseline gap-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-title-medium text-on-surface">
                    {v.name}
                  </span>
                  <span className="text-body-small text-on-surface-variant">
                    {v.account}
                  </span>
                </span>
                <MoneyText cents={item.pot.balance} size="title" inRow />
              </span>
              {v.bar ? <PotBar bar={v.bar} color={item.color} /> : null}
              {v.target ? (
                <span className="text-body-medium text-on-surface">
                  {v.target}
                </span>
              ) : null}
              {v.projection ? (
                <span
                  className={cx(
                    "text-body-medium",
                    v.projection.tone === "pencil" ? "text-pencil" : "text-ink",
                  )}
                >
                  {v.projection.text}
                </span>
              ) : null}
              {v.pending ? (
                <span className="flex items-center gap-1 text-body-medium text-on-surface-variant">
                  <Icon name="pending" size={18} />
                  {v.pending}
                </span>
              ) : null}
            </span>
          </span>
        </PocketShape>
      </Spoken>
    </Link>
  );
}

/**
 * The list-detail pane's pot (pocket-components § Pot tile, Tokens): a 72px
 * two-line row, the pocket avatar, name and balance, the target bar under
 * the name.
 */
export function PotRow({
  item,
  selected = false,
}: {
  item: PotItem;
  selected?: boolean;
}) {
  const v = item.view;
  return (
    <Link
      href={item.href}
      aria-current={selected ? "page" : undefined}
      className={cx(
        ROW,
        "min-h-list-two-line py-2",
        selected && "bg-secondary-container",
      )}
    >
      <Spoken text={v.spoken}>
        <PotAvatar icon={item.pot.icon} color={item.color} />
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1 text-body-large text-on-surface">
              {v.name}
            </span>
            <MoneyText cents={item.pot.balance} inRow />
          </span>
          {v.bar ? <PotBar bar={v.bar} color={item.color} /> : null}
        </span>
      </Spoken>
    </Link>
  );
}

/** pocket-components § Loan row: remaining in ink, the payment in pencil, the count bar. */
export function LoanRow({
  item,
  selected = false,
}: {
  item: LoanItem;
  selected?: boolean;
}) {
  const v = item.view;
  return (
    <Link
      href={item.href}
      aria-current={selected ? "page" : undefined}
      className={cx(ROW, "py-3", selected && "bg-secondary-container")}
    >
      <Spoken text={v.spoken}>
        <span className="self-start">
          <AccountAvatar kind="loan" selected={selected} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="flex items-start gap-3">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-body-large text-on-surface">{v.name}</span>
              {v.meta ? (
                <span className="text-body-medium text-pencil">{v.meta}</span>
              ) : null}
            </span>
            <span className="flex shrink-0 flex-col items-end">
              <span className="text-body-small text-on-surface-variant">
                {v.remainingLabel}
              </span>
              <span className="text-amount-body num-ink text-ink">
                {v.remaining}
              </span>
            </span>
          </span>
          {v.bar ? (
            <CountBar
              made={v.bar.made}
              total={v.bar.total}
              color={item.color}
            />
          ) : null}
          {v.count ? (
            <span className="text-body-small text-on-surface-variant">
              {v.count}
            </span>
          ) : null}
        </span>
      </Spoken>
    </Link>
  );
}

/** An instalment purchase under _Prêts_ (pocket-components § Instalment progress, full). */
export function InstalmentRow({ item }: { item: InstalmentItem }) {
  const v = item.view;
  return (
    <Link href={item.href} className={cx(ROW, "py-3")}>
      <Spoken text={v.spoken}>
        <span className="flex min-w-0 flex-1 flex-col gap-2 ps-14">
          <span className="text-body-large text-on-surface">{v.title}</span>
          {v.bar ? <InstalmentBar bar={v.bar} color={item.color} /> : null}
          <span className="flex flex-wrap justify-between gap-x-4 text-body-medium">
            <span className="text-ink">{v.paid}</span>
            {v.toPay ? <span className="text-pencil">{v.toPay}</span> : null}
          </span>
          <span className="text-body-small text-on-surface-variant">
            {v.last}
          </span>
        </span>
      </Spoken>
    </Link>
  );
}
