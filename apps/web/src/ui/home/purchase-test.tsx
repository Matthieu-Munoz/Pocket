"use client";

import {
  addedToPlanMessage,
  addMonths,
  boughtMessage,
  HOME_COPY,
  type Id,
  type Line,
  type MonthInput,
  monthInputFor,
  newId,
  OBJECTS_COPY,
  type PurchaseWhen,
} from "@pocket/shared";
import { useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import {
  ObjectSheet,
  type PurchaseTest as Purchase,
  PurchaseSheet,
} from "@/ui/objects";
import {
  INSTALMENT_PANE_TITLE,
  InstalmentDialog,
} from "@/ui/plan/instalment-dialog";
import { LineEditor } from "@/ui/plan/line-editor";
import { emptyLineForm, type LineForm } from "@/ui/plan/line-form";
import { useLoadedBundle, useLocalToday, useRun } from "@/ui/plan/local-data";
import { NEW_LINE } from "@/ui/plan/plan-copy";
import { useOwnApi } from "@/ui/pocket/own-change";
import { Dialog } from "@/ui/system/dialog";
import { useSnackbar } from "@/ui/system/snackbar";
import { type HomeMonth, homeData } from "./home-data";
import { useSheet } from "./home-sheets";

/** The month Home shows, read as Add is held: `null` on any other screen. */
function shownMonth(): string | null {
  const { pathname, search } = window.location;
  return pathname === "/" ? new URLSearchParams(search).get("month") : null;
}

/**
 * The line _Ajouter au plan_ fills in: once, in the month it was tested for.
 * Its name is left to give, and its group to check: the first one that holds
 * such lines.
 */
export function purchaseLine(
  data: Pick<HomeMonth, "groups" | "lines" | "current" | "defaultAccountId">,
  { amount, when }: Purchase,
): LineForm {
  const spending = data.lines.filter(
    (l) => l.kind === "spending" && l.archivedAt === null,
  );
  const group =
    data.groups.find((g) => spending.some((l) => l.groupId === g.id)) ??
    data.groups[0];
  const month = when === "next" ? addMonths(data.current, 1) : data.current;
  return {
    ...emptyLineForm({
      groupId: group?.id ?? "",
      kind: "spending",
      startMonth: month,
      defaultAccountId: data.defaultAccountId,
    }),
    amount,
    frequency: "once",
  };
}

/**
 * _Tester un achat_ from any screen: the sheet, then what it leads to. Its
 * figures are today's month's, read from the store while one of them is open.
 */
export function PurchaseTest({ opening }: { opening: number }) {
  const today = useLocalToday();
  const api = useOwnApi();
  const run = useRun();
  const snackbar = useSnackbar();
  const test = useSheet<PurchaseWhen>();
  const line = useSheet<LineForm>();
  const instalment = useSheet<Purchase>();
  const using = test.open || line.open || instalment.open;

  // Home's month, and the month input Plan's locked editors preview with.
  const live = useLoadedBundle(
    (state) => {
      if (!using) return null;
      const home = homeData(state, { today });
      return home.kind === "month"
        ? { ...home, input: monthInputFor(state, home.current) }
        : home;
    },
    [using, today],
  );
  // A sheet on its way out keeps what it shows.
  const [kept, setKept] = useState<(HomeMonth & { input: MonthInput }) | null>(
    null,
  );
  if (live?.kind === "month" && live !== kept) setKept(live);
  const data = live?.kind === "month" ? live : kept;

  // Each opening once: its effects run again when the app's screens are shown
  // after a page outside them.
  const { show } = test;
  const opened = useRef(0);
  useEffect(() => {
    if (opened.current === opening) return;
    opened.current = opening;
    show("now");
  }, [opening, show]);

  if (!data) return null;
  const next = addMonths(data.current, 1);
  /** What _C’est déjà acheté_ is logged on: without one it isn't offered. */
  const accountId = data.defaultAccountId ?? data.payers[0]?.id ?? null;

  const say = (error: unknown) => snackbar.show(apiErrorMessage(error));
  // The month it was saved for: the form may have changed it.
  const added = (saved: Line) =>
    snackbar.show(addedToPlanMessage(saved.startMonth, data.current), {
      label: HOME_COPY.undo,
      onAction: () => {
        run({ type: "line.delete", id: saved.id }).catch(say);
      },
    });
  const bought = async ({ amount }: Purchase, accountId: Id) => {
    // Closed as it is pressed: a second press finds nothing to log.
    if (!test.close()) return;
    const id = newId();
    try {
      await api.transactionsUpsert({
        params: { id },
        body: {
          type: "expense",
          amount,
          date: today,
          accountId,
          countsFor: null,
          potId: null,
          toAccountId: null,
          toPotId: null,
          lineId: null,
          description: null,
          name: null,
          emoji: null,
          paidFromPotId: null,
          tags: [],
        },
      });
      snackbar.show(boughtMessage(amount), {
        label: HOME_COPY.undo,
        onAction: () => {
          api.transactionsDelete({ params: { id } }).catch(say);
        },
      });
    } catch (error) {
      say(error);
    }
  };

  return (
    <>
      <ObjectSheet
        open={test.open}
        onClose={test.close}
        title={OBJECTS_COPY.test}
      >
        {test.shown ? (
          <PurchaseSheet
            key={test.round}
            input={data.objects.purchase}
            when={shownMonth() === next ? "next" : "now"}
            onAdd={(purchase) => {
              if (!test.close()) return;
              if (purchase.when === "three") instalment.show(purchase);
              else line.show(purchaseLine(data, purchase));
            }}
            onBought={
              accountId === null
                ? undefined
                : (purchase) => void bought(purchase, accountId)
            }
          />
        ) : null}
      </ObjectSheet>
      <Dialog open={line.open} onClose={line.close} title={NEW_LINE} form>
        {line.open && line.shown ? (
          <LineEditor
            key={line.round}
            input={data.input}
            today={today}
            hosted
            initial={line.shown}
            groups={data.groups}
            accounts={data.allAccounts}
            pots={data.pots}
            current={data.current}
            autoFocus
            onClose={line.close}
            onSaved={(saved) => {
              line.close();
              added(saved);
            }}
          />
        ) : null}
      </Dialog>
      <Dialog
        open={instalment.open}
        onClose={instalment.close}
        title={INSTALMENT_PANE_TITLE}
        form
      >
        {instalment.open && instalment.shown ? (
          <InstalmentDialog
            key={instalment.round}
            input={data.input}
            today={today}
            hosted
            current={data.current}
            groups={data.groups}
            accounts={data.allAccounts}
            defaultAccountId={data.defaultAccountId}
            prefill={{
              total: instalment.shown.amount,
              count: 3,
              dueDay: Number(today.slice(8)),
            }}
            onClose={instalment.close}
            onSaved={(saved) => {
              instalment.close();
              added(saved);
            }}
          />
        ) : null}
      </Dialog>
    </>
  );
}
