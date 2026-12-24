"use client";

import {
  chooseTransferEnd,
  COMPTES_COPY as copy,
  MINUS,
  newId,
  pressLook,
  SCHEMA_MESSAGES,
  type TransferDraft,
  turnTransfer,
} from "@pocket/shared";
import Link from "next/link";
import {
  type CSSProperties,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { apiErrorMessage } from "@/lib/api";
import { enterSettles, preventJoinedAmounts, wasLeft } from "@/ui/add/amount";
import { AmountLayer, amountEdit, figureClass } from "@/ui/add/amount-motion";
import { PickRow, PickRows } from "@/ui/objects/pick-row";
import { useLoadedBundle } from "@/ui/plan/local-data";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { ResultStrip } from "@/ui/pocket/result-strip";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import { DiscardDialog } from "@/ui/system/discard-dialog";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import type { IconName } from "@/ui/system/icon-names";
import {
  leftUnfinished,
  pasteRefusal,
  settledMoneyText,
} from "@/ui/system/money-field-logic";
import { SumUnder, useSumTotal } from "@/ui/system/money-field-total";
import { pressClasses } from "@/ui/system/press";
import { useSnackbar } from "@/ui/system/snackbar";
import { TOOLTIPS_END } from "@/ui/system/tooltip";
import { useCompact } from "@/ui/system/use-compact";
import { settled } from "@/ui/system/web-motion";
import styles from "./account-sheet.module.css";
import {
  type AccountSheetRequest,
  amountKey,
  readSheet,
  type SheetAction,
  type SheetEnd,
  type SheetView,
  saveSheet,
} from "./account-sheet-model";
import { transactionHref } from "./comptes-links";
import { HoldRepeat } from "./hold-repeat";
import { type SavePending, useSheetWriter } from "./pending-save";
import { type SheetWriter, saveOnce } from "./pending-write";

export type { AccountSheetRequest } from "./account-sheet-model";

/** `saved`: what the sheet did, when it did something. */
export type SheetClose = (saved?: SheetEnd) => void;

type Visible = Exclude<SheetView, { kind: "gone" }>;
type Transfer = Extract<Visible, { kind: "transfer" }>;
export type AccountSheetsProps = {
  corrected?: SheetWriter["corrected"];
  sheet: AccountSheetRequest | null;
  onClose: SheetClose;
  onPending: SavePending;
};

export function AccountSheets({ sheet, ...props }: AccountSheetsProps) {
  // The last one stays until its exit has played; the next is a new one.
  const [last, setLast] = useState({ sheet, round: 0 });
  if (sheet && sheet !== last.sheet) setLast({ sheet, round: last.round + 1 });
  if (!last.sheet) return null;
  return (
    <OpenSheet
      key={last.round}
      initial={last.sheet}
      open={sheet !== null}
      onLeft={() => setLast(({ round }) => ({ sheet: null, round }))}
      {...props}
    />
  );
}

function OpenSheet({
  initial,
  open: asked,
  onLeft,
  corrected,
  onClose,
  onPending,
}: Omit<AccountSheetsProps, "sheet"> & {
  initial: AccountSheetRequest;
  open: boolean;
  /** Its exit has played. */
  onLeft: () => void;
}) {
  const writer = useSheetWriter();
  const snackbar = useSnackbar();
  const compact = useCompact();
  const [sheet, setSheet] = useState(initial);
  const [tx] = useState(newId);
  const [text, setText] = useState<string>();
  // What was pasted wasn't an amount. The one on screen (`raw`) stays, and
  // counts for nothing until it is edited or changes (KD3).
  const [refused, setRefused] = useState<{
    raw: string;
    message: string;
  } | null>(null);
  const [ink, setInk] = useState<ReturnType<typeof amountEdit>>(null);
  const [failure, setFailure] = useState<{
    action: SheetAction | null;
    message: string;
    pending?: { title: string; amount: string };
  } | null>(null);
  const [saving, setSaving] = useState<{
    action: SheetAction;
    view: Visible;
  } | null>(null);
  const [once] = useState(saveOnce);
  const form = useRef<HTMLFormElement>(null);
  const blocked = useRef(false);
  const saved = useRef<SheetEnd | undefined>(undefined);
  const dismissed = useRef(false);
  const errorId = useId();
  const [asking, setAsking] = useState(false);
  const { today } = writer;
  const live = useLoadedBundle(
    (state) => {
      const view = readSheet(state, today, tx, sheet, text);
      if (!refused || view.kind === "pending" || view.kind === "gone")
        return view;
      if (view.raw !== refused.raw) return view;
      const none = readSheet(state, today, tx, sheet, "");
      return none.kind === "pending" || none.kind === "gone"
        ? none
        : { ...none, raw: view.raw, error: refused.message };
    },
    [today, tx, sheet, text, refused],
  );
  // The local subscription may notify before the write resolves. Hold
  // whatever was submitted on screen until the writer answers.
  const now = saving?.view ?? live;
  const missing = now?.kind === "gone" ? now.message : null;
  // What it asked about may go before it does: it leaves as it was.
  const shown = useRef<Visible | null>(null);
  if (now && now.kind !== "gone") shown.current = now;
  const view = shown.current;
  // A sync changed the question. Require a fresh confirmation of the
  // new amount instead of offering a retry of the previous one.
  if (
    failure?.pending &&
    view?.kind === "pending" &&
    (failure.pending.title !== view.title ||
      failure.pending.amount !== view.amount)
  ) {
    setFailure({ action: null, message: copy.changedTransfer });
  }

  useEffect(() => {
    if (!missing || !asked || dismissed.current) return;
    dismissed.current = true;
    snackbar.show(missing);
    onClose();
  }, [missing, asked, onClose, snackbar]);

  const open = asked && !!view && !missing;
  // The amount it opened on: only another one is something to lose.
  const untouched = useRef("");
  if (view && view.kind !== "pending" && text === undefined)
    untouched.current = view.raw;
  const dirty =
    JSON.stringify(sheet) !== JSON.stringify(initial) ||
    (text !== undefined && text !== untouched.current);
  useLeaveGuard(open && dirty && !saving);
  const shut = () => form.current?.closest("dialog")?.close();
  const close = () => {
    if (blocked.current) return;
    if (dirty) setAsking(true);
    else shut();
  };
  const closing = useRef(close);
  closing.current = close;
  const holds = useRef(false);
  holds.current = dirty || !!saving;
  const left = useRef(onLeft);
  left.current = onLeft;
  useEffect(() => {
    const dialog = form.current?.closest("dialog");
    if (!open || !dialog) return;
    const input = dialog.querySelector("input");
    input?.focus({ preventScroll: true });
    input?.select();
    const cancel = (e: Event) => {
      // Escape asks the same question as ×.
      if (e.target !== dialog || !holds.current) return;
      e.preventDefault();
      closing.current();
    };
    dialog.addEventListener("cancel", cancel);
    return () => dialog.removeEventListener("cancel", cancel);
  }, [open]);
  useEffect(() => {
    if (asked) return;
    let live = true;
    const dialog = form.current?.closest("dialog");
    (dialog ? settled(dialog) : Promise.resolve()).then(() => {
      if (live) left.current();
    });
    return () => {
      live = false;
    };
  }, [asked]);

  if (!view) return null;
  const edit = (value: string, inputType = "keypad") => {
    if (view.kind === "pending" || blocked.current) return;
    // Add's decorative layer groups digits. The bank field uses the native
    // paint for longer values, signs, selections and pasted amounts.
    const simple = /^\d{0,3}(,\d{0,2})?$/;
    setInk(
      simple.test(value) && simple.test(view.raw)
        ? amountEdit(view.raw, value, inputType)
        : null,
    );
    setText(value);
    setRefused(null);
    setFailure(null);
  };
  const submit = (action: SheetAction) => {
    if (blocked.current) return;
    if (view.kind === "pending" && action !== "done" && action !== "ignore")
      return;
    void once("sheet", async () => {
      blocked.current = true;
      // From this attempt onward even an untouched prefill is a choice.
      // A sync between refusal and retry must not select another amount.
      if (view.kind !== "pending") setText(view.raw);
      setSaving({ action, view });
      setFailure(null);
      try {
        if (view.kind === "pending") {
          const choice = action === "done" ? "done" : "ignore";
          await onPending(view.done.command.id, choice, view);
          saved.current = choice;
        } else {
          await saveSheet(
            { ...writer, corrected },
            tx,
            sheet,
            view.raw,
            action,
          );
          if (view.kind === "monthly") saved.current = "kept";
        }
        shut();
      } catch (error) {
        blocked.current = false;
        setSaving(null);
        const message = apiErrorMessage(error);
        setFailure({
          action: message === copy.changedTransfer ? null : action,
          message,
          pending:
            view.kind === "pending"
              ? { title: view.title, amount: view.amount }
              : undefined,
        });
      }
    });
  };
  const button = (
    action: SheetAction,
    label: string,
    disabled = false,
    icon?: string,
  ) => {
    const retry = failure?.action === action;
    const allocating = view.kind === "allocate";
    return (
      <Button
        key={action}
        type={action === "submit" ? "submit" : "button"}
        variant={
          allocating ? "tonal" : action === "ignore" ? "text" : "primary"
        }
        className={allocating ? styles.chip : undefined}
        icon={icon as IconName | undefined}
        onClick={action === "submit" ? undefined : () => submit(action)}
        disabled={disabled || (!!saving && saving.action !== action)}
        loading={saving?.action === action}
      >
        {retry ? (allocating ? `${copy.retry} · ${label}` : copy.retry) : label}
      </Button>
    );
  };
  const error =
    failure?.message ?? (view.kind === "pending" ? null : view.error);
  const canSubmit =
    view.kind === "correct"
      ? !!view.command
      : view.kind === "monthly"
        ? view.valid
        : view.kind === "transfer" && view.preview?.ok;
  return (
    <Dialog
      open={open}
      title={view.title}
      form
      onClose={() => onClose(saved.current)}
      className={cx(styles.dialog, compact && "pocket-picker")}
      actions={
        <IconButton
          icon="close"
          label={copy.close}
          noTooltip
          disabled={!!saving}
          onClick={close}
        />
      }
    >
      <form
        ref={form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) submit("submit");
          if (view.kind === "allocate")
            form.current
              ?.querySelector<HTMLButtonElement>("[data-pots] button:enabled")
              ?.focus();
        }}
      >
        {view.kind === "pending" ? (
          <PendingDetail view={view} onLeave={shut} />
        ) : (
          <>
            <Amount
              raw={view.raw}
              signed={view.kind === "correct"}
              compact={compact}
              disabled={!!saving}
              errorId={error ? errorId : undefined}
              ink={ink}
              clearInk={() => setInk(null)}
              onText={edit}
              onRefused={(message) => {
                setFailure(null);
                setRefused({ raw: view.raw, message });
              }}
              onSettled={(left) => {
                if (refused) return;
                const total = settledMoneyText(view.raw);
                if (total !== view.raw) {
                  setInk(null);
                  setText(total);
                  return;
                }
                const message = left && text ? leftUnfinished(text) : null;
                if (message) setFailure({ action: null, message });
              }}
            />
            {view.kind === "transfer" ? (
              <Places
                view={view}
                disabled={!!saving}
                onChange={(draft) => {
                  setSheet({ kind: "transfer", draft });
                  setFailure(null);
                }}
              />
            ) : null}
            <ResultStrip
              className="text-center"
              kind={view.kind === "transfer" ? "planned" : "real"}
              sentence={view.hint ?? undefined}
              spoken={
                view.kind === "correct" || view.kind === "monthly"
                  ? (view.spoken ?? undefined)
                  : undefined
              }
            />
            {view.kind === "transfer" && view.reminder ? (
              <p className="text-center">{view.reminder}</p>
            ) : null}
          </>
        )}
        <p
          role="alert"
          id={errorId}
          className="text-center text-body-medium text-on-surface empty:hidden"
        >
          {error}
        </p>
        {view.kind === "allocate" ? (
          <div data-pots="" className="mt-3 grid gap-2">
            {view.pots.map((p) => button(p.id, p.name, !p.command, p.icon))}
          </div>
        ) : (
          <section className="mt-3 flex flex-wrap justify-center gap-2">
            {view.kind === "pending" ? (
              <>
                {button("done", view.done.label)}
                {button("ignore", view.ignore.label)}
              </>
            ) : (
              button(
                "submit",
                view.kind === "transfer" ? copy.saveTransfer : view.button,
                !canSubmit,
              )
            )}
          </section>
        )}
        {view.kind !== "pending" ? (
          <NumberKeys
            disabled={!!saving}
            onKey={(key) => edit(amountKey(view.raw, key, text === undefined))}
          />
        ) : null}
      </form>
      <DiscardDialog
        open={asking}
        onContinue={() => setAsking(false)}
        onDiscard={() => {
          setAsking(false);
          shut();
        }}
      />
    </Dialog>
  );
}

