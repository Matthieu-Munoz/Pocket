import {
  type AccountCorrectResponse,
  chooseTransferEnd,
  COMPTES_COPY as copy,
  type Id,
  type LocalState,
  newId,
  type TransferDraft,
  turnTransfer,
} from "@pocket/shared";
import { breakpoint, corner, motion, size, space } from "@pocket/tokens";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useBundle, useLocalStore } from "@/data/local-store";
import { deviceToday } from "@/data/today";
import { useLatestState } from "../add/useLatestState";
import { AmountSheet } from "../close/AmountSheet";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { runOn } from "../plan/local-api";
import { ResultStrip } from "../pocket/ResultStrip";
import { Button } from "../system/Button";
import { DiscardDialog } from "../system/ConfirmDialog";
import { FormError } from "../system/FormError";
import { haptic } from "../system/haptics";
import { Icon, type SymbolName } from "../system/Icon";
import { type CloseSheet, InfoSheet } from "../system/InfoSheet";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { SelectField } from "../system/SelectField";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { AccountSheetAmount, AccountSheetKeys } from "./AccountSheetKeys";
import {
  type AccountSheetRequest,
  editAmount,
  refusal,
  type SheetDraft,
  type SheetKey,
  type SheetView,
  sheetRead,
} from "./account-sheet-model";
import {
  type PendingSaved,
  saveCorrection,
  saveWithUndo,
  useAccountSave,
  usePendingTransfer,
} from "./account-sheet-save";
import { saveDetail } from "./comptes-detail-save";
import { openTransaction } from "./routes";
import { TransferEnds } from "./TransferEnds";

export type { AccountSheetRequest };

type Props = {
  request: AccountSheetRequest;
  onClose: () => void;
  onPendingSaved?: PendingSaved;
  onCorrected?: (receipt: AccountCorrectResponse) => void;
  /** A pot's monthly amount is kept: the one tried on its page is done. */
  onKept?: () => void;
};

type Correcting = { id: Id } & NonNullable<
  Extract<SheetView, { kind: "pending" }>["other"]
>;

/** The sheets that start on a figure the person may keep as it is. */
const PREFILLED: readonly SheetView["kind"][] = [
  "correct",
  "allocate",
  "monthly",
];

export function BalanceSheet(props: Props) {
  const { request } = props;
  const key =
    request.kind === "transfer"
      ? request.kind
      : `${request.kind}:${request.id}`;
  return <Editor key={key} {...props} />;
}

