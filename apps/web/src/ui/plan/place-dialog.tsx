"use client";

import { ACCOUNTS_COPY, type Id } from "@pocket/shared";
import { useLayoutEffect, useRef, useState } from "react";
import { saveAccountForm, savePotForm } from "@/ui/accounts/account-save";
import { AccountForm, type FormData, PotForm } from "@/ui/accounts/dialogs";
import { Dialog } from "@/ui/system/dialog";
import { sharedAxis } from "@/ui/system/screen-arrival-logic";

/** What a form's picker asks to make, and what takes it once made. */
export type PlaceAsk = {
  kind: "pot" | "account" | "savings";
  then: (id: Id) => void;
};

/**
 * _Nouvelle poche_ and _Nouveau compte_ from a form's picker (patterns §
 * Pickers): Comptes' own forms over the draft. Made, the new one goes back to
 * the picker; _Annuler_ leaves the draft as it was. A pot with no savings
 * account to live in starts with the account, as in Comptes.
 */
export function PlaceDialog({
  ask,
  data,
  onClose,
}: {
  ask: PlaceAsk | null;
  data: FormData;
  onClose: () => void;
}) {
  // The account made for a pot, while the pot's form follows it.
  const [parent, setParent] = useState<Id | null>(null);
  const savings =
    parent ??
    data.accounts.find((a) => a.kind === "savings" && a.archivedAt === null)
      ?.id;
  const pot = ask?.kind === "pot" && savings;
  /** The write says what it stored; a cancelled form stored nothing. */
  const made = useRef<Id | null>(null);
  /** The account made, its pot's form follows from the end (the same dialog). */
  const step = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (parent && step.current) return sharedAxis(step.current, 1, false);
  }, [parent]);
  const close = () => {
    made.current = null;
    setParent(null);
    onClose();
  };
  const done = () => {
    const id = made.current;
    close();
    if (id) ask?.then(id);
  };
  return (
    <Dialog
      open={ask !== null}
      onClose={close}
      title={
        ask === null
          ? ""
          : pot
            ? ACCOUNTS_COPY.createPot
            : ACCOUNTS_COPY.addAccount
      }
      form
    >
      {ask === null ? null : pot ? (
        <div ref={step}>
          <PotForm
            key={savings}
            pot={null}
            accountId={savings}
            data={data}
            onDone={done}
            write={async (store, save) => {
              await savePotForm(store, save);
              made.current = save.id;
            }}
          />
        </div>
      ) : (
        <AccountForm
          sheet={{ mode: "new", loan: false }}
          data={data}
          onDone={done}
          onSavingsSaved={
            ask.kind === "pot"
              ? (id) => {
                  // Only the pot goes back to the picker.
                  made.current = null;
                  setParent(id);
                }
              : ask.kind === "savings"
                ? (id) => {
                    close();
                    ask.then(id);
                  }
                : undefined
          }
          write={async (store, save) => {
            await saveAccountForm(store, save);
            made.current = save.ids.account;
          }}
        />
      )}
    </Dialog>
  );
}