function PendingDetail({
  view,
  onLeave,
}: {
  view: Extract<Visible, { kind: "pending" }>;
  onLeave: () => void;
}) {
  return (
    <ul className="text-body-large">
      <li className={styles.row}>
        {view.expenseId && view.reason ? (
          // The purchase behind it opens its own page (AC-04).
          <Link
            href={transactionHref(view.expenseId)}
            className="state-layer -my-2.5 rounded-small py-2.5 text-on-surface"
            onClick={(event) => {
              // In a new tab, this sheet stays.
              if (!event.metaKey && !event.ctrlKey && !event.shiftKey)
                onLeave();
            }}
          >
            {view.reason}
          </Link>
        ) : (
          <span className="text-on-surface">{view.reason}</span>
        )}
        <span className="num-pencil">
          <span aria-hidden>{view.amount}</span>
          <span className="sr-only">{view.spoken}</span>
        </span>
      </li>
      <li className={styles.row}>
        <span>
          {view.expenseAmount} {view.label}
        </span>
        <span>{view.date}</span>
      </li>
    </ul>
  );
}

function Places({
  view,
  disabled,
  onChange,
}: {
  view: Transfer;
  disabled: boolean;
  onChange: (draft: TransferDraft) => void;
}) {
  const { draft, sources, places } = view;
  const picker = (side: "from" | "to") => {
    const from = side === "from";
    const account = from ? draft.accountId : draft.toAccountId;
    const pot = from ? draft.potId : draft.toPotId;
    const offered = from ? sources : places;
    return (
      <PickRow short label={from ? copy.from : copy.to}>
        <select
          value={pot ?? account ?? ""}
          disabled={disabled}
          onChange={(event) => {
            const next = offered.find(
              (p) => (p.potId ?? p.accountId) === event.currentTarget.value,
            );
            // The other side's own place turns the transfer round (AN-47).
            if (next) onChange(chooseTransferEnd(draft, side, next));
          }}
        >
          {offered.map((p) => (
            <option key={p.potId ?? p.accountId} value={p.potId ?? p.accountId}>
              {p.label}
            </option>
          ))}
        </select>
      </PickRow>
    );
  };
  return (
    <div className="flex items-center gap-1">
      <PickRows className="min-w-0 flex-1">
        {picker("from")}
        {picker("to")}
      </PickRows>
      <IconButton
        icon="swap_vert"
        label={copy.turn}
        className={TOOLTIPS_END}
        disabled={disabled}
        onClick={() => onChange(turnTransfer(draft))}
      />
    </div>
  );
}

