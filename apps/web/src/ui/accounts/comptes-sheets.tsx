"use client";
import { apiErrorMessage } from "@/lib/api";
import { useLoaded } from "@/ui/subscriptions/use-loaded";
import { useSnackbar } from "@/ui/system/snackbar";
import type { AccountSheetsProps } from "./account-sheet";

const load = () => import("./account-sheet");

/** Comptes' amount sheets, fetched once the page has painted, as its forms. */
export function ComptesSheets(props: AccountSheetsProps) {
  const bar = useSnackbar();
  const sheets = useLoaded(load, props.sheet, (error) => {
    if (!props.sheet) return;
    props.onClose();
    bar.show(apiErrorMessage(error));
  });
  return sheets ? <sheets.AccountSheets {...props} /> : null;
}
