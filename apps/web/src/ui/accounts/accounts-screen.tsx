"use client";

import {
  ACCOUNTS_COPY,
  type AccountWithBalance,
  type Cents,
  type Id,
  type Transaction,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useState,
  useTransition,
} from "react";
import { apiErrorMessage } from "@/lib/api";
import type { ActivityWorld } from "@/ui/activity/rows";
import { TitleHeader } from "@/ui/bars/month-header";
import { showPendingBadge } from "@/ui/bars/pending-badge";
import { useRun } from "@/ui/plan/local-data";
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
import { archivedList } from "./archived";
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
import {
  AccountRow,
  InstalmentRow,
  LoanRow,
  NestedPots,
  NoPots,
} from "./parts";
import { PendingDialog, PendingRow, usePendingActions } from "./pending";
import { StarButton } from "./star-button";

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
 * Comptes (accounts.md): _Virements à faire_ (only when any), _Comptes_
 * with each account's pots nested under it and closed by _Non attribué_
 * (A1), _Prêts_; from large, list-detail with the selected account, pot or
 * loan in the right pane (the same rows in both states), below large the
 * detail as a page. Every write works offline (the local store).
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
  const run = useRun();
  const snackbar = useSnackbar();
  const [, startTransition] = useTransition();
  const ids = useId();
  const headingId = `${ids}-detail`;

  // ---- pending transfers: C’est fait, edit, delete, each with undo ----
  const [opened, setOpened] = useState<PendingItem | null>(null);
  const view = useMemo(() => comptesView(data), [data]);
  const {
    rows: displayedPending,
    states: rowStates,
    done: markDone,
    remove,
  } = usePendingActions({
    today: data.today,
    pending: data.pending,
    items: view.pending,
  });

  // The shell's badge counts the store's transfers to make, after its own
  // read on each navigation (a later count wins).
  useEffect(() => {
    const timer = setTimeout(() => showPendingBadge(data.pending), 0);
    return () => clearTimeout(timer);
  }, [data.pending]);

  const savePending = async (amount: Cents): Promise<string | null> => {
    if (!opened) return null;
    try {
      await run({
        type: "transfer.update",
        id: opened.transfer.id,
        body: { amount },
      });
    } catch (error) {
      return apiErrorMessage(error);
    }
    setOpened(null);
    return null;
  };

  /**
   * The detail's _Supprimer_ and the row's _Ignorer_ (round 2, item 9) are
   * the same delete, each with its snackbar; _Annuler_ restores the row.
   */
  const deletePending = async (item: PendingItem, message: string) => {
    if (await remove(item, message)) setOpened(null);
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
  const livePending = displayedPending.filter(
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

  const star = (account: AccountWithBalance) => async (starred: boolean) => {
    try {
      await run({ type: "account.star", id: account.id, body: { starred } });
      return true;
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
      return false;
    }
  };

  const archive = async (account: AccountWithBalance) => {
    try {
      await run({ type: "account.archive", id: account.id });
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
      return;
    }
    snackbar.show(ACCOUNTS_COPY.accountArchived, {
      label: "Annuler",
      onAction: async () => {
        try {
          await run({ type: "account.unarchive", id: account.id });
        } catch (error) {
          snackbar.show(apiErrorMessage(error));
        }
      },
    });
    startTransition(() => router.push("/accounts"));
  };

  /** An account row's menu (pocket-components § Account row): the detail's actions. */
  const rowMenu = (account: AccountWithBalance): MenuItem[] => [
    {
      label: ACCOUNTS_COPY.correct.title,
      icon: "account_balance_wallet",
      onSelect: () => setCorrecting(account),
    },
    {
      label: ACCOUNTS_COPY.archive,
      icon: "archive",
      onSelect: () => void archive(account),
    },
  ];

  // ---- header ----
  const addItems: MenuItem[] = [
    {
      label: "Compte",
      icon: "account_balance",
      onSelect: () => setAccountSheet({ mode: "new", loan: false }),
    },
    ...(view.canCreatePot
      ? [
          {
            label: "Poche",
            icon: "savings" as const,
            onSelect: () => setPotSheet({ pot: null }),
          },
        ]
      : []),
    {
      label: "Prêt",
      icon: "request_quote",
      onSelect: () => setAccountSheet({ mode: "new", loan: true }),
    },
  ];
  const moreItems: MenuItem[] = [
    ...(archivedList(data).length > 0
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
          star={
            <StarButton
              key={d.item.account.id}
              name={d.item.account.name}
              starred={d.item.account.starred}
              main={d.item.account.id === data.defaultAccountId}
              onChange={star(d.item.account)}
            />
          }
        />
      );
  } else if (selection?.kind === "pot") {
    const d = potDetail(data, selection.id);
    if (d)
      detail = (
        <PotDetailPane
          detail={d}
          ctx={ctx}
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
  const loansId = `${ids}-loans`;

  const createPot = (className: string) => (
    <Button
      variant="text"
      tone="muted"
      icon="add"
      aria-haspopup="dialog"
      className={className}
      onClick={() => setPotSheet({ pot: null })}
    >
      {ACCOUNTS_COPY.createPot}
    </Button>
  );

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
              {pendingRows(displayedPending)}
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
                    star={
                      <StarButton
                        name={item.account.name}
                        starred={item.account.starred}
                        main={item.account.id === data.defaultAccountId}
                        onChange={star(item.account)}
                      />
                    }
                  />
                  {item.pots.length > 0 ? (
                    <NestedPots
                      pots={item.pots}
                      unassigned={item.unassigned}
                      selectedId={selectedId}
                    />
                  ) : null}
                  {view.emptyPotsUnder === item.account.id ? (
                    // No pots (accounts.md § States): under the savings
                    // account, where they would be.
                    <NoPots nested action={createPot("-ms-3 mt-1")} />
                  ) : null}
                </li>
              ))}
            </ul>
            <div className="mt-1 flex flex-col items-start">
              <Button
                variant="text"
                tone="muted"
                icon="add"
                aria-haspopup="dialog"
                onClick={() => setAccountSheet({ mode: "new", loan: false })}
              >
                {ACCOUNTS_COPY.addAccount}
              </Button>
              {view.hasPots && view.canCreatePot ? createPot("") : null}
            </div>
            {!view.hasPots && view.emptyPotsUnder === null ? (
              // No savings account to hold one: the empty state closes the list.
              <NoPots nested={false} action={null} />
            ) : null}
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
                  tone="muted"
                  icon="add"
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
        data={data}
        onClose={() => setArchivedOpen(false)}
      />
    </div>
  );
}