function Editor({
  request,
  onClose,
  onPendingSaved,
  onCorrected,
  onKept,
}: Props) {
  const correction = useRef<AccountCorrectResponse | null>(null);
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const { height, fontScale } = useWindowDimensions();
  const leaveAfterSave = useRef<CloseSheet | null>(null);
  const leaving = useRef(false);
  const [closing, setClosing] = useState(false);
  const [asking, setAsking] = useState(false);
  const store = useLocalStore();
  // _Autre montant_ on a transfer to make, as it was when it was asked.
  const [correcting, setCorrecting] = useState<Correcting | null>(null);
  const [transactionId] = useState(newId);
  const [draft, setDraft, latest] = useLatestState<
    SheetDraft & { prefilled?: boolean }
  >(() => ({
    request,
  }));
  const today = deviceToday();
  const read = useCallback(
    (state: LocalState) => sheetRead(state, today, transactionId, draft),
    [today, transactionId, draft],
  );
  const live = useBundle(read);
  // A local write can notify subscribers before its promise resolves. Keep
  // the submitted sheet on screen through the result and the native exit.
  const [submitted, setSubmitted] = useState<SheetView | null>(null);
  function close() {
    if (leaving.current) return;
    leaving.current = true;
    setClosing(true);
    leaveAfterSave.current?.(() => {
      // The detail should settle only after the native sheet has left.
      if (correction.current?.transaction) onCorrected?.(correction.current);
      onClose();
    });
  }

  const pending = usePendingTransfer((id, action) => {
    onPendingSaved?.(id, action);
    close();
  });
  const save = useAccountSave<{ potId: Id | null }>(
    async (store, { potId }) => {
      const attempt = latest();
      const current = sheetRead(
        store.state,
        deviceToday(),
        transactionId,
        attempt,
      );
      if (!current) return null;
      // Pressing a prefilled figure accepts what was actually shown. If
      // sync changed it before the next paint, let the user see it first.
      if (
        attempt.text === undefined &&
        PREFILLED.includes(current.kind) &&
        "text" in current &&
        live &&
        "text" in live &&
        current.text !== live.text
      )
        return null;
      // A refused write must keep the figure the user accepted, even
      // when the live balance changes. A first digit still replaces it.
      function accept(view: SheetView) {
        setSubmitted(view);
        if (
          attempt.text === undefined &&
          PREFILLED.includes(view.kind) &&
          "text" in view
        )
          setDraft({ ...attempt, text: view.text, prefilled: true });
      }
      if (current.kind === "correct") {
        if (!current.command) return null;
        accept(current);
        const { result, receipt } = await saveCorrection(
          store,
          current.command,
        );
        correction.current = result;
        return receipt;
      }
      if (current.kind === "monthly") {
        if (request.kind !== "monthly" || !current.valid) return null;
        const { lineId, amount } = current;
        if (amount === null) return null;
        accept(current);
        return saveDetail(
          store,
          { kind: "pot", id: request.id },
          { kind: "monthly", lineId, amount },
        );
      }
      const choice =
        current.kind === "transfer"
          ? current.valid
          : current.kind === "allocate"
            ? current.pots.find((p) => p.id === potId)
            : null;
      if (
        !choice?.command ||
        !choice.saved ||
        store.state.record("transaction", transactionId)
      )
        return null;
      accept(current);
      return saveWithUndo(store, choice.command, {
        message: choice.saved,
        undo: choice.undo,
      });
    },
    () => {
      if (request.kind === "monthly") onKept?.();
      close();
    },
  );
  const busy = closing || save.busy !== null || pending.busy !== null;
  const view = busy && submitted ? submitted : live;
  const dirty = draft.text !== undefined || draft.endpointEdited === true;
  const locked = () => leaving.current || save.isBusy() || pending.isBusy();
  useEffect(() => {
    if (live || busy || leaving.current) return;
    leaving.current = true;
    onClose();
    snackbar.show({
      message:
        request.kind === "pending"
          ? copy.goneTransfer
          : request.kind === "allocate"
            ? copy.gonePot
            : request.kind === "monthly"
              ? copy.goneLine
              : copy.goneAccount,
    });
  }, [live, busy, onClose, snackbar, request.kind]);
  if (correcting)
    return (
      <AmountSheet
        {...correcting.sheet}
        start={correcting.start}
        onDone={async (amount) => {
          await runOn(store, {
            type: "transfer.update",
            id: correcting.id,
            body: { amount },
          });
        }}
        onClose={onClose}
      />
    );
  if (!view) return null;

  const dismiss = () => {
    if (locked()) return;
    if (dirty) setAsking(true);
    else onClose();
  };
  if (asking)
    return (
      <DiscardDialog onKeep={() => setAsking(false)} onDiscard={onClose} />
    );

  const onKey = (key: SheetKey) => {
    if (view.kind === "pending" || locked()) return;
    const { text: figure, prefilled } = latest();
    const text = editAmount(
      prefilled ? undefined : figure,
      figure ?? view.text,
      key,
    );
    if (text === null) {
      haptic("reject");
      setDraft((before) => ({ ...before, refused: undefined }));
      return;
    }
    save.clearError();
    setDraft((before) => ({
      ...before,
      text,
      prefilled: false,
      refused: undefined,
    }));
  };

  const setEnds = (change: (draft: TransferDraft) => TransferDraft) => {
    if (view.kind !== "transfer" || locked()) return;
    save.clearError();
    setDraft((before) => {
      if (before.request.kind !== "transfer") return before;
      return {
        ...before,
        endpointEdited: true,
        request: { kind: "transfer", draft: change(before.request.draft) },
      };
    });
  };
  const select = (source: boolean, value: string) => {
    if (view.kind !== "transfer") return;
    const place = (source ? view.sources : view.places).find(
      (p) => p.value === value,
    );
    // The other side's own place turns the transfer round (AN-47).
    if (place)
      setEnds((d) => chooseTransferEnd(d, source ? "from" : "to", place));
  };

  const submit = (leave: CloseSheet, potId: Id | null = null) => {
    if (locked()) return;
    leaveAfterSave.current = leave;
    void save.submit({ potId });
  };
  /** Another sheet asks for it, once this one has left. */
  const correct = (leave: CloseSheet) => {
    if (view.kind !== "pending" || !view.other || locked()) return;
    leaving.current = true;
    const { id, other } = view;
    leave(() => setCorrecting({ id, ...other }));
  };
  const submitPending = (leave: CloseSheet, action: "done" | "ignore") => {
    if (view.kind !== "pending" || locked()) return;
    leaveAfterSave.current = leave;
    setSubmitted(view);
    void pending.submit(view.id, action, {
      title: view.title,
      amount: view.amount,
    });
  };
  // Keep the action in sight. On shorter windows or with enlarged type
  // the keypad scrolls with the fields so it cannot consume their viewport.
  const pinKeys = height >= breakpoint.medium && !stacksAt(fontScale);
  const keys =
    view.kind === "pending" ? null : (
      <AccountSheetKeys disabled={busy} onKey={onKey} />
    );
  const footer = (leave: CloseSheet) => {
    if (view.kind === "pending")
      return (
        <View style={styles.actions}>
          <Button
            variant="primary"
            label={view.done.label}
            disabled={busy}
            onPress={() => submitPending(leave, "done")}
          />
          {view.other ? (
            <Button
              variant="text"
              label={view.other.label}
              disabled={busy}
              onPress={() => correct(leave)}
            />
          ) : null}
          <Button
            variant="text"
            label={view.ignore.label}
            disabled={busy}
            onPress={() => submitPending(leave, "ignore")}
          />
        </View>
      );
    if (view.kind === "allocate") return pinKeys ? keys : null;
    return (
      <View style={styles.action}>
        <Button
          variant="primary"
          fullWidth={view.kind !== "correct"}
          style={view.kind === "correct" ? styles.correctionAction : undefined}
          label={view.kind === "transfer" ? copy.saveTransfer : view.button}
          disabled={
            busy || (view.kind === "correct" ? !view.command : !view.valid)
          }
          loading={busy && !closing}
          onPress={() => submit(leave)}
        />
        {pinKeys ? keys : null}
      </View>
    );
  };
  return (
    <InfoSheet
      title={view.title}
      closeLabel={copy.close}
      locked={busy ? true : dirty ? "outside" : false}
      onClose={dismiss}
      footer={footer}
    >
      {(leave) => (
        <View style={styles.body}>
          <FormError
            gap={space[3]}
            message={(save.error ?? pending.error)?.message ?? null}
            onRetry={
              pending.error
                ? pending.retry
                : () => {
                    if (save.error) submit(leave, save.error.action.potId);
                  }
            }
          />
          {view.kind === "pending" ? (
            <PendingDetails
              view={view}
              onExpense={(expense) => {
                if (locked()) return;
                leaving.current = true;
                leave(() => {
                  onClose();
                  openTransaction(expense);
                });
              }}
            />
          ) : (
            <>
              <AccountSheetAmount
                text={view.text}
                filled={draft.text === undefined || draft.prefilled === true}
                signed={view.kind === "correct" && view.signed}
                onKey={onKey}
                refused={refusal(view, draft)}
                onRefused={(message) => {
                  const { text } = view;
                  setDraft((before) => ({
                    ...before,
                    refused: { text, message },
                  }));
                }}
                disabled={busy}
              />
              {view.kind === "transfer" ? (
                <TransferEnds
                  gap={space[3]}
                  disabled={busy || view.to === null}
                  onTurn={() => setEnds(turnTransfer)}
                >
                  <SelectField
                    label={copy.from}
                    options={view.sources}
                    value={view.from}
                    onChange={(v) => select(true, v)}
                    disabled={busy}
                  />
                  <SelectField
                    label={copy.to}
                    options={view.places}
                    value={view.to}
                    onChange={(v) => select(false, v)}
                    disabled={busy}
                  />
                </TransferEnds>
              ) : null}
              {/* A cleared balance has no result. Reserve its lines so the
                  sheet stays under the user's fingers on the next key. */}
              {view.kind === "correct" ? (
                <View
                  style={{
                    alignItems: "center",
                    justifyContent: "center",
                    minHeight:
                      space[1] +
                      (stacksAt(fontScale) ? 3 : 2) *
                        Math.ceil(
                          textStyle("bodyMedium").lineHeight * fontScale,
                        ),
                  }}
                >
                  {view.hint ? (
                    <ResultStrip kind="real" sentence={view.hint} />
                  ) : null}
                </View>
              ) : (
                <Reveal open={Boolean(view.hint)} gap={space[3]}>
                  {view.hint ? (
                    <ResultStrip
                      kind={
                        view.kind !== "allocate" && view.valid
                          ? "planned"
                          : "real"
                      }
                      sentence={view.hint}
                    />
                  ) : null}
                </Reveal>
              )}
              <Reveal
                open={view.kind === "transfer" && Boolean(view.warning)}
                gap={space[3]}
              >
                <Text
                  style={[
                    textStyle("bodyMedium"),
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {copy.bankReminder}
                </Text>
              </Reveal>

              {view.kind === "allocate" ? (
                <PotChoices
                  view={view}
                  busy={busy}
                  onChoose={(id) => submit(leave, id)}
                />
              ) : null}
              {pinKeys ? null : keys}
            </>
          )}
        </View>
      )}
    </InfoSheet>
  );
}

function PotChoices({
  view,
  busy,
  onChoose,
}: {
  view: Extract<SheetView, { kind: "allocate" }>;
  busy: boolean;
  onChoose: (id: Id) => void;
}) {
  const tone = useTheme().group("mimosa");
  return (
    <View style={styles.choices}>
      {view.pots.map((pot) => {
        const disabled = busy || !pot.command;
        return (
          <RingPressable
            key={pot.id}
            ring={{ radius: corner.small }}
            accessibilityRole="button"
            accessibilityLabel={pot.name}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={() => onChoose(pot.id)}
            android_ripple={{
              color: withOpacity(tone.onContainer, motion.stateLayer.pressed),
            }}
            style={[
              styles.choice,
              {
                backgroundColor: tone.container,
                opacity: disabled ? motion.stateLayer.disabledContent : 1,
              },
            ]}
          >
            <Icon name={pot.icon as SymbolName} color={tone.onContainer} />
            <Text
              style={[
                textStyle("labelLarge"),
                styles.title,
                { color: tone.onContainer },
              ]}
            >
              {pot.name}
            </Text>
          </RingPressable>
        );
      })}
    </View>
  );
}

function PendingDetails({
  view,
  onExpense,
}: {
  view: Extract<SheetView, { kind: "pending" }>;
  onExpense: (id: Id) => void;
}) {
  const { colors, pocket } = useTheme();
  const { expenseId } = view;
  const reason = (
    <Text style={[textStyle("titleMedium"), { color: colors.onSurface }]}>
      {view.reason}
    </Text>
  );
  const text = [textStyle("bodyLarge"), { color: colors.onSurface }];
  const amount = [
    amountTextStyle("title", "planned"),
    { color: pocket.pencil },
  ];
  return (
    <>
      <View style={styles.row}>
        {expenseId && view.reason ? (
          <RingPressable
            ring={{ radius: corner.small }}
            accessibilityRole="button"
            accessibilityLabel={view.reason}
            hitSlop={{ top: space[3], bottom: space[3] }}
            onPress={() => onExpense(expenseId)}
          >
            {reason}
          </RingPressable>
        ) : (
          reason
        )}
        <Text
          style={
            view.expenseAmount
              ? [amountTextStyle("title", "real"), { color: pocket.ink }]
              : amount
          }
          accessibilityLabel={view.expenseAmount ? undefined : view.spoken}
        >
          {view.expenseAmount ?? view.amount}
        </Text>
      </View>
      <View
        style={[
          styles.row,
          styles.under,
          { borderTopColor: colors.outlineVariant },
        ]}
      >
        {view.label ? <Text style={text}>{view.label}</Text> : null}
        {view.expenseAmount ? (
          <Text style={amount} accessibilityLabel={view.spoken}>
            {view.amount}
          </Text>
        ) : null}
        <Text
          style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
        >
          {view.date}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  body: {
    paddingHorizontal: space[4],
    gap: space[3],
  },
  action: { gap: space[3] },
  correctionAction: { alignSelf: "center", maxWidth: "100%" },
  title: { flex: 1 },
  under: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space[2] },
  row: {
    minHeight: space[10],
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: space[2],
  },
  actions: {
    justifyContent: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space[2],
  },
  choices: { gap: space[2] },
  choice: {
    gap: space[3],
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.touchTarget,
    paddingHorizontal: space[3],
    paddingVertical: space[2],
    borderRadius: corner.small,
    overflow: "hidden",
  },
});
