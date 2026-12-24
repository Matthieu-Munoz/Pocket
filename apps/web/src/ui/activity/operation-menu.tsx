"use client";
// An operation's menu and what it opens, on any screen that lists operations
// (Activité's rows, Comptes' history, the check-in, the operation's own ⋮).
// Which items, their order and words: the shared `operationMenu`. Loaded on
// the first press (`use-operation-menu.tsx`): no page carries it.
import {
  type CommandInput,
  formatMoney,
  type Id,
  type Line,
  listGroupsOf,
  type OperationMenuItem,
  operationLineEdit,
  operationLines,
  operationMenu,
  operationTitle,
  type Transaction,
} from "@pocket/shared";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { useBundle } from "@/local/react";
import { addHref } from "@/ui/add/add-href";
import { rawCents } from "@/ui/add/amount";
import { AmountEntry, ObjectSheet } from "@/ui/objects";
import { SheetDraft } from "@/ui/objects/sheet";
import { SheetKeypad, useSheetAmount } from "@/ui/objects/sheet-keypad";
import { useStoreWriter } from "@/ui/plan/local-data";
import type { IconName } from "@/ui/system/icon-names";
import { Menu, type MenuHandle, type MenuItem } from "@/ui/system/menu";
import { useSnackbar } from "@/ui/system/snackbar";
import { targetHref } from "./action-links";
import { LineChoices } from "./line-choices";
import type { OperationMenuOptions } from "./use-operation-menu";

const ICONS: Record<OperationMenuItem["kind"], IconName> = {
  repeat: "add",
  refund: "undo",
  changeLine: "swap_horiz",
  split: "call_split",
  see: "arrow_forward",
  correct: "tune",
  delete: "delete",
};

type Action = Extract<CommandInput, { type: "transaction.activity" }>["action"];

/**
 * The items of operation `id`'s menu and the sheets they open: for a menu at
 * the pointer (`OperationMenu`) or a page's own ⋮.
 */
