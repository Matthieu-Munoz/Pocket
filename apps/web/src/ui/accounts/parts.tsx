// Account and pot forms, and the nested savings list used during setup.
import {
  ACCOUNTS_COPY,
  type AccountKind,
  type Cents,
  type GroupColor,
  type Id,
} from "@pocket/shared";
import Link from "next/link";
import type { ReactNode } from "react";
import { GROUP_COLOR_CLASSES } from "@/ui/plan/group-style";
import { MoneyInText, MoneyText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { PocketShape } from "@/ui/system/pocket-shape";
import type { AccountItem, PotItem, Unassigned } from "./accounts-view";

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
 * A progress bar's track; on a selected row `surface`, as its avatar: the
 * selection's fill is the usual track's own grey (G-23).
 */
const track = (selected: boolean) =>
  cx(
    "h-progress-bar rounded-full",
    selected ? "bg-surface" : "bg-surface-container-high",
  );

/**
 * The target bar (pocket-components § Pot tile): the group accent up to
 * what the pot can still cover, the owed back as a dashed pencil segment
 * after it, the track to the target. Decorative.
 */
export function PotBar({
  bar,
  color,
  selected = false,
  className,
}: {
  bar: { fill: Cents; owed: Cents; track: Cents };
  color: GroupColor;
  /** On a selected row (list-detail). */
  selected?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cx("relative block", track(selected), className)}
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
/** A row's link: every row of the list ends on one amount column (`pe-4`). */
const _ROW =
  "state-layer flex w-full items-center gap-4 rounded-medium px-4 max-[18.75rem]:px-0 text-start outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary";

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
 * A row nested under its account (pocket-components § Account row, Nested
 * pots): indented to the account name's edge (the account row's `ps-4`,
 * avatar and `gap-4`), ending on the account's amount column, the row's
 * own `pe-4`.
 */
const NESTED = "ps-18 pe-4 max-[18.75rem]:ps-4 max-[18.75rem]:pe-0";

/**
 * A savings account as the header of its pots, where the row is no link
 * (setup step 3): the account row's look, the name a heading, the balance
 * on the nested rows' amount column.
 */
export function AccountHeaderRow({
  item,
  headingId,
}: {
  item: AccountItem;
  headingId?: string;
}) {
  return (
    <div className="flex min-h-list-two-line items-center gap-4 px-4 py-2 max-[18.75rem]:flex-wrap max-[18.75rem]:gap-y-0 max-[18.75rem]:px-0">
      <AccountAvatar kind={item.account.kind} />
      <span className="flex min-w-0 flex-1 flex-col max-[18.75rem]:basis-[calc(100%-3.5rem)]">
        <h2 id={headingId} className="text-body-large text-on-surface">
          {item.view.name}
        </h2>
        {item.view.meta ? (
          <span className="text-body-medium text-on-surface-variant">
            {item.view.meta}
          </span>
        ) : null}
      </span>
      <MoneyText
        cents={item.account.balance}
        className="max-[18.75rem]:ms-14"
      />
    </div>
  );
}

/**
 * A pot nested under its account (accounts.md § Android layout, A1): the
 * pocket avatar, the name in `bodyLarge` and the balance in `amount.body`
 * ink like the account's; under the name, one step smaller (`bodySmall`),
 * the Pot tile's target bar, target line, projection line (pencil) and
 * _à reprendre_ line, the ones that apply. Lines wrap, money is never cut.
 * One row style with or without a selection. A link to the pot's detail,
 * or, with `onOpen` (setup step 3), a button opening the pot sheet.
 */
export function NestedPotRow({
  item,
  selected = false,
  onOpen,
}: {
  item: PotItem;
  selected?: boolean;
  onOpen?: () => void;
}) {
  const v = item.view;
  const className = cx(
    "state-layer flex w-full items-start gap-3 rounded-medium py-2 text-start outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
    NESTED,
    selected && "bg-secondary-container",
  );
  const content = (
    <Spoken text={item.nestedSpoken}>
      <PotAvatar icon={item.pot.icon} color={item.color} size="dense" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-h-avatar-dense items-center gap-3 max-medium:flex-col max-medium:items-start max-medium:gap-0">
          {/* A long name wraps, even one long word; the balance keeps
              its width (lines wrap, money is never cut). */}
          <span className="min-w-0 flex-1 wrap-break-word text-body-large text-on-surface">
            {v.name}
          </span>
          <MoneyText
            cents={item.pot.balance}
            inRow
            settles
            className="shrink-0 whitespace-nowrap"
          />
        </span>
        {v.bar ? (
          <PotBar
            bar={v.bar}
            color={item.color}
            selected={selected}
            className="my-1"
          />
        ) : null}
        {v.target ? (
          <span className="text-body-small text-on-surface">
            <MoneyInText text={v.target} />
          </span>
        ) : null}
        {v.projection ? (
          <span
            className={cx(
              "text-body-small",
              v.projection.tone === "pencil" ? "text-pencil" : "text-ink",
            )}
          >
            <MoneyInText
              text={v.projection.text}
              pencil={v.projection.tone === "pencil"}
            />
          </span>
        ) : null}
        {v.pending ? (
          <span className="flex items-center gap-1 text-body-small text-on-surface-variant">
            <Icon name="pending" size={16} />
            <span>
              <MoneyInText text={v.pending} />
            </span>
          </span>
        ) : null}
      </span>
    </Spoken>
  );
  if (onOpen)
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={onOpen}
        className={className}
      >
        {content}
      </button>
    );
  return (
    <Link
      href={item.href}
      aria-current={selected ? "page" : undefined}
      className={className}
    >
      {content}
    </Link>
  );
}

