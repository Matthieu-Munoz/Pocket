// The one menu of an account, a pot, a loan or a split purchase, wherever it
// opens: its page's ⋮, a loan's ⋮, a hold on Comptes. The items and their
// words are `comptesMenu` (shared with the web); here they are run and drawn.
import {
  archiveChoice,
  type ComptesAction,
  type ComptesMenuItem,
  type ComptesSubject,
  comptesMenu,
  COMPTES_COPY as copy,
  deleteChoice,
  loanRemoval,
} from "@pocket/shared";
import { setStringAsync } from "expo-clipboard";
import { useState } from "react";
import { useLocalStore } from "@/data/local-store";
import { openProjection } from "../ahead/open-month";
import { settle } from "../settle";
import { ConfirmDialog } from "../system/ConfirmDialog";
import { haptic } from "../system/haptics";
import { useSnackbar } from "../system/snackbar";
import type { AccountSheetRequest } from "./BalanceSheet";
import { type DetailAction, subjectPage } from "./comptes-detail-save";
import type { SubjectMenu } from "./hold-menu";
import {
  openActivityHistory,
  openAddOn,
  openEditAccount,
  openEditPot,
  openLineEditor,
  openNewPot,
  openPayWithPot,
} from "./routes";

type Asked = {
  subject: ComptesSubject;
  action: "archive" | "delete";
  title: string;
  confirm: string;
};

/** The menus' items and the question some of them ask first. */
export function useSubjectMenu({
  onSheet,
  submit,
}: {
  onSheet: (request: AccountSheetRequest) => void;
  submit: (subject: ComptesSubject, action: DetailAction) => void;
}) {
  const store = useLocalStore();
  const snackbar = useSnackbar();
  const [asked, setAsked] = useState<Asked | null>(null);

  function remove(subject: ComptesSubject, action: "archive" | "delete") {
    if (!store) return;
    const { kind, id } = subject;
    if (kind === "instalment") return;
    const { bundle } = subjectPage(store, subject);
    const choice =
      kind === "loan"
        ? loanRemoval(store.state, bundle, id)
        : action === "archive"
          ? archiveChoice(bundle, kind, id)
          : deleteChoice(store.state, bundle, kind, id);
    if (!choice) return;
    const { question, detail, confirm } = choice;
    // An empty pot goes at once: _Annuler_ brings it back whole.
    if (!question) submit(subject, { kind: action });
    else
      setAsked({
        subject,
        action,
        title: [question, detail].filter(Boolean).join(" "),
        confirm,
      });
  }

  function run(subject: ComptesSubject, label: string, action: ComptesAction) {
    const { kind, id } = subject;
    switch (action.kind) {
      case "correct":
        return onSheet({ kind: "correct", id });
      case "transfer":
      case "putIn":
      case "takeOut":
        return onSheet({ kind: "transfer", draft: action.draft });
      case "pending":
        return onSheet({ kind: "pending", id: action.id });
      case "createPot":
        return openNewPot(id);
      case "pay":
        return openPayWithPot(id);
      case "add":
        return openAddOn(id, action.type);
      case "visibility":
        return submit(subject, {
          kind: "visibility",
          starred: action.starred,
        });
      case "copyBalance":
        // Android shows its own confirmation of what was copied.
        return settle(setStringAsync(action.text), {
          done: () => haptic("confirm"),
        });
      case "payments":
        return openActivityHistory({ kind: "line", id: action.lineId });
      case "line":
      case "editLine":
        return openLineEditor(action.lineId);
      case "monthsAhead":
        return openProjection(id);
      case "addPayment":
        return openEditAccount(id);
      case "edit":
        return kind === "pot" ? openEditPot(id) : openEditAccount(id);
      case "move":
        return submit(subject, { kind: "move", label });
      case "archive":
      case "delete":
        return remove(subject, action.kind);
    }
  }

  // Add reads the account it is given for a transfer only (`newDraft`): until
  // it does for an expense and an income, they would go to the default account.
  const opens = ({ action }: ComptesMenuItem) => action.kind !== "add";

  const toItem =
    (subject: ComptesSubject) =>
    ({ label, action, checked, danger, blocked }: ComptesMenuItem) => ({
      label,
      ...(checked === undefined ? null : { checked }),
      ...(danger ? { danger } : null),
      // The native menu has no disabled item with its reason under it: the
      // press says why (as Plan's group delete).
      onPress: () =>
        blocked
          ? snackbar.show({ message: blocked })
          : run(subject, label, action),
    });

  const items: SubjectMenu = (subject) => {
    if (!store) return [];
    const menu = comptesMenu(store.state, subjectPage(store, subject), subject);
    return (menu ?? [])
      .map((group) => group.filter(opens).map(toItem(subject)))
      .filter((group) => group.length > 0);
  };

  return {
    items,
    ask: remove,
    asking: asked !== null,
    stopAsking: () => setAsked(null),
    dialog: asked ? (
      <ConfirmDialog
        title={asked.title}
        confirm={asked.confirm}
        cancel={copy.undo}
        onClose={() => setAsked(null)}
        onConfirm={() => {
          setAsked(null);
          submit(asked.subject, { kind: asked.action });
        }}
      />
    ) : null,
  };
}
