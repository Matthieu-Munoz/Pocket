// The menus of Comptes' accounts on Home (AC-18): its rows held in the
// pocket open the account's own menu, as on Comptes (`hold-menu`), with the
// same sheets, the same question and the same _Annuler_. Home has no place
// of its own for a refused save: a snackbar says it.
import type { ComptesSubject } from "@pocket/shared";
import { type ReactNode, useEffect, useState } from "react";
import { useAccountSave } from "../accounts/account-sheet-save";
import {
  type AccountSheetRequest,
  BalanceSheet,
} from "../accounts/BalanceSheet";
import { type DetailAction, saveDetail } from "../accounts/comptes-detail-save";
import { SubjectMenuProvider } from "../accounts/hold-menu";
import { useSubjectMenu } from "../accounts/subject-menu";
import { useSnackbar } from "../system/snackbar";

export function AccountMenus({ children }: { children: ReactNode }) {
  const snackbar = useSnackbar();
  const [sheet, setSheet] = useState<AccountSheetRequest | null>(null);
  const { submit, error, clearError } = useAccountSave<{
    subject: ComptesSubject;
    action: DetailAction;
  }>(
    (store, { subject, action }) => saveDetail(store, subject, action),
    () => {},
  );
  const { items, dialog } = useSubjectMenu({
    onSheet: setSheet,
    submit: (subject, action) => void submit({ subject, action }),
  });
  useEffect(() => {
    if (!error) return;
    snackbar.show({ message: error.message });
    clearError();
  }, [error, clearError, snackbar]);
  return (
    <SubjectMenuProvider value={items}>
      {children}
      {dialog}
      {sheet ? (
        <BalanceSheet request={sheet} onClose={() => setSheet(null)} />
      ) : null}
    </SubjectMenuProvider>
  );
}
