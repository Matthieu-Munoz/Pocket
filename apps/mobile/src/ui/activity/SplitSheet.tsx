// _Séparer une partie_ from an operation's menu: the part's amount on
// Pocket's keys, then the line it goes to, as its page's own sheet
// (activity.md § Transaction detail). Leaving with an amount typed asks.
import {
  type Cents,
  formatMoney,
  type Line,
  type Transaction,
} from "@pocket/shared";
import { useRef } from "react";
import { AmountEntry } from "../objects/AmountEntry";
import { SheetKeypad } from "../objects/SheetKeypad";
import { useSheetAmount } from "../objects/useSheetAmount";
import { FormSheet } from "../system/FormSheet";
import { type Choice, Choices } from "./ActivityChoices";
import { ACTIVITY_COPY as C, splitOf, staysIn } from "./copy";

export function SplitSheet({
  tx,
  line,
  choices,
  onClose,
  onSplit,
}: {
  tx: Transaction;
  /** The operation's line; null outside the plan. */
  line: Line | null;
  choices: Choice[];
  onClose: () => void;
  /** Once the sheet has slid out. */
  onSplit: (amount: Cents, to: string) => void;
}) {
  const key = useSheetAmount(null);
  const amount = key.cents ?? 0;
  const valid = amount > 0 && amount < tx.amount;
  const hide = useRef<() => void>(() => {});
  const chosen = useRef<string | null>(null);
  return (
    <FormSheet
      title={C.editor.split}
      dirty={amount > 0 || key.refused !== null}
      cross
      onClose={() => {
        if (chosen.current === null) onClose();
        else onSplit(amount, chosen.current);
      }}
      keypad={(bottomInset) => (
        <SheetKeypad bottomInset={bottomInset} onKey={key.press} />
      )}
      action={(close) => {
        hide.current = close;
        return null;
      }}
    >
      <AmountEntry
        label={C.editor.amount}
        {...key.entry}
        ink
        errorText={key.helper}
        supportingText={
          valid
            ? staysIn(
                formatMoney(tx.amount - amount),
                line?.name ?? C.unplanned,
              )
            : splitOf(formatMoney(tx.amount), amount >= tx.amount)
        }
      />
      <Choices
        items={choices}
        disabled={!valid}
        onPick={({ id }) => {
          if (!valid || chosen.current !== null) return;
          chosen.current = id;
          hide.current();
        }}
      />
    </FormSheet>
  );
}
