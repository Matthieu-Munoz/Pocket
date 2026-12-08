"use client";

import {
  formatMoney,
  type MonthKey,
  monthWords,
  type PotWithBalance,
} from "@pocket/shared";
import { MoneyText } from "@/ui/pocket/money-text";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { PocketShape, pocketRadius } from "@/ui/system/pocket-shape";

/** Pots carry no colour yet: their avatar sits on the Épargne group's fill. */
const POT_TONE = "mimosa" as const;
const TILE = { topRadius: 16, depth: 20 };

/** _1 800,00 € sur 3 000 € (objectif juin)_, or null without a target. */
export function potTargetLine(
  pot: Pick<PotWithBalance, "balance" | "targetAmount" | "targetMonth">,
  current: MonthKey,
): string | null {
  if (pot.targetAmount === null) return null;
  const balance = formatMoney(pot.balance, { centsMode: "always" });
  const sum = `${balance} sur ${formatMoney(pot.targetAmount)}`;
  return pot.targetMonth
    ? `${sum} (objectif ${monthWords(pot.targetMonth, current)})`
    : sum;
}

/**
 * Pot tile (pocket-components § Pot tile), setup's form: a white pocket card
 * with the pocket avatar, the name in `titleMedium`, the account under it,
 * the balance in `amount.title` and the target bar and line when there is a
 * target. One button: it opens the pot sheet. No shadow, no border.
 */
export function PotTile({
  pot,
  account,
  current,
  onOpen,
}: {
  pot: PotWithBalance;
  /** The savings account's name. */
  account: string;
  current: MonthKey;
  onOpen: () => void;
}) {
  const target = potTargetLine(pot, current);
  const filled =
    pot.targetAmount !== null && pot.targetAmount > 0
      ? Math.min(1, Math.max(0, pot.balance / pot.targetAmount))
      : null;
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className="state-layer block w-full text-start outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      style={{ borderRadius: pocketRadius(TILE) }}
    >
      <PocketShape tone="object" {...TILE} className="p-4 pb-9">
        <span className="flex items-start gap-3">
          <PocketShape
            tone={POT_TONE}
            topRadius={8}
            depth={10}
            className="grid size-avatar shrink-0 place-items-center"
          >
            <Icon name={pot.icon as IconName} />
          </PocketShape>
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="flex items-baseline gap-3">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="line-clamp-2 text-title-medium text-on-surface">
                  {pot.name}
                </span>
                <span className="text-body-small text-on-surface-variant">
                  {account}
                </span>
              </span>
              <MoneyText cents={pot.balance} size="title" />
            </span>
            {filled !== null ? (
              <span
                aria-hidden
                className="block h-1.5 overflow-hidden rounded-full bg-surface-container-high"
              >
                <span
                  className="block h-full rounded-full bg-group-mimosa-accent"
                  style={{ width: `${filled * 100}%` }}
                />
              </span>
            ) : null}
            {target ? (
              <span className="text-body-medium text-on-surface">{target}</span>
            ) : null}
          </span>
        </span>
      </PocketShape>
    </button>
  );
}
