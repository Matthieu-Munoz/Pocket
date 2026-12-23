import {
  comptesPage,
  COMPTES_COPY as copy,
  type IsoDate,
  type LocalState,
} from "@pocket/shared";
import type { Selection } from "@/ui/accounts/accounts-view";

/** The same snapshot feeds both columns. The old loan URL is a request to
 * open one bar. It never replaces the detail or hides the list on phones. */
export function readComptes(
  state: LocalState,
  today: IsoDate,
  selection: Selection,
  pending?: string,
) {
  const detail =
    selection && selection.kind !== "loan"
      ? { kind: selection.kind, id: selection.id }
      : null;
  const page = comptesPage(state, today, detail ?? "lead", pending);
  const { view } = page;
  const loan =
    selection?.kind === "loan" &&
    view.debts?.rows.some((d) => d.kind === "loan" && d.id === selection.id)
      ? selection.id
      : null;
  // A loan's address opens it in its place; an archived one, the archives.
  const instead =
    view.detail?.kind === "gone"
      ? view.detail.instead
      : selection?.kind === "loan" &&
          page.bundle.accounts.some(
            (a) => a.id === selection.id && a.archivedAt,
          )
        ? { kind: "archived" as const }
        : undefined;
  const missing =
    view.detail?.kind === "gone"
      ? view.detail.message
      : selection?.kind === "loan" && !loan
        ? copy.goneAccount
        : null;
  return { state, page, loan, missing, instead, detail: !!detail && !missing };
}

export type ComptesRequest = ReturnType<typeof readComptes>;