/** _Sans poche_, the last nested row: ink, no avatar, read as one sentence. */
export function UnassignedRow({ unassigned }: { unassigned: Unassigned }) {
  return (
    <div
      className={cx("flex min-h-list-one-line items-center gap-3 py-2", NESTED)}
    >
      <Spoken text={unassigned.spoken}>
        <span className="size-avatar-dense shrink-0" />
        {unassigned.excess ? (
          // The pots hold more than the account: a sentence, no figure on
          // the amount column (accounts.md, audit item 14).
          <span className="min-w-0 flex-1 text-body-medium text-on-surface">
            <MoneyInText text={unassigned.excess} />
          </span>
        ) : (
          <span className="flex min-w-0 flex-1 items-center gap-3 max-medium:flex-col max-medium:items-start max-medium:gap-0">
            <span className="min-w-0 flex-1 text-body-large text-on-surface">
              {ACCOUNTS_COPY.unassigned}
            </span>
            <MoneyText
              cents={unassigned.amount}
              inRow
              className="shrink-0 whitespace-nowrap"
            />
          </span>
        )}
      </Spoken>
    </div>
  );
}

/**
 * An account's pots as a list inside its item, so the nesting is heard
 * (accounts.md § Accessibility), closed by _Sans poche_ when it holds
 * money outside them.
 */
export function NestedPots({
  pots,
  unassigned,
  selectedId = null,
  onOpen,
}: {
  pots: readonly PotItem[];
  unassigned: Unassigned | null;
  selectedId?: Id | null;
  /** Setup step 3: each row opens the pot sheet instead of the detail. */
  onOpen?: (item: PotItem) => void;
}) {
  return (
    <ul className="flex flex-col">
      {pots.map((item) => (
        <li key={item.pot.id}>
          <NestedPotRow
            item={item}
            selected={item.pot.id === selectedId}
            onOpen={onOpen ? () => onOpen(item) : undefined}
          />
        </li>
      ))}
      {unassigned ? (
        <li>
          <UnassignedRow unassigned={unassigned} />
        </li>
      ) : null}
    </ul>
  );
}
