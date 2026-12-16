import {
  ModalBottomSheet,
  type ModalBottomSheetRef,
  RNHostView,
} from "@expo/ui/jetpack-compose";
import {
  COMPTES_COPY as copy,
  correctionSaved,
  type Id,
  type LocalState,
  newId,
} from "@pocket/shared";
import { corner, elevation, motion, size, space } from "@pocket/tokens";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBundle } from "@/data/local-store";
import { deviceToday } from "@/data/today";
import { DiscardDialog } from "../add/sheets";
import { useLatestState } from "../add/useLatestState";
import { amountTextStyle, textStyle } from "../fonts";
import { FormError } from "../plan/FormError";
import { runOn } from "../plan/local-api";
import { ResultStrip } from "../pocket/ResultStrip";
import { closeAfter } from "../settle";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { Icon, type SymbolName } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import {
  SHEET_BOTTOM,
  SHEET_HANDLE,
  sheetMaxHeight,
  sheetWidth,
} from "../system/keyboard";
import { PocketHost } from "../system/PocketHost";
import { ScrollPress } from "../system/Pressable";
import { RingPressable } from "../system/RingPressable";
import { SelectField } from "../system/SelectField";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { AccountSheetAmount, AccountSheetKeys } from "./AccountSheetKeys";
import {
  type AccountSheetRequest,
  editAmount,
  type SheetDraft,
  type SheetKey,
  type SheetView,
  sheetRead,
} from "./account-sheet-model";
import {
  type PendingSaved,
  useAccountSave,
  usePendingTransfer,
} from "./account-sheet-save";

export type { AccountSheetRequest };

type Props = {
  request: AccountSheetRequest;
  onClose: () => void;
  onPendingSaved?: PendingSaved;
};

export function AccountSheet(props: Props) {
  const { request } = props;
  const key =
    request.kind === "transfer"
      ? request.kind
      : `${request.kind}:${request.id}`;
  return <Editor key={key} {...props} />;
}

