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
  const missing =
    view.detail?.kind === "gone"
      ? view.detail.message
      : selection?.kind === "loan" && !loan
        ? copy.goneAccount
        : null;
  return { page, loan, missing, detail: !!detail && !missing };
}

export type ComptesRequest = ReturnType<typeof readComptes>;
