"use client";
import {
  accountUndoCheck,
  archiveChoice,
  type ComptesPot,
  type ComptesSelection,
  type ComptesView,
  COMPTES_COPY as copy,
  formatMoney,
  type Id,
  type PotWithBalance,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { ComptesRequest } from "@/app/(app)/accounts/comptes-request";
import { apiErrorMessage } from "@/lib/api";
import { useLatestStore } from "@/lib/latest-store";
import { TitleHeader } from "@/ui/bars/month-header";
import { SpendingBar } from "@/ui/objects/spending-bar";
import { useDialogGuard } from "@/ui/plan/form-feedback";
import { useStoreWriter } from "@/ui/plan/local-data";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { useSnackbar } from "@/ui/system/snackbar";
import {
  type AccountSheetRequest,
  AccountSheets,
  usePendingSave,
} from "./account-sheet";
import type { PendingAction } from "./account-sheet-model";
import { PENDING_ANCHOR } from "./accounts-view";
import { ComptesDetail } from "./comptes-detail";
import { useComptesReturn } from "./comptes-return";
import styles from "./comptes-screen.module.css";
import { ComptesSections } from "./comptes-sections";
import { useRequiredWrite } from "./comptes-write";
import {
  AccountDialog,
  type AccountSheet,
  ArchivedDialog,
  PotDialog,
} from "./dialogs";

type SheetClose = (saved?: PendingAction) => void;

export type ComptesPocketProps = {
  view: ComptesView;
  onSheet: (sheet: AccountSheetRequest, finish?: SheetClose) => void;
  onCreateAccount: () => void;
  onPending: ReturnType<typeof usePendingSave>;
};
type Props = {
  request: ComptesRequest;
  renderPocket: (props: ComptesPocketProps) => ReactNode;
  drawPot: (pot: ComptesPot, detail: boolean) => ReactNode;
};

type Archive = NonNullable<ReturnType<typeof archiveChoice>>;

const wide = () => window.matchMedia("(min-width:1200px)");
function subscribeWidth(notify: () => void) {
  const width = wide();
  width.addEventListener("change", notify);
  return () => width.removeEventListener("change", notify);
}

export function ComptesScreen({ request, renderPocket, drawPot }: Props) {
  const { page, loan, detail, missing } = request;
  const { view, bundle } = page;
  // The list marks a selection only when the matching pane is visible.
  const paired = useSyncExternalStore(
    subscribeWidth,
    () => wide().matches,
    () => false,
  );
  const list = detail || paired ? view : { ...view, detail: null };
  const router = useRouter();
  const bar = useSnackbar();
  const { run, state } = useStoreWriter();
  const latest = useLatestStore();
  const write = useRequiredWrite();
  const confirmBody = useRef<HTMLDivElement>(null);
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
  const [pot, setPot] = useState<{
    pot: PotWithBalance | null;
    accountId?: Id;
  } | null>(null);
  const [archived, setArchived] = useState(false);
  const [archive, setArchive] = useState<Archive | null>(null);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  useDialogGuard(confirmBody, saving, () => {});
  const writing = useRef(false);
  const leaving = useRef(false);

  useEffect(() => {
    if (!missing || leaving.current || writing.current) return;
    leaving.current = true;
    bar.show(missing);
    router.replace("/accounts");
  }, [bar, missing, router]);
  const navigation = useComptesReturn(detail, headingId);
  function openSheet(request: AccountSheetRequest, finish?: SheetClose) {
    setAdjusted(null);
    setSheet({ ...request, finish });
  }
  function edit(choice: ComptesSelection) {
    if (choice.kind === "pot") {
      const pot = bundle.pots.find((p) => p.id === choice.id && !p.archivedAt);
      if (pot) setPot({ pot });
    } else {
      const account = bundle.accounts.find(
        (a) => a.id === choice.id && !a.archivedAt,
      );
      if (account) setAccount({ mode: "edit", account });
    }
  }
  function ask(kind: ComptesSelection["kind"] | "loan", id: Id) {
    setError(undefined);
    setArchive(archiveChoice(bundle, kind, id));
  }
  async function confirm() {
    if (!archive || writing.current) return;
    writing.current = true;
    setSaving(true);
    setError(undefined);
    try {
      await write(
        archive.save,
        archive.save.type === "pot.archive" ? copy.gonePot : copy.goneAccount,
      );
      setArchive(null);
      if (archive.save.id === openLoan) setLoan(null);
      if (
        (detail &&
          view.detail?.kind === "pot" &&
          view.detail.pot.id === archive.save.id) ||
        (detail &&
          view.detail?.kind === "account" &&
          view.detail.account.id === archive.save.id) ||
        loan === archive.save.id
      ) {
        leaving.current = true;
        router.replace("/accounts");
      }
      const check = accountUndoCheck(latest().state ?? state(), archive.undo);
      bar.show(archive.saved, {
        label: copy.undo,
        onAction: async () => {
          try {
            await run({ ...archive.undo, ...check.guard });
          } catch (e) {
            bar.show(apiErrorMessage(e));
          }
        },
      });
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }
  const newAccount = () => setAccount({ mode: "new", loan: false });
  const newPot = (accountId?: Id) => setPot({ pot: null, accountId });
  const add: MenuItem[] = [
    { label: copy.newAccount, icon: "account_balance", onSelect: newAccount },
    { label: copy.newPot, icon: "savings", onSelect: () => newPot() },
    {
      label: copy.newLoan,
      icon: "request_quote",
      onSelect: () => setAccount({ mode: "new", loan: true }),
    },
  ];
  return (
    <div
      ref={navigation.root}
      onClickCapture={navigation.remember}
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
            })}
          </div>
          <ComptesSections
            view={list}
            openLoan={openLoan}
            focusLoan={loan}
            onToggleLoan={(id) => setLoan((open) => (open === id ? null : id))}
            onCreatePot={newPot}
            onSheet={openSheet}
            onEditLoan={(id) => edit({ kind: "account", id })}
            onDeleteLoan={(id) => ask("loan", id)}
            drawPot={(p) => drawPot(p, false)}
            renderBar={({ row, open, onToggle, children }) => (
              <SpendingBar bar={row.bar} open={open} onToggle={onToggle}>
                {children}
              </SpendingBar>
            )}
          />
          {view.archives ? (
            <Button
              variant="text"
              tone="muted"
              className="-ms-3 mt-4"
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
              onEdit={edit}
              onArchive={({ kind, id }) => ask(kind, id)}
              onBack={navigation.back}
              onCreateLine={(id) =>
                router.push(`/plan?line=new&kind=savings&pot=${id}`)
              }
              drawPot={(p) => drawPot(p, true)}
            />
          </div>
        ) : null}
      </div>
      <AccountSheets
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
      <AccountDialog
        sheet={account}
        data={bundle}
        onClose={() => setAccount(null)}
      />
      <PotDialog sheet={pot} data={bundle} onClose={() => setPot(null)} />
      {view.archives || archived ? (
        <ArchivedDialog
          open={archived}
          data={bundle}
          onClose={() => setArchived(false)}
        />
      ) : null}
      <Dialog
        open={!!archive}
        alert
        title={archive?.question ?? ""}
        onClose={() => {
          if (!writing.current) setArchive(null);
        }}
        actions={
          <>
            <Button
              variant="text"
              autoFocus
              disabled={saving}
              onClick={() => setArchive(null)}
            >
              {copy.undo}
            </Button>
            <Button loading={saving} onClick={() => void confirm()}>
              {error ? copy.retry : archive?.confirm}
            </Button>
          </>
        }
      >
        <div ref={confirmBody}>
          {archive?.detail ? <p>{archive.detail}</p> : null}
        </div>
        {error ? (
          <p role="alert" className="text-error">
            {error}
          </p>
        ) : null}
      </Dialog>
    </div>
  );
}
