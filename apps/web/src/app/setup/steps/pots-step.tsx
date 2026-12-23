"use client";

import { COMPTES_COPY, type PotWithBalance } from "@pocket/shared";
import { useEffect, useId, useReducer, useState } from "react";
import { PotForm } from "@/ui/accounts/dialogs";
import { useStoreWriter } from "@/ui/plan/local-data";
import { SavingsPots } from "@/ui/plan/pot-tile";
import { Button } from "@/ui/system/button";
import { Dialog } from "@/ui/system/dialog";
import { RowFades } from "@/ui/system/row-fades";
import { potsCheck } from "../setup-steps";
import { removePot } from "../setup-writes";
import { createOverAlert, overKey } from "./over-alert";
import { RemoveButton, useRemoval } from "./removal";
import { StepButtons, type StepData, useSetupNav } from "./step-frame";

type Sheet = { pot: PotWithBalance | null };

/**
 * Step 3, _Poches_: pots with what they hold today and an optional target,
 * shown the way Comptes does (setup.md § Step 3, A1): each savings account
 * as the header with its balance, its pots nested under it, _Sans poche_
 * as the last row, or Comptes' sentence when the pots hold more. Optional
 * (_Passer_); without a savings account there is nothing to create yet.
 */
export function PotsStep(props: StepData) {
  const { accounts, pots } = props;
  const { busy, advance, errorBox } = useSetupNav("pots");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const store = useStoreWriter();
  const removal = useRemoval();
  const overId = useId();
  const addId = `${overId}-add`;
  const remove = ({ id }: PotWithBalance) => {
    setSheet(null);
    void removal(COMPTES_COPY.potArchived, () => removePot(store, id), addId);
  };
  /** Continuer was pressed with pots over a balance: the alert says why. */
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [alert] = useState(() => createOverAlert(rerender));
  useEffect(() => () => alert.dispose(), [alert]);
  const savings = accounts.filter((a) => a.kind === "savings");
  const checks = savings.map((account) =>
    potsCheck(
      account,
      pots.filter((p) => p.accountId === account.id).map((p) => p.balance),
    ),
  );
  const over = checks.some((c) => c.over);
  // Told about this very state: an edit since waits for the next Continuer.
  const key = overKey(checks);
  const told = alert.told(key);

  if (savings.length === 0) {
    return (
      <>
        {errorBox}
        {/* The locks' .nil: a sentence and its one button, composed and centred. */}
        <div className="flex flex-col items-center gap-4 rounded-large bg-surface-container-low px-6 py-8 text-center">
          <p className="text-body-large text-on-surface">
            Ajoute d’abord un compte épargne pour créer une poche.
          </p>
          <Button variant="tonal" icon="add" href="/setup/accounts">
            Ajouter un compte épargne
          </Button>
        </div>
        <StepButtons
          step="pots"
          busy={busy}
          onContinue={() => void advance("continue")}
        />
      </>
    );
  }

  return (
    <>
      {errorBox}
      {/* Comptes' rows: `li`, _Sans poche_ among them. */}
      <RowFades scope="pots" rows="li" own>
        {savings.map((account, i) => {
          const check = checks[i];
          return (
            <section
              key={account.id}
              aria-labelledby={`${overId}-account-${i}`}
              className="flex flex-col"
            >
              <SavingsPots
                account={account}
                world={props}
                headingId={`${overId}-account-${i}`}
                onOpen={(pot) => setSheet({ pot })}
              />
              {/* The list is the check: pots over the balance end it with
                Comptes' sentence (its last row), with no second visible
                one; Continuer announces the account-named error here
                (setup.md § Step 3, decided at the merge of 7b). */}
              <p role="alert" className="sr-only">
                {check?.over && told ? check.text : null}
              </p>
            </section>
          );
        })}
      </RowFades>

      <Button
        id={addId}
        flush="start"
        variant="text"
        tone="muted"
        icon="add"
        aria-haspopup="dialog"
        className="mt-2 self-start"
        onClick={() => setSheet({ pot: null })}
      >
        Créer une poche
      </Button>

      <Dialog
        open={sheet !== null}
        onClose={() => setSheet(null)}
        // Titled with its trigger's label (setup.md § Step 3).
        title={sheet?.pot ? "Modifier la poche" : "Créer une poche"}
        form
      >
        {sheet ? (
          // Comptes' own pot form (WS-02), the balance editable: a pot's
          // starting balance before the first month.
          <PotForm
            key={sheet.pot?.id ?? "new"}
            pot={sheet.pot}
            accountId={sheet.pot?.accountId ?? savings[0]?.id ?? ""}
            editBalance
            data={props}
            onDone={() => setSheet(null)}
          >
            {sheet.pot ? (
              <RemoveButton onClick={() => sheet.pot && remove(sheet.pot)} />
            ) : null}
          </PotForm>
        ) : null}
      </Dialog>

      <StepButtons
        step="pots"
        busy={busy}
        onSkip={() => void advance("skip")}
        // Continuer stays enabled (patterns § The save button): pots over a
        // balance keep the step, and focus goes to the sentence that says so.
        onContinue={() => {
          if (!over) {
            void advance("continue");
            return;
          }
          alert.press(key);
        }}
      />
    </>
  );
}
