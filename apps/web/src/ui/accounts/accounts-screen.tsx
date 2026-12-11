"use client";

import {
  ACCOUNTS_COPY,
  type AccountWithBalance,
  type Cents,
  type Id,
  newId,
  type PendingTransfer,
  type Transaction,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import { type ReactNode, useId, useMemo, useState, useTransition } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import type { ActivityWorld } from "@/ui/activity/rows";
import { TitleHeader } from "@/ui/bars/month-header";
import { refreshPendingBadge, showPendingBadge } from "@/ui/bars/pending-badge";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { useSnackbar } from "@/ui/system/snackbar";
import {
  type AccountsData,
  accountDetail,
  comptesView,
  loanDetail,
  PENDING_ANCHOR,
  type PendingItem,
  potDetail,
  type Selection,
} from "./accounts-view";
import {
  AccountDetailPane,
  type DetailContext,
  LoanDetailPane,
  PotDetailPane,
} from "./details";
import {
  AccountDialog,
  type AccountSheet,
  ArchivedDialog,
  CorrectDialog,
  PotDialog,
} from "./dialogs";
import { AccountRow, InstalmentRow, LoanRow, PotRow, PotTile } from "./parts";
import { PendingDialog, PendingRow } from "./pending";

/** The row turns ink, then collapses (06-motion-haptics § Other changes). */
const INK_HOLD_MS = 300;

const reducedMotion = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

type RowState = "done" | "gone";

const without = <T,>(record: Record<string, T>, key: string) => {
  const { [key]: _, ...rest } = record;
  return rest;
};

function SectionHeading({
  id,
  children,
  count,
}: {
  id: string;
  children: ReactNode;
  /** A plain number at the heading's end (_Virements à faire_); the list says it to screen readers. */
  count?: number;
}) {
  const heading = (
    <h2 id={id} className="px-1 pt-6 pb-2 text-title-medium text-on-surface">
      {children}
    </h2>
  );
  if (count === undefined) return heading;
  return (
    <div className="flex items-baseline justify-between gap-3">
      {heading}
      <span
        aria-hidden
        className="px-1 text-body-small text-on-surface-variant"
      >
        {count}
      </span>
    </div>
  );
}

/**
 * Comptes (accounts.md): _Virements à faire_ (only when any), _Comptes_,
 * _Poches_, _Prêts_; from large, list-detail with the selected account, pot
 * or loan in the right pane (pots as 72px rows there), below large the
 * detail as a page. Offline, read-only: every write is disabled.
 */
export function AccountsScreen({
  data,
  selection,
  history,
}: {
  data: AccountsData;
  selection: Selection;
  history: readonly Transaction[];
}) {
  const router = useRouter();
  const snackbar = useSnackbar();
  const [, startTransition] = useTransition();
  const ids = useId();
  const headingId = `${ids}-detail`;

  // ---- pending transfers: C’est fait, edit, delete, each with undo ----
  const [rowStates, setRowStates] = useState<Record<string, RowState>>({});
  const [opened, setOpened] = useState<PendingItem | null>(null);
  const view = useMemo(() => comptesView(data), [data]);

  const refresh = () => {
    startTransition(() => router.refresh());
    void refreshPendingBadge();
  };
  const stillPending = (gone: string): PendingTransfer[] =>
    data.pending.filter((p) => p.id !== gone && rowStates[p.id] !== "gone");

  const restoreRow = (id: string) =>
    setRowStates((states) => without(states, id));

  const markDone = async (item: PendingItem) => {
    const id = item.transfer.id;
    setRowStates((s) => ({ ...s, [id]: "done" }));
    const transactionId = newId();
    try {
      await api.transfersDone({
        params: { id },
        body: { date: data.today, transactionId },
      });
    } catch (error) {
      restoreRow(id);
      snackbar.show(apiErrorMessage(error));
      return;
    }
    showPendingBadge(stillPending(id));
    setTimeout(
      () => setRowStates((s) => ({ ...s, [id]: "gone" })),
      reducedMotion() ? 0 : INK_HOLD_MS,
    );
    snackbar.show(item.view.doneMessage, {
      label: "Annuler",
      // Undoing _C’est fait_ deletes its transfer: the row reopens.
      onAction: async () => {
        try {
          await api.transactionsDelete({ params: { id: transactionId } });
          restoreRow(id);
          refresh();
        } catch (error) {
          snackbar.show(apiErrorMessage(error));
        }
      },
    });
    refresh();
  };

  const savePending = async (amount: Cents): Promise<string | null> => {
    if (!opened) return null;
    try {
      await api.transfersUpdate({
        params: { id: opened.transfer.id },
        body: { amount },
      });
    } catch (error) {
      return apiErrorMessage(error);
    }
    setOpened(null);
    refresh();
    return null;
  };

  /**
   * The detail's _Supprimer_ and the row's _Ignorer_ (round 2, item 9) are
   * the same delete, each with its snackbar; _Annuler_ restores the row.
   */
  const deletePending = async (item: PendingItem, message: string) => {
    const id = item.transfer.id;
    try {
      await api.transfersDelete({ params: { id } });
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
      return;
    }
    setOpened(null);
    setRowStates((s) => ({ ...s, [id]: "gone" }));
    showPendingBadge(stillPending(id));
    snackbar.show(message, {
      label: "Annuler",
      onAction: async () => {
        try {
          await api.transfersRestore({ params: { id } });
          restoreRow(id);
          refresh();
        } catch (error) {
          snackbar.show(apiErrorMessage(error));
        }
      },
    });
    refresh();
  };

  const pendingRows = (items: readonly PendingItem[]) => (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <PendingRow
          key={item.transfer.id}
          item={item}
          state={rowStates[item.transfer.id] ?? "idle"}
          onDone={() => void markDone(item)}
          onIgnore={() => void deletePending(item, item.view.ignoredMessage)}
          onOpen={() => setOpened(item)}
        />
      ))}
    </ul>
  );
  // Rows collapse while the server data catches up; the section goes once empty.
  const livePending = view.pending.filter(
    (p) => rowStates[p.transfer.id] !== "gone",
  );

  // ---- dialogs ----
  const [correcting, setCorrecting] = useState<AccountWithBalance | null>(null);
  const [accountSheet, setAccountSheet] = useState<AccountSheet | null>(null);
  const [potSheet, setPotSheet] = useState<{
    pot: AccountsData["pots"][number] | null;
    accountId?: Id;
  } | null>(null);
  const [archivedOpen, setArchivedOpen] = useState(false);

  const archive = async (account: AccountWithBalance) => {
    try {
      await api.accountsArchive({ params: { id: account.id } });
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
      return;
    }
    snackbar.show(ACCOUNTS_COPY.accountArchived, {
      label: "Annuler",
      onAction: async () => {
        try {
          await api.accountsUnarchive({ params: { id: account.id } });
          refresh();
        } catch (error) {
          snackbar.show(apiErrorMessage(error));
        }
      },
    });
    startTransition(() => router.push("/accounts"));
    void refreshPendingBadge();
  };

  /** An account row's menu (pocket-components § Account row): the detail's actions. */
  const rowMenu = (account: AccountWithBalance): MenuItem[] => [
    {
      label: ACCOUNTS_COPY.correct.title,
      icon: "account_balance_wallet",
      writes: true,
      onSelect: () => setCorrecting(account),
    },
    {
      label: ACCOUNTS_COPY.archive,
      icon: "archive",
      writes: true,
      onSelect: () => void archive(account),
    },
  ];

  // ---- header ----
  const addItems: MenuItem[] = [
    {
      label: "Compte",
      icon: "account_balance",
      writes: true,
      onSelect: () => setAccountSheet({ mode: "new", loan: false }),
    },
    ...(view.canCreatePot
      ? [
          {
            label: "Poche",
            icon: "savings" as const,
            writes: true,
            onSelect: () => setPotSheet({ pot: null }),
          },
        ]
      : []),
    {
      label: "Prêt",
      icon: "request_quote",
      writes: true,
      onSelect: () => setAccountSheet({ mode: "new", loan: true }),
    },
  ];
  const moreItems: MenuItem[] = [
    ...(view.archived.length > 0
      ? [
          {
            label: ACCOUNTS_COPY.sections.archived,
            icon: "archive" as const,
            onSelect: () => setArchivedOpen(true),
          },
        ]
      : []),
    ...(view.hasLoans
      ? []
      : [
          {
            label: ACCOUNTS_COPY.addLoan,
            icon: "request_quote" as const,
            writes: true,
            onSelect: () => setAccountSheet({ mode: "new", loan: true }),
          },
        ]),
  ];

  // ---- the detail ----
  const hasDetail = selection !== null;
  const selectedId = selection?.id ?? null;
  const world: ActivityWorld = useMemo(
    () => ({
      today: data.today,
      rules: data.rules,
      lines: data.lines,
      groups: data.groups,
      accounts: data.accounts,
      pots: data.pots,
      defaultAccountId: data.defaultAccountId,
    }),
    [data],
  );
  const ctx: DetailContext = {
    headingId,
    world,
    history,
    leftovers: data.leftovers,
    onBack: () => startTransition(() => router.push("/accounts")),
  };

  let detail: ReactNode = null;
  if (selection?.kind === "account") {
    const d = accountDetail(data, selection.id);
    if (d)
      detail = (
        <AccountDetailPane
          detail={d}
          ctx={ctx}
          onCorrect={() => setCorrecting(d.item.account)}
          onEdit={() =>
            setAccountSheet({ mode: "edit", account: d.item.account })
          }
          onArchive={() => void archive(d.item.account)}
        />
      );
  } else if (selection?.kind === "pot") {
    const d = potDetail(data, selection.id);
    const pending = d?.pending.filter(
      (p) => rowStates[p.transfer.id] !== "gone",
    );
    if (d)
      detail = (
        <PotDetailPane
          detail={d}
          ctx={ctx}
          pending={
            pending && pending.length > 0 ? (
              <div className="mt-6">{pendingRows(pending)}</div>
            ) : null
          }
          onEdit={() => setPotSheet({ pot: d.item.pot })}
        />
      );
  } else if (selection?.kind === "loan") {
    const d = loanDetail(data, selection.id);
    if (d)
      detail = (
        <LoanDetailPane
          detail={d}
          ctx={ctx}
          onCorrect={() => setCorrecting(d.item.loan)}
          onEdit={() => setAccountSheet({ mode: "edit", account: d.item.loan })}
        />
      );
  }

  const pendingId = `${ids}-pending`;
  const accountsId = `${ids}-accounts`;
  const potsId = `${ids}-pots`;
  const loansId = `${ids}-loans`;

  return (
    <div
      className={cx(
        "mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8",
        hasDetail && "large:max-w-360",
      )}
    >
      {hasDetail ? (
        // Below large the detail is the page: its title is an h2 under this one.
        <h1 className="sr-only large:hidden">{ACCOUNTS_COPY.title}</h1>
      ) : null}
      <div className={cx(hasDetail && "max-large:hidden")}>
        <TitleHeader
          title={ACCOUNTS_COPY.title}
          subtitle={ACCOUNTS_COPY.balancesAsOf(data.today)}
          actions={
            <>
              {/* _+ Ajouter ▾_ (accounts.md § Web layout): named by its
                  words, unlike the sidebar's _Ajouter une dépense_. */}
              <Menu items={addItems} icon="add" text="Ajouter" />
              {moreItems.length > 0 ? <Menu items={moreItems} /> : null}
            </>
          }
        />
      </div>

      <div className={cx(hasDetail && "large:flex large:gap-8")}>
        <div
          className={cx(
            "flex flex-col pb-16",
            hasDetail && "max-large:hidden large:w-120 large:shrink-0",
          )}
        >
          {livePending.length > 0 ? (
            <section
              id={PENDING_ANCHOR}
              aria-labelledby={pendingId}
              className="scroll-mt-4"
            >
              <SectionHeading id={pendingId} count={livePending.length}>
                {ACCOUNTS_COPY.sections.pending}
              </SectionHeading>
              {pendingRows(view.pending)}
            </section>
          ) : null}

          <section aria-labelledby={accountsId}>
            <SectionHeading id={accountsId}>
              {ACCOUNTS_COPY.sections.accounts}
            </SectionHeading>
            <ul className="flex flex-col">
              {view.accounts.map((item) => (
                <li key={item.account.id}>
                  <AccountRow
                    item={item}
                    selected={item.account.id === selectedId}
                    menu={rowMenu(item.account)}
                  />
                </li>
              ))}
            </ul>
            <Button
              variant="text"
              icon="add"
              writes
              aria-haspopup="dialog"
              className="mt-1 self-start"
              onClick={() => setAccountSheet({ mode: "new", loan: false })}
            >
              {ACCOUNTS_COPY.addAccount}
            </Button>
          </section>

          <section aria-labelledby={potsId}>
            <SectionHeading id={potsId}>
              {ACCOUNTS_COPY.sections.pots}
            </SectionHeading>
            {view.pots.length === 0 ? (
              // No pots (accounts.md § States): the two sentences under
              // _Poches_, then the text button.
              <div className="flex flex-col items-start gap-1 px-1">
                <p className="text-body-large text-on-surface">
                  {ACCOUNTS_COPY.noPotsTitle}
                </p>
                <p className="text-body-medium text-on-surface-variant">
                  {ACCOUNTS_COPY.noPotsText}
                </p>
                {view.canCreatePot ? (
                  <Button
                    variant="text"
                    icon="add"
                    writes
                    aria-haspopup="dialog"
                    className="-ms-3 mt-1"
                    onClick={() => setPotSheet({ pot: null })}
                  >
                    {ACCOUNTS_COPY.createPot}
                  </Button>
                ) : null}
              </div>
            ) : (
              <>
                {/* Tiles wherever the list is full width; the list-detail
                    pane's pots are 72px rows. */}
                <ul
                  className={cx(
                    "flex flex-col gap-3",
                    hasDetail && "large:hidden",
                  )}
                >
                  {view.pots.map((item) => (
                    <li key={item.pot.id}>
                      <PotTile item={item} />
                    </li>
                  ))}
                </ul>
                {hasDetail ? (
                  <ul className="hidden flex-col large:flex">
                    {view.pots.map((item) => (
                      <li key={item.pot.id}>
                        <PotRow
                          item={item}
                          selected={item.pot.id === selectedId}
                        />
                      </li>
                    ))}
                  </ul>
                ) : null}
                {view.canCreatePot ? (
                  <Button
                    variant="text"
                    icon="add"
                    writes
                    aria-haspopup="dialog"
                    className="mt-1 self-start"
                    onClick={() => setPotSheet({ pot: null })}
                  >
                    {ACCOUNTS_COPY.createPot}
                  </Button>
                ) : null}
              </>
            )}
          </section>

          {view.loans.length > 0 || view.instalments.length > 0 ? (
            <section aria-labelledby={loansId}>
              <SectionHeading id={loansId}>
                {ACCOUNTS_COPY.sections.loans}
              </SectionHeading>
              <ul className="flex flex-col">
                {view.loans.map((item) => (
                  <li key={item.loan.id}>
                    <LoanRow
                      item={item}
                      selected={item.loan.id === selectedId}
                    />
                  </li>
                ))}
                {view.instalments.map((item) => (
                  <li key={item.line.id}>
                    <InstalmentRow item={item} />
                  </li>
                ))}
              </ul>
              {view.hasLoans ? (
                <Button
                  variant="text"
                  icon="add"
                  writes
                  aria-haspopup="dialog"
                  className="mt-1 self-start"
                  onClick={() => setAccountSheet({ mode: "new", loan: true })}
                >
                  {ACCOUNTS_COPY.addLoan}
                </Button>
              ) : null}
            </section>
          ) : null}
        </div>

        {hasDetail ? (
          <article
            aria-labelledby={headingId}
            className="min-w-0 flex-1 pb-16 large:min-w-100 large:border-s large:border-divider large:ps-8"
          >
            {detail}
          </article>
        ) : null}
      </div>

      <PendingDialog
        item={opened}
        onClose={() => setOpened(null)}
        onSave={savePending}
        onDelete={() =>
          opened && void deletePending(opened, opened.view.deletedMessage)
        }
      />
      <CorrectDialog account={correcting} onClose={() => setCorrecting(null)} />
      <AccountDialog
        sheet={accountSheet}
        data={data}
        onClose={() => setAccountSheet(null)}
      />
      <PotDialog
        sheet={potSheet}
        data={data}
        onClose={() => setPotSheet(null)}
      />
      <ArchivedDialog
        open={archivedOpen}
        accounts={view.archived.map((a) => a.account)}
        onClose={() => setArchivedOpen(false)}
      />
    </div>
  );
}
