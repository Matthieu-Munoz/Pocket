// An operation's menu, on its row (held, or TalkBack's _Plus d’actions_) and
// behind its page's ⋮: the shared `operationMenu` (which items, their order
// and words), then what each does: the write with its snackbar and
// _Annuler_, the line and split sheets, or the page it leads to. Mounted
// while it is open, so a list of rows carries none. Comptes and the check-in
// show the same one (`SwipeRow`'s `operation`).
import {
  ApiError,
  type CommandOf,
  ERROR_MESSAGES,
  formatMoney,
  type Id,
  type Line,
  type LocalState,
  listGroupsOf,
  OPERATION_MENU_COPY,
  type OperationMenuItem,
  operationLineEdit,
  operationLines,
  operationMenu,
  operationTitle,
  type Transaction,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { useCallback, useEffect, useState } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { textStyle } from "../fonts";
import { useTodayBundle } from "../home/store-data";
import { writes } from "../home/writes";
import { MoneyInText } from "../pocket/MoneyInText";
import { settle } from "../settle";
import { haptic } from "../system/haptics";
import type { SymbolName } from "../system/Icon";
import { InfoSheet } from "../system/InfoSheet";
import { OverflowMenu } from "../system/OverflowMenu";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { Choices, choicesOf } from "./ActivityChoices";
import { ACTIVITY_COPY as C, filedIn, repeatedToday, splitDone } from "./copy";
import { openRefund, openTarget } from "./routes";
import { SplitSheet } from "./SplitSheet";

type Action = CommandOf<"transaction.activity">["action"];

const ICONS: Record<OperationMenuItem["kind"], SymbolName> = {
  repeat: "add",
  refund: "undo",
  changeLine: "swap_horiz",
  split: "call_split",
  see: "arrow_forward",
  correct: "tune",
  delete: "delete",
};
const reason = (error: unknown) =>
  error instanceof ApiError ? error.message : ERROR_MESSAGES.network;
const HORS_PLAN = "unplanned";

export function OperationMenu({
  id,
  hide,
  anchor,
  onDelete,
  onClose,
}: {
  id: Id;
  /** The line, account or pot whose page this is: the menu leads nowhere there. */
  hide?: Id;
  /** Where the menu opens (`OverflowMenu`). */
  anchor: StyleProp<ViewStyle>;
  /** Deletes it as its place does: the row's exit, the page's way back. */
  onDelete: () => void;
  /** The menu, or the sheet it opened, has gone. */
  onClose: () => void;
}) {
  const { pocket } = useTheme();
  const snackbar = useSnackbar();
  const [open, show] = useState<"menu" | "line" | "split" | null>("menu");
  // The menu closes, then its item is pressed: only what is left closed goes.
  useEffect(() => {
    if (open === null) onClose();
  }, [open, onClose]);
  const view = useTodayBundle(
    useCallback(
      (state: LocalState) => {
        const menu = operationMenu(state, id, { hide });
        if (!menu) return null;
        const line = menu.tx.lineId ? state.get("line", menu.tx.lineId) : null;
        return {
          ...menu,
          line,
          lines: operationLines(state, menu.tx),
          groups: listGroupsOf(state),
          edit: (to: Id | null) => operationLineEdit(state, menu.tx, to),
        };
      },
      [id, hide],
    ),
  );
  if (!view || open === null) return null;
  const { tx, line, lines, groups } = view;
  const title = operationTitle(tx, line?.name ?? null);
  const about = `${title}, ${formatMoney(tx.amount)}`;

  const run = (transaction: Transaction, action: Action) =>
    writes.run<"transaction.activity">({
      type: "transaction.activity",
      transaction,
      action,
    });
  const refused = (error: unknown) => {
    haptic("reject");
    snackbar.show({ message: reason(error) });
  };
  const write = (action: Action, message: string) => {
    onClose();
    settle(run(tx, action), {
      failed: refused,
      done: ({ result }) => {
        haptic("confirm");
        snackbar.show({
          message,
          action: {
            label: C.undo,
            onPress: () =>
              settle(run(result.transaction, result.undo), {
                failed: refused,
              }),
          },
        });
      },
    });
  };
  const changeLine = (to: Line | null) =>
    write(
      view.edit(to?.id ?? null),
      tx.type !== "expense"
        ? C.editor.saved
        : to
          ? filedIn(to.name)
          : C.editor.unplannedExpense,
    );
  const choose = (item: OperationMenuItem) => {
    switch (item.kind) {
      case "repeat":
        write({ kind: "repeat" }, repeatedToday(title, formatMoney(tx.amount)));
        break;
      case "refund":
        onClose();
        openRefund(id);
        break;
      case "changeLine":
        show("line");
        break;
      case "split":
        show("split");
        break;
      case "see":
      case "correct":
        onClose();
        openTarget(item.target);
        break;
      default:
        onClose();
        onDelete();
    }
  };
  const outside = tx.lineId ? [{ id: HORS_PLAN, name: C.unplanned }] : [];

  if (open === "split")
    return (
      <SplitSheet
        tx={tx}
        line={line}
        choices={[
          ...choicesOf(
            lines.filter((l) => l.kind === "spending"),
            groups,
          ),
          ...outside,
        ]}
        onClose={onClose}
        onSplit={(amount, to) => {
          const target = lines.find((l) => l.id === to) ?? null;
          write(
            { kind: "split", amount, lineId: target?.id ?? null },
            splitDone(formatMoney(amount), target?.name ?? null),
          );
        }}
      />
    );
  if (open === "line")
    return (
      <InfoSheet title={OPERATION_MENU_COPY.changeLine} cross onClose={onClose}>
        {(close) => (
          <View style={{ paddingHorizontal: space[4], gap: space[3] }}>
            <MoneyInText
              style={[textStyle("bodyLarge"), { color: pocket.pencil }]}
            >
              {about}
            </MoneyInText>
            <Choices
              items={[...choicesOf(lines, groups), ...outside]}
              onPick={(item) =>
                close(() =>
                  changeLine(lines.find((l) => l.id === item.id) ?? null),
                )
              }
            />
          </View>
        )}
      </InfoSheet>
    );
  return (
    <OverflowMenu
      open
      onClose={() => show(null)}
      anchor={anchor}
      groups={[
        view.items.map((item) => ({
          label: item.label,
          icon: ICONS[item.kind],
          danger: item.kind === "delete",
          onPress: () => choose(item),
        })),
      ]}
    />
  );
}
