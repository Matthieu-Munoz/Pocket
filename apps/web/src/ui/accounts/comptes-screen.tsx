"use client";
import {
  type ComptesPot,
  type ComptesSubject,
  type ComptesView,
  COMPTES_COPY as copy,
  formatMoney,
  type Id,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import {
  type MouseEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import type { ComptesRequest } from "@/app/(app)/accounts/comptes-request";
import { apiErrorMessage } from "@/lib/api";
import { TitleHeader } from "@/ui/bars/title-header";
import { SpendingBar } from "@/ui/objects/spending-bar";
import { useRun } from "@/ui/plan/local-data";
import { Button } from "@/ui/system/button";
import { Menu, type MenuHandle, type MenuItem } from "@/ui/system/menu";
import { useSnackbar } from "@/ui/system/snackbar";
import { useMedia } from "@/ui/system/use-compact";
import { useObjectTitle } from "@/ui/system/use-object-title";
import { loanHref } from "./account-href";
import type { AccountSheetRequest, SheetClose } from "./account-sheet";
import { PENDING_ANCHOR } from "./accounts-view";
import { ComptesDetail } from "./comptes-detail";
import { ComptesDialogs, type PotSheet } from "./comptes-dialogs";
import { ARCHIVES_HREF } from "./comptes-links";
import { useComptesReturn } from "./comptes-return";
import styles from "./comptes-screen.module.css";
import { ComptesSections } from "./comptes-sections";
import { ComptesSheets } from "./comptes-sheets";
import { useLatestState, useSaid } from "./comptes-write";
import type { AccountSheet } from "./dialogs";
import { usePendingSave } from "./pending-save";
import {
  type SubjectRun,
  subjectOf,
  subjectPage,
  subjectSections,
} from "./subject-menu";
import { useSubjectRemoval } from "./use-subject-removal";

export type ComptesPocketProps = {
  view: ComptesView;
  onSheet: (sheet: AccountSheetRequest, finish?: SheetClose) => void;
  onCreateAccount: () => void;
  onPending: ReturnType<typeof usePendingSave>;
  /** _Créer_, on the discovery slip: the new pot's form. */
  onCreatePot: () => void;
};
type Props = {
  request: ComptesRequest;
  /** The address asks for _Comptes archivés_. */
  archives?: boolean;
  renderPocket: (props: ComptesPocketProps) => ReactNode;
  drawPot: (pot: ComptesPot, detail: boolean, trial?: string) => ReactNode;
};

/** A right click on a subject, held until its menu can open. */
type Pointed = {
  subject: ComptesSubject;
  at: { clientX: number; clientY: number; currentTarget: HTMLElement };
};

export function ComptesScreen({
  request,
  archives = false,
  renderPocket,
  drawPot,
}: Props) {
  const { state, page, loan, detail, missing, instead } = request;
  const { view, bundle } = page;
  // The list marks a selection only when the matching pane is visible.
  const paired = useMedia("(min-width:1200px)");
  const list = detail || paired ? view : { ...view, detail: null };
  const router = useRouter();
  const bar = useSnackbar();
  const run = useRun();
  const latest = useLatestState();
  const said = useSaid();
  const pending = usePendingSave();
  const headingId = useId();
  const [openLoan, setLoan] = useState(loan);
  const [adjusted, setAdjusted] = useState<{ id: Id; text: string } | null>(
    null,
  );
  const [sheet, setSheet] = useState<
    (AccountSheetRequest & { finish?: SheetClose }) | null
  >(null);
  const [account, setAccount] = useState<AccountSheet | null>(null);
  const [pot, setPot] = useState<PotSheet | null>(null);
  const [archived, setArchived] = useState(false);
  const [pointed, setPointed] = useState<Pointed | null>(null);
  const pointer = useRef<MenuHandle>(null);
  const writing = useRef(false);
  const leaving = useRef(false);

  /** Shown here once: it went while its page was open. */
  const seen = useRef(false);
  if (!missing) seen.current = true;
  const { today } = page.bundle;
  const to = instead?.kind;
  const toLoan = instead?.kind === "loan" ? instead.id : null;
  useEffect(() => {
    if (!missing || leaving.current || writing.current) return;
    leaving.current = true;
    if (toLoan) router.replace(loanHref(toLoan));
    else if (to === "archived" && !seen.current) router.replace(ARCHIVES_HREF);
    else {
      bar.show(missing);
      router.replace("/accounts");
    }
  }, [bar, missing, router, to, toLoan]);
  // Asked for by its address: an archived account's old one leads here.
  const [asked, setAsked] = useState(false);
  if (archives !== asked) {
    setAsked(archives);
    if (archives && view.archives) setArchived(true);
  }
  useEffect(() => {
    if (pointed) pointer.current?.openAt(pointed.at);
  }, [pointed]);
  const navigation = useComptesReturn(detail, headingId);
  const shownName =
    !detail || !view.detail || view.detail.kind === "gone"
      ? null
      : view.detail.kind === "pot"
        ? view.detail.pot.name
        : view.detail.account.name;
  useObjectTitle("Comptes", shownName);
  function openSheet(request: AccountSheetRequest, finish?: SheetClose) {
    setAdjusted(null);
    setSheet({ ...request, finish });
  }
  function edit({ kind, id }: ComptesSubject) {
    if (kind === "pot") {
      const pot = bundle.pots.find((p) => p.id === id && !p.archivedAt);
      if (pot) setPot({ pot });
    } else {
      const account = bundle.accounts.find((a) => a.id === id && !a.archivedAt);
      if (account) setAccount({ mode: "edit", account });
    }
  }
  const removal = useSubjectRemoval({
    writing,
    onRemoved: (id) => {
      if (id === openLoan) setLoan(null);
      const shown = view.detail;
      const open =
        shown?.kind === "pot"
          ? shown.pot.id
          : shown?.kind === "account"
            ? shown.account.id
            : null;
      if ((detail && open === id) || loan === id) {
        leaving.current = true;
        router.replace("/accounts");
      }
    },
  });
  /** One write at a time, its refusal said: whether it was made. */
  const act = async (write: () => Promise<void>) => {
    if (writing.current) return false;
    writing.current = true;
    try {
      await write();
      return true;
    } catch (e) {
      bar.show(apiErrorMessage(e));
      return false;
    } finally {
      writing.current = false;
    }
  };
  const onItem: SubjectRun = (subject, { action, blocked }) => {
    const { id } = subject;
    if (blocked) return bar.show(blocked);
    switch (action.kind) {
      case "correct":
        return openSheet({ kind: "correct", id });
      case "transfer":
      case "putIn":
      case "takeOut":
        return openSheet({ kind: "transfer", draft: action.draft });
      case "pending":
        return openSheet({ kind: "pending", id: action.id });
      case "createPot":
        return newPot(id);
      case "addPayment":
      case "edit":
        return edit(subject);
      case "archive":
      case "delete":
        return removal.ask(subject, action.kind);
      case "copyBalance":
        return void act(() => navigator.clipboard.writeText(action.text));
      case "move":
        return void act(async () => {
          for (const write of action.writes) await run(write);
        });
      case "visibility":
        return void act(async () => {
          const { detail } = subjectPage(latest(), today, subject).view;
          const shown = detail?.kind === "account" ? detail.visibility : null;
          if (!shown) return;
          await run(shown.command);
          said(shown.message, shown.undo);
        });
    }
  };
  const menuOf = (subject: ComptesSubject, from = page) =>
    subjectSections(state, today, subject, onItem, from);
  function onContextMenu(event: MouseEvent) {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    const found = subjectOf(state, event.target);
    if (!found) return;
    // The browser's own menu stays where there is nothing to offer.
    const { subject, row } = found;
    if (!subjectSections(state, today, subject, onItem).length) return;
    event.preventDefault();
    const { clientX, clientY } = event;
    setPointed({ subject, at: { clientX, clientY, currentTarget: row } });
  }
  const newAccount = () => setAccount({ mode: "new", loan: false });
  const newPot = (accountId?: Id) => setPot({ pot: null, accountId });
  const add: MenuItem[] = [
    { label: copy.newAccount, icon: "account_balance", onSelect: newAccount },
    { label: copy.newPot, icon: "savings", onSelect: () => newPot() },
    {
      label: copy.newLoan,
      icon: "account_balance",
      onSelect: () => setAccount({ mode: "new", loan: true }),
    },
  ];
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: every item is behind a ⋮ too
    <div
      ref={navigation.root}
      onClickCapture={navigation.remember}
      onContextMenu={onContextMenu}
      className={styles.page}
      data-detail={detail || undefined}
    >
      {detail ? <h1 className="sr-only large:hidden">{copy.title}</h1> : null}
      <div className={styles.head}>
        <TitleHeader
          title={copy.title}
          subtitle={view.subtitle}
          actions={<Menu items={add} icon="add" text={copy.add} />}
        />
      </div>
      <div className={styles.grid}>
        <div className={styles.list}>
          <div id={PENDING_ANCHOR} className={styles.anchor}>
            {renderPocket({
              view: list,
              onSheet: openSheet,
              onCreateAccount: newAccount,
              onPending: pending,
              onCreatePot: () => newPot(),
            })}
          </div>
          <ComptesSections
            view={list}
            openLoan={openLoan}
            focusLoan={loan}
            onToggleLoan={(id) => setLoan((open) => (open === id ? null : id))}
            onCreatePot={newPot}
            onSheet={openSheet}
            loanMenu={(id) => menuOf({ kind: "loan", id })}
            onKeepPayment={(keep) =>
              act(async () => {
                await run(keep.save);
                said(keep.saved, keep.undo);
              })
            }
            drawPot={(p) => drawPot(p, false)}
            renderBar={({ row, children, ...bar }) => (
              <SpendingBar bar={row.bar} {...bar}>
                {children}
              </SpendingBar>
            )}
          />
          {view.archives ? (
            <Button
              flush="start"
              variant="text"
              tone="muted"
              className="mt-4"
              aria-haspopup="dialog"
              onClick={() => setArchived(true)}
            >
              {copy.archived}
            </Button>
          ) : null}
        </div>
        {view.detail && view.detail.kind !== "gone" ? (
          <div ref={navigation.pane} className={styles.detail}>
            <ComptesDetail
              page={page}
              correction={
                sheet?.kind === "correct"
                  ? { id: sheet.id, editing: true, confirmed: null }
                  : adjusted
                    ? {
                        id: adjusted.id,
                        editing: false,
                        confirmed: adjusted.text,
                      }
                    : undefined
              }
              headingId={headingId}
              onSheet={openSheet}
              menu={menuOf(
                view.detail.kind === "pot"
                  ? { kind: "pot", id: view.detail.pot.id }
                  : { kind: "account", id: view.detail.account.id },
              )}
              onCreatePot={newPot}
              onBack={navigation.back}
              onCreateLine={(id) =>
                router.push(`/plan#line=new&kind=savings&pot=${id}`)
              }
              drawPot={(p, trial) => drawPot(p, true, trial)}
            />
          </div>
        ) : null}
      </div>
      <ComptesSheets
        sheet={sheet}
        corrected={(id, amount) =>
          setAdjusted({
            id,
            text: formatMoney(amount, { centsMode: "always" }),
          })
        }
        onClose={(saved) => {
          sheet?.finish?.(saved);
          setSheet(null);
        }}
        onPending={pending}
      />
      <ComptesDialogs
        account={account}
        pot={pot}
        archived={archived}
        archives={!!view.archives}
        data={bundle}
        onAccount={setAccount}
        onPot={setPot}
        onArchived={(leaving) => {
          // Closed by the row that was pressed, it says so again as it goes.
          if (!archived) return;
          setArchived(false);
          if (archives && !leaving) router.replace("/accounts");
        }}
      />
      {pointed ? (
        <Menu
          contextOnly
          ref={pointer}
          label={copy.actions}
          sections={subjectSections(state, today, pointed.subject, onItem)}
        />
      ) : null}
      {removal.dialog}
    </div>
  );
}