function Amount({
  raw,
  signed,
  disabled,
  compact,
  onText,
  onRefused,
  onSettled,
  ink,
  clearInk,
  errorId,
}: {
  raw: string;
  signed: boolean;
  disabled: boolean;
  compact: boolean;
  onText: (raw: string, inputType?: string) => void;
  /** What was pasted isn't an amount. */
  onRefused: (message: string) => void;
  /** The field is left, or Enter keeps it on screen. */
  onSettled: (left: boolean) => void;
  ink: ReturnType<typeof amountEdit>;
  clearInk: () => void;
  errorId?: string;
}) {
  const value = raw.replace("-", MINUS);
  const total = useSumTotal(raw);
  return (
    <SumUnder cents={errorId ? null : total}>
      <div
        className={styles.entry}
        style={
          {
            "--amount-chars": Math.min(12, Math.max(value.length, 1)),
          } as CSSProperties
        }
      >
        {signed ? (
          <Button
            className={styles.sign}
            variant="text"
            aria-label={copy.sign}
            disabled={disabled}
            onClick={() => onText(amountKey(raw, "sign", false))}
          >
            ±
          </Button>
        ) : null}
        <input
          aria-label={copy.amount}
          value={value}
          {...preventJoinedAmounts(() =>
            onRefused(SCHEMA_MESSAGES.amountMissing),
          )}
          inputMode={compact ? "none" : "decimal"}
          autoComplete="off"
          readOnly={disabled}
          placeholder="0"
          size={Math.max(1, value.length)}
          aria-describedby={errorId}
          aria-invalid={errorId ? true : undefined}
          className={cx(
            figureClass,
            "num-ink",
            ink && !ink.leaving && "[-webkit-text-fill-color:transparent]",
          )}
          onInput={(event) => {
            // The amount still there, put back over itself after a refused
            // paste: no change to React, and it counts again.
            if (errorId && event.currentTarget.value === value) onText(raw, "");
          }}
          onChange={(event) => {
            const next = event.currentTarget.value;
            const native = event.nativeEvent as InputEvent;
            const refused = pasteRefusal(next, native.inputType ?? "");
            if (refused) return onRefused(refused);
            onText(next, native.isComposing ? "" : (native.inputType ?? ""));
          }}
          onPointerDown={clearInk}
          onBlur={(event) => {
            if (wasLeft(event.currentTarget)) onSettled(true);
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.nativeEvent.isComposing &&
              enterSettles(event.currentTarget)
            )
              onSettled(false);
          }}
        />
        <span className={figureClass} aria-hidden>
          €
        </span>
        {ink ? <AmountLayer key={value} edit={ink} finish={clearInk} /> : null}
      </div>
    </SumUnder>
  );
}

