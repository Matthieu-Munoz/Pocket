"use client";
import type { Id, PotWithBalance } from "@pocket/shared";
import { apiErrorMessage } from "@/lib/api";
import { useLoaded } from "@/ui/subscriptions/use-loaded";
import { useSnackbar } from "@/ui/system/snackbar";
import type { AccountsData } from "./accounts-view";
import type { AccountSheet } from "./dialogs";

const load = () => import("./dialogs");

export type PotSheet = { pot: PotWithBalance | null; accountId?: Id };

/**
 * Comptes' forms and its archives, fetched once the page has painted: no
 * first load waits for them, and they are there offline. Pressed sooner, one
 * opens as they come; if they don't, it says so, and the next press asks again.
 */
export function ComptesDialogs({
  account,
  pot,
  archived,
  archives,
  data,
  onAccount,
  onPot,
  onArchived,
}: {
  account: AccountSheet | null;
  pot: PotSheet | null;
  archived: boolean;
  /** Whether there is anything archived to list. */
  archives: boolean;
  data: AccountsData;
  onAccount: (sheet: null) => void;
  onPot: (sheet: null) => void;
  onArchived: (open: false) => void;
}) {
  const bar = useSnackbar();
  const asked = account ?? pot ?? archived;
  const forms = useLoaded(load, asked, (error) => {
    if (!asked) return;
    onAccount(null);
    onPot(null);
    onArchived(false);
    bar.show(apiErrorMessage(error));
  });
  if (!forms) return null;
  return (
    <>
      <forms.AccountDialog
        sheet={account}
        data={data}
        onClose={() => onAccount(null)}
      />
      <forms.PotDialog sheet={pot} data={data} onClose={() => onPot(null)} />
      {archives || archived ? (
        <forms.ArchivedDialog
          open={archived}
          data={data}
          onClose={() => onArchived(false)}
        />
      ) : null}
    </>
  );
}
