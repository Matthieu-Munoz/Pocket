"use client";

import {
  type Cents,
  type IsoDate,
  newId,
  type PendingTransfer,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { refreshPendingBadge, showPendingBadge } from "@/ui/bars/pending-badge";
import { MoneyText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { MoneyField } from "@/ui/system/money-field";
import { useSnackbar } from "@/ui/system/snackbar";
import type { PendingAvatar, PendingItem, PendingLook } from "./accounts-view";
import { AccountAvatar, PotAvatar } from "./parts";

/** The row turns ink, then collapses (06-motion-haptics § Other changes). */
const INK_HOLD_MS = 300;

const reducedMotion = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/** `done`: solid and ink for a moment; `gone`: collapsed (settled, or ignored). */
export type PendingState = "done" | "gone";

const without = <T,>(record: Record<string, T>, key: string) => {
  const { [key]: _, ...rest } = record;
  return rest;
};

/**
 * Settling a pending transfer, the same on Comptes' rows and on Home's
 * banner (owner round 2, item 9): _C’est fait_ records it today (snackbar
 * _Virement noté_, _Annuler_ deletes that transfer); `remove` is the
 * existing delete, for the detail's _Supprimer_ and _Ignorer_, with the
 * message given (_Annuler_ is the existing restore). Each refreshes the
 * page and the Comptes badge; `states` says how each transfer is drawn
 * while the server catches up.
 */
export function usePendingActions({
  today,
  pending,
}: {
  today: IsoDate;
  /** Live and undone, for the badge. */
  pending: readonly PendingTransfer[];
}): {
  states: Readonly<Record<string, PendingState>>;
  done: (item: PendingLook) => Promise<void>;
  /** Resolves true once deleted. */
  remove: (item: PendingLook, message: string) => Promise<boolean>;
} {
  const router = useRouter();
  const snackbar = useSnackbar();
  const [, startTransition] = useTransition();
  const [states, setStates] = useState<Record<string, PendingState>>({});

  const refresh = () => {
    startTransition(() => router.refresh());
    void refreshPendingBadge();
  };
  const stillPending = (gone: string): PendingTransfer[] =>
    pending.filter((p) => p.id !== gone && states[p.id] !== "gone");
  const restore = (id: string) => setStates((s) => without(s, id));

  const done = async (item: PendingLook) => {
    const id = item.transfer.id;
    setStates((s) => ({ ...s, [id]: "done" }));
    const transactionId = newId();
    try {
      await api.transfersDone({
        params: { id },
        body: { date: today, transactionId },
      });
    } catch (error) {
      restore(id);
      snackbar.show(apiErrorMessage(error));
      return;
    }
    showPendingBadge(stillPending(id));
    setTimeout(
      () => setStates((s) => ({ ...s, [id]: "gone" })),
      reducedMotion() ? 0 : INK_HOLD_MS,
    );
    snackbar.show(item.view.doneMessage, {
      label: "Annuler",
      // Undoing _C’est fait_ deletes its transfer: the row reopens.
      onAction: async () => {
        try {
          await api.transactionsDelete({ params: { id: transactionId } });
          restore(id);
          refresh();
        } catch (error) {
          snackbar.show(apiErrorMessage(error));
        }
      },
    });
    refresh();
  };

  const remove = async (item: PendingLook, message: string) => {
    const id = item.transfer.id;
    try {
      await api.transfersDelete({ params: { id } });
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
      return false;
    }
    setStates((s) => ({ ...s, [id]: "gone" }));
    showPendingBadge(stillPending(id));
    snackbar.show(message, {
      label: "Annuler",
      onAction: async () => {
        try {
          await api.transfersRestore({ params: { id } });
          restore(id);
          refresh();
        } catch (error) {
          snackbar.show(apiErrorMessage(error));
        }
      },
    });
    refresh();
    return true;
  };

  return { states, done, remove };
}

/** A pending transfer's source or destination, dense (32dp). */
export function PendingRowAvatar({ avatar }: { avatar: PendingAvatar }) {
  return avatar.kind === "pot" ? (
    <PotAvatar icon={avatar.icon} color={avatar.color} size="dense" />
  ) : (
    <AccountAvatar kind={avatar.account} size="dense" />
  );
}

/**
 * A _virement à faire_ (pocket-components § Pending transfer row; owner
 * round 2, item 9): the dashed `pocket.pencilLine` outline; the source's
 * avatar → the destination's, the amount in `amount.title` pencil; the
 * direction as the title; why and since when; _Ignorer_ (muted text button)
 * and _C’est fait_ (tonal, `check`). The row opens its detail; each button is
 * its own focus stop. `state`: `done` turns the outline solid and the amount
 * ink (pencil → ink), `gone` collapses it (after _C’est fait_ or _Ignorer_).
 */
export function PendingRow({
  item,
  state = "idle",
  onDone,
  onIgnore,
  onOpen,
}: {
  item: PendingItem;
  state?: "idle" | "done" | "gone";
  onDone: () => void;
  onIgnore: () => void;
  onOpen: () => void;
}) {
  const v = item.view;
  const done = state !== "idle";
  return (
    <li
      inert={state === "gone"}
      className={cx(
        "grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-(--duration-exit) motion-safe:ease-exit",
        state === "gone" ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <div
          className={cx(
            "relative flex flex-col gap-1 rounded-medium border-[1.5px] px-4 py-3 motion-safe:transition-colors motion-safe:duration-(--duration-effects-default)",
            done
              ? "border-solid border-ink"
              : "border-dashed border-pencil-line",
          )}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span aria-hidden className="flex items-center gap-1">
              <PendingRowAvatar avatar={item.avatar} />
              <Icon
                name="arrow_forward"
                size={18}
                className="text-on-surface-variant"
              />
              <PendingRowAvatar avatar={item.target} />
            </span>
            <MoneyText
              cents={item.transfer.amount}
              size="title"
              style={done ? "plain" : "pencil"}
              centsMode={done ? "always" : undefined}
              inRow
              className="ms-auto"
            />
          </div>
          {/* The row's tap target: a button stretched over the row, under
              its two buttons, reading the row's sentence. */}
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={onOpen}
            className="mt-1 min-w-0 text-start text-body-large text-on-surface outline-none after:absolute after:inset-0 after:rounded-medium focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-primary"
          >
            <span aria-hidden>{v.heading}</span>
            <span className="sr-only">{v.spoken}</span>
          </button>
          <span aria-hidden className="text-body-small text-on-surface-variant">
            {v.why}
          </span>
          <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="text"
              tone="muted"
              writes
              className="relative z-10"
              disabled={done}
              onClick={onIgnore}
            >
              {v.ignoreLabel}
            </Button>
            <Button
              variant="tonal"
              icon="check"
              writes
              className="relative z-10"
              disabled={done}
              onClick={onDone}
            >
              {v.doneLabel}
            </Button>
          </div>
        </div>
      </div>
    </li>
  );
}

/**
 * A pending transfer's detail (accounts.md § Interactions, Pending row):
 * the amount, editable before _C’est fait_; the direction, its age and
 * origin; _Supprimer_ with its note for a pot payment. Online only.
 */
export function PendingDialog({
  item,
  onClose,
  onSave,
  onDelete,
}: {
  item: PendingItem | null;
  onClose: () => void;
  /** Resolves with the error to show under the amount, or null once saved. */
  onSave: (amount: Cents) => Promise<string | null>;
  onDelete: () => void;
}) {
  return (
    <Dialog
      open={item !== null}
      onClose={onClose}
      title={item?.view.title ?? ""}
      form
    >
      {item ? (
        <PendingForm
          key={item.transfer.id}
          item={item}
          onClose={onClose}
          onSave={onSave}
          onDelete={onDelete}
        />
      ) : null}
    </Dialog>
  );
}

function PendingForm({
  item,
  onClose,
  onSave,
  onDelete,
}: {
  item: PendingItem;
  onClose: () => void;
  onSave: (amount: Cents) => Promise<string | null>;
  onDelete: () => void;
}) {
  const uid = useId();
  const v = item.view;
  const [amount, setAmount] = useState<Cents | null>(item.transfer.amount);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    if (amount === null) {
      setError(error ?? SCHEMA_MESSAGES.amountMissing);
      return;
    }
    if (amount === item.transfer.amount) {
      onClose();
      return;
    }
    setSaving(true);
    const problem = await onSave(amount);
    setSaving(false);
    if (problem) setError(problem);
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="flex flex-col gap-1 text-body-medium">
        <span className="text-on-surface">{v.direction}</span>
        <span className="text-on-surface-variant">{v.age}</span>
        {v.origin ? (
          <span className="text-on-surface-variant">{v.origin}</span>
        ) : null}
      </div>
      <MoneyField
        id={`${uid}-amount`}
        label="Montant"
        value={amount}
        readOnly={saving}
        errorText={error}
        onValueChange={(cents, problem) => {
          setAmount(cents);
          setError(cents === null ? problem : null);
        }}
      />
      {v.deleteNote ? (
        <p className="text-body-medium text-on-surface-variant">
          {v.deleteNote}
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
        <Button
          variant="text"
          destructive
          writes
          className="me-auto"
          onClick={onDelete}
        >
          Supprimer
        </Button>
        <Button variant="text" onClick={onClose}>
          Annuler
        </Button>
        <Button type="submit" writes loading={saving}>
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