const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "back"];
const keyLook = pressClasses(
  pressLook({
    variant: "key",
    pressed: false,
    disabled: false,
    reducedMotion: false,
  }),
);

function NumberKeys({
  disabled,
  onKey,
}: {
  disabled: boolean;
  onKey: (key: string) => void;
}) {
  // A wrapped hint can move a different digit under the next tap. Keep
  // the pad anchored through this edit only, leaving normal scrolling alone.
  const pad = useRef<HTMLDivElement>(null);
  const position = useRef<number | null>(null);
  const press = (key: string) => {
    position.current = pad.current?.getBoundingClientRect().top ?? null;
    onKey(key);
  };
  // _Effacer_ held empties the amount, as on Add's keypad.
  const clear = useRef(press);
  clear.current = press;
  const [hold] = useState(
    () =>
      new HoldRepeat(
        () => {
          clear.current("clear");
          return false;
        },
        () => {},
      ),
  );
  useEffect(() => {
    const stop = () => hold.stop();
    window.addEventListener("blur", stop);
    return () => {
      stop();
      window.removeEventListener("blur", stop);
    };
  }, [hold]);
  useLayoutEffect(() => {
    const node = pad.current;
    const before = position.current;
    position.current = null;
    if (!node || before === null) return;
    const body = node.closest<HTMLElement>("[data-scroller]");
    const scroller =
      body && body.scrollHeight > body.clientHeight
        ? body
        : node.closest("dialog");
    if (scroller)
      scroller.scrollTop += node.getBoundingClientRect().top - before;
  });
  return (
    <div ref={pad} className={styles.keys}>
      {keys.map((key) => (
        <button
          type="button"
          className={cx("state-layer text-amount-key num-ink", keyLook)}
          key={key}
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            if (key === "back" && e.isPrimary && e.button === 0) hold.start();
          }}
          onPointerUp={() => hold.stop()}
          onPointerLeave={() => hold.stop()}
          onPointerCancel={() => hold.stop()}
          onClick={(e) => {
            const held = key === "back" && hold.endsHold();
            if (!(held && e.detail)) press(key);
          }}
          aria-label={
            key === "back" ? copy.erase : key === "," ? copy.comma : undefined
          }
        >
          {key === "back" ? <Icon name="backspace" /> : key}
        </button>
      ))}
    </div>
  );
}