export function useOperationActions(
  id: Id,
  {
    hide,
    leave = (_id, proceed) => proceed(),
    onDelete,
    onWritten,
  }: OperationMenuOptions,
): { items: MenuItem[]; sheets: ReactNode } {
  const { run, state } = useStoreWriter();
  const snackbar = useSnackbar();
  const [sheet, setSheet] = useState<"line" | "split" | null>(null);
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const { raw, onRaw, entry, onKey } = useSheetAmount("");
  const view = useBundle(
    (s) => {
      const menu = operationMenu(s, id, { hide });
      if (!menu) return null;
      const line = menu.tx.lineId ? s.get("line", menu.tx.lineId) : null;
      return {
        ...menu,
        line,
        groups: listGroupsOf(s),
        lines: operationLines(s, menu.tx),
      };
    },
    [id, hide],
  );
  const tx = view?.tx;
  // What an open sheet shows while it slides away, its operation gone.
  const last = useRef(view);
  if (view) last.current = view;
  const shown = last.current;

  const write = async (from: Transaction, action: Action, message: string) => {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    const send = async (transaction: Transaction, next: Action) => {
      const result = await run<"transaction.activity">({
        type: "transaction.activity",
        transaction,
        action: next,
      });
      onWritten?.(result.transaction);
      return result;
    };
    try {
      const { transaction, undo } = await send(from, action);
      setSheet(null);
      snackbar.show(message, {
        label: "Annuler",
        onAction: () =>
          void send(transaction, undo).catch((error: unknown) =>
            snackbar.show(apiErrorMessage(error)),
          ),
      });
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };

  const remove = async (target: Transaction) => {
    try {
      await run<"transaction.delete">({
        type: "transaction.delete",
        id: target.id,
      });
      snackbar.show(
        target.type === "expense" ? "Dépense supprimée" : "Opération supprimée",
        {
          label: "Annuler",
          onAction: () =>
            void run<"transaction.restore">({
              type: "transaction.restore",
              id: target.id,
            }).catch((error: unknown) => snackbar.show(apiErrorMessage(error))),
        },
      );
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    }
  };

  const items = (view?.items ?? []).map((item): MenuItem => {
    const base = {
      label: item.label,
      icon: ICONS[item.kind],
      destructive: item.kind === "delete",
    };
    if (!tx || !view) return base;
    switch (item.kind) {
      case "repeat":
        return {
          ...base,
          onSelect: () =>
            leave(
              id,
              () =>
                void write(
                  tx,
                  { kind: "repeat" },
                  `${operationTitle(tx, view.line?.name ?? null)}, ${formatMoney(tx.amount)} aujourd’hui`,
                ),
            ),
        };
      case "refund":
        return { ...base, href: addHref({ refund: id }) };
      case "changeLine":
        return { ...base, onSelect: () => leave(id, () => setSheet("line")) };
      case "split":
        return {
          ...base,
          onSelect: () =>
            leave(id, () => {
              onRaw("");
              setSheet("split");
            }),
        };
      case "see":
      case "correct":
        return { ...base, href: targetHref(item.target) };
      default:
        return {
          ...base,
          onSelect: () =>
            leave(id, () => void (onDelete ? onDelete(tx) : remove(tx))),
        };
    }
  });

  const cents = rawCents(raw);
  const ready =
    shown !== null && cents !== null && cents > 0 && cents < shown.tx.amount;
  const changeLine = (to: Line | null) => {
    if (!tx) return;
    void write(
      tx,
      operationLineEdit(state(), tx, to?.id ?? null),
      tx.type !== "expense"
        ? "Modification enregistrée"
        : to
          ? `Dépense rangée dans ${to.name}`
          : "Dépense hors plan",
    );
  };
  const splitTo = (to: Line | null) => {
    if (!tx || !ready || cents === null) return;
    void write(
      tx,
      { kind: "split", amount: cents, lineId: to?.id ?? null },
      `${formatMoney(cents)} ${to ? `dans ${to.name}` : "hors plan"}`,
    );
  };
  const sheets = shown ? (
    <>
      <ObjectSheet
        open={sheet === "line" && view !== null}
        onClose={() => setSheet(null)}
        title="Changer de ligne"
      >
        <p>
          {operationTitle(shown.tx, shown.line?.name ?? null)},{" "}
          {formatMoney(shown.tx.amount)}
        </p>
        <LineChoices
          lines={shown.lines}
          groups={shown.groups}
          outside={shown.tx.lineId !== null}
          disabled={busy}
          choose={changeLine}
        />
      </ObjectSheet>
      <ObjectSheet
        open={sheet === "split" && view !== null}
        onClose={() => setSheet(null)}
        title="Séparer une partie"
      >
        <SheetDraft
          typed={
            sheet === "split" && !busy && (raw !== "" || entry.refused !== null)
          }
        />
        <AmountEntry {...entry} ink />
        <p className="my-3">
          {ready && cents !== null
            ? `${formatMoney(shown.tx.amount - cents)} restent ${shown.line ? `dans ${shown.line.name}` : "hors plan"}.`
            : `Moins de ${formatMoney(shown.tx.amount)} à placer sur une autre ligne.`}
        </p>
        <LineChoices
          lines={shown.lines.filter((l) => l.kind === "spending")}
          groups={shown.groups}
          outside={shown.tx.lineId !== null}
          disabled={!ready || busy}
          choose={splitTo}
        />
        <SheetKeypad onKey={onKey} />
      </ObjectSheet>
    </>
  ) : null;
  return { items, sheets };
}

/** The menu at the pointer: `ask` names the operation and where. */
export function OperationMenu({
  ask,
  options,
}: {
  ask: {
    id: Id;
    at: { clientX: number; clientY: number; currentTarget: HTMLElement };
  };
  options: OperationMenuOptions;
}) {
  const menu = useRef<MenuHandle>(null);
  const { items, sheets } = useOperationActions(ask.id, options);
  useEffect(() => menu.current?.openAt(ask.at), [ask]);
  return (
    <>
      <Menu contextOnly ref={menu} label="Plus d’actions" items={items} />
      {sheets}
    </>
  );
}