function Editor({ request, onClose, onPendingSaved }: Props) {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const native = useRef<ModalBottomSheetRef>(null);
  const leaving = useRef(false);
  const [closing, setClosing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [transactionId] = useState(newId);
  const [draft, setDraft, latest] = useLatestState<SheetDraft>(() => ({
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
    const sheet = native.current;
    closeAfter(sheet ? () => sheet.hide() : undefined, onClose);
  }

  const pending = usePendingTransfer(
    (id, action) => {
      onPendingSaved?.(id, action);
      close();
    },
    live?.kind === "pending" ? live : undefined,
  );
  const save = useAccountSave<{ potId: Id | null }>(
    async (store, { potId }) => {
      const current = sheetRead(
        store.state,
        deviceToday(),
        transactionId,
        latest(),
      );
      if (!current) return null;
      // Pressing a prefilled figure accepts what was actually shown. If
      // sync changed it before the next paint, let the user see it first.
      if (
        latest().text === undefined &&
        (current.kind === "correct" || current.kind === "allocate") &&
        live &&
        "text" in live &&
        current.text !== live.text
      )
        return null;
      setSubmitted(current);
      if (current.kind === "correct") {
        if (!current.command) return null;
        const result = await runOn<"account.correct">(store, current.command);
        return correctionSaved(result);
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
      await runOn<"transaction.upsert">(store, choice.command);
      return { message: choice.saved, undo: choice.undo };
    },
    close,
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
            : copy.goneAccount,
    });
  }, [live, busy, onClose, snackbar, request.kind]);
  if (!view) return null;

  const dismiss = (nativeDismiss = false) => {
    if (locked()) return;
    if (dirty) setAsking(true);
    else if (nativeDismiss) onClose();
    else close();
  };
  if (asking)
    return (
      <DiscardDialog onKeep={() => setAsking(false)} onDiscard={onClose} />
    );

  const onKey = (key: SheetKey) => {
    if (view.kind === "pending" || locked()) return;
    const text = editAmount(latest().text, latest().text ?? view.text, key);
    if (text === null) {
      haptic("reject");
      return;
    }
    save.clearError();
    setDraft((before) => ({ ...before, text }));
  };

  const select = (source: boolean, value: string) => {
    if (view.kind !== "transfer" || locked()) return;
    const place = view.places.find((p) => p.value === value);
    if (!place) return;
    save.clearError();
    setDraft((before) => {
      if (before.request.kind !== "transfer") return before;
      const chosen = source
        ? { accountId: place.accountId, potId: place.potId }
        : { toAccountId: place.accountId, toPotId: place.potId };
      return {
        ...before,
        endpointEdited: true,
        request: {
          kind: "transfer",
          draft: { ...before.request.draft, ...chosen },
        },
      };
    });
  };

  const submit = (potId: Id | null = null) => {
    if (locked()) return;
    void save.submit({ potId });
  };
  const submitPending = (action: "done" | "ignore") => {
    if (view.kind !== "pending" || locked()) return;
    setSubmitted(view);
    void pending.submit(view.id, action);
  };
  const maximum = sheetMaxHeight({
    window: height,
    top: insets.top,
    bottom: insets.bottom,
    chrome: SHEET_HANDLE + SHEET_BOTTOM,
    keyboard: 0,
  });
  return (
    <ScrollPress on={false}>
      <PocketHost style={styles.host} pointerEvents="none">
        <ModalBottomSheet
          ref={native}
          skipPartiallyExpanded
          onDismissRequest={() => dismiss(true)}
          sheetGesturesEnabled={!dirty && !busy}
          properties={{
            shouldDismissOnBackPress: !busy,
            shouldDismissOnClickOutside: !dirty && !busy,
          }}
          containerColor={colors.surfaceContainerLow}
          scrimColor={withOpacity(colors.scrim, elevation.scrimOpacity)}
        >
          <RNHostView matchContents={{ vertical: true }}>
            <ScrollPress>
              <ScrollView
                nestedScrollEnabled
                style={{ width: sheetWidth(width), maxHeight: maximum }}
                contentContainerStyle={styles.body}
              >
                <View style={styles.heading}>
                  <Text
                    accessibilityRole="header"
                    style={[
                      textStyle("headlineSmall"),
                      styles.title,
                      { color: colors.onSurface },
                    ]}
                  >
                    {view.title}
                  </Text>
                  <IconButton
                    icon="close"
                    label={copy.close}
                    disabled={busy}
                    onPress={() => dismiss()}
                  />
                </View>
                <FormError
                  message={(save.error ?? pending.error)?.message ?? null}
                  onRetry={view.kind === "pending" ? pending.retry : save.retry}
                />
                {view.kind === "pending" ? (
                  <>
                    <PendingDetails view={view} />
                    <View style={styles.actions}>
                      <Button
                        variant="primary"
                        label={view.done.label}
                        disabled={busy}
                        onPress={() => submitPending("done")}
                      />
                      <Button
                        variant="text"
                        label={view.ignore.label}
                        disabled={busy}
                        onPress={() => submitPending("ignore")}
                      />
                    </View>
                  </>
                ) : (
                  <>
                    <AccountSheetAmount
                      text={view.text}
                      signed={view.kind === "correct" && view.signed}
                      onKey={onKey}
                      disabled={busy}
                    />
                    {view.kind === "transfer" ? (
                      <>
                        <SelectField
                          label={copy.from}
                          options={view.places}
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
                      </>
                    ) : null}
                    {view.hint ? (
                      <ResultStrip
                        kind={
                          view.kind === "transfer" && view.valid
                            ? "planned"
                            : "real"
                        }
                        sentence={view.hint}
                      />
                    ) : null}
                    {view.kind === "transfer" && view.warning ? (
                      <Text
                        style={[
                          textStyle("bodyMedium"),
                          { color: colors.onSurfaceVariant },
                        ]}
                      >
                        {copy.bankReminder}
                      </Text>
                    ) : null}
                    {view.kind === "allocate" ? (
                      <PotChoices view={view} busy={busy} onChoose={submit} />
                    ) : (
                      <Button
                        variant="primary"
                        fullWidth
                        label={
                          view.kind === "transfer"
                            ? copy.saveTransfer
                            : view.button
                        }
                        disabled={
                          busy ||
                          (view.kind === "transfer"
                            ? !view.valid
                            : !view.command)
                        }
                        loading={busy && !closing}
                        onPress={() => submit()}
                      />
                    )}
                    <AccountSheetKeys disabled={busy} onKey={onKey} />
                  </>
                )}
              </ScrollView>
            </ScrollPress>
          </RNHostView>
        </ModalBottomSheet>
      </PocketHost>
    </ScrollPress>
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
}: {
  view: Extract<SheetView, { kind: "pending" }>;
}) {
  const { colors, pocket } = useTheme();
  const text = [textStyle("bodyLarge"), { color: colors.onSurface }];
  const amount = [
    amountTextStyle("title", "planned"),
    { color: pocket.pencil },
  ];
  return (
    <>
      <View style={styles.row}>
        <Text style={[textStyle("titleMedium"), { color: colors.onSurface }]}>
          {view.reason}
        </Text>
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
  host: { position: "absolute", width: 1, height: 1 },
  body: {
    paddingHorizontal: space[4],
    paddingBottom: SHEET_BOTTOM,
    gap: space[3],
  },
  heading: { flexDirection: "row", alignItems: "center", gap: space[2] },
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
