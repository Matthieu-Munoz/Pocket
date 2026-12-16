import {
  type ComptesPot,
  type ComptesView,
  comptesPage,
  COMPTES_COPY as copy,
  formatMoney,
  HOME_COPY,
  type Id,
  type LocalState,
  spokenMoney,
  transferStart,
} from "@pocket/shared";
import { size, space, type as typography } from "@pocket/tokens";
import { router, useFocusEffect, useIsFocused } from "expo-router";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { BackHandler, StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useBundle, useLocalPhase } from "@/data/local-store";
import { deviceToday } from "@/data/today";
import { AHEAD_COPY } from "../ahead/ahead-model";
import { openProjection } from "../ahead/open-month";
import { textStyle } from "../fonts";
import { PLAN_COPY } from "../plan/copy";
import { FormError } from "../plan/FormError";
import { ConfirmDialog } from "../plan/PlanDialogs";
import { retryOpen } from "../plan/pocket-store";
import { EmptyState } from "../pocket/EmptyState";
import { widenSeparators } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { IconButton } from "../system/IconButton";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { AccountSheet, type AccountSheetRequest } from "./AccountSheet";
import { useAccountSave } from "./account-sheet-save";
import { ComptesDetailMenu, type DetailMenuItem } from "./ComptesDetailMenu";
import { type DetailAction, saveDetail } from "./comptes-detail-save";
import { DatedRows, DetailHeading, DetailRow } from "./DatedRows";
import { PotEditor, usePotTrial } from "./PotEditor";
import {
  openEditAccount,
  openEditPot,
  openLineEditor,
  openNewPot,
  openPot,
} from "./routes";

type Account = Extract<ComptesView["detail"], { kind: "account" }>;
type Props =
  | { kind: "account"; id: Id }
  | { kind: "pot"; id: Id; renderPot: (pot: ComptesPot) => ReactNode };

function back() {
  if (router.canGoBack()) router.back();
  else router.replace("/accounts");
}

export function ComptesDetail(props: Props) {
  return <Page key={`${props.kind}-${props.id}`} {...props} />;
}

function Page(props: Props) {
  const { kind, id } = props;
  const { pocket } = useTheme();
  const snackbar = useSnackbar();
  const focused = useIsFocused();
  const { phase } = useLocalPhase();
  const today = deviceToday();
  const read = useCallback(
    (state: LocalState) => comptesPage(state, today, { kind, id }),
    [today, kind, id],
  );
  const page = useBundle(read);
  const detail = page?.view.detail;
  const [menu, setMenu] = useState(false);
  const [asking, setAsking] = useState(false);
  const [request, setRequest] = useState<AccountSheetRequest | null>(null);
  const leaving = useRef(false);
  const { pot, step, cancel, latest } = usePotTrial(page);
  const save = useAccountSave<DetailAction>(
    (store, action) => saveDetail(store, { kind, id }, action),
    (action) => {
      if (action.kind === "archive") {
        leaving.current = true;
        back();
      }
      if (action.kind === "monthly") cancel();
    },
  );
  const busy = save.busy !== null;
  const gone = detail?.kind === "gone" ? detail.message : null;
  useEffect(() => {
    // Local archiving can notify subscribers before the write resolves.
    // A background refresh must never pop a different page off the stack.
    if (!focused || !gone || busy || leaving.current) return;
    leaving.current = true;
    back();
    snackbar.show({ message: gone });
  }, [focused, gone, busy, snackbar]);

  const consumeBack = () => {
    if (leaving.current || save.isBusy()) return true;
    if (menu) {
      setMenu(false);
      return true;
    }
    if (asking) {
      setAsking(false);
      return true;
    }
    if (latest()) {
      save.clearError();
      cancel();
      return true;
    }
    return false;
  };
  const handleBack = useRef(consumeBack);
  handleBack.current = consumeBack;
  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener("hardwareBackPress", () => {
        if (handleBack.current()) return true;
        if (router.canGoBack()) return false;
        leaving.current = true;
        back();
        return true;
      });
      return () => listener.remove();
    }, []),
  );
  function goBack() {
    if (consumeBack()) return;
    leaving.current = true;
    back();
  }
  if (!page || !detail || detail.kind === "gone") {
    return (
      <Screen onBack={goBack}>
        {phase === "failed" ? (
          <EmptyState
            icon="error"
            title={PLAN_COPY.storeFailed}
            action={
              <Button variant="text" label={copy.retry} onPress={retryOpen} />
            }
          />
        ) : null}
      </Screen>
    );
  }
  const transfer = transferStart(page.bundle, { kind, id });
  const send = () => {
    if (transfer) setRequest({ kind: "transfer", draft: transfer });
  };
  const items: DetailMenuItem[] = [];
  if (detail.kind === "account" && detail.visibility) {
    const { label, checked } = detail.visibility;
    items.push({
      label,
      checked,
      onPress: () =>
        void save.submit({ kind: "visibility", starred: !checked }),
    });
  }
  if (detail.kind === "pot") {
    if (transfer) items.push({ label: copy.transfer, onPress: send });
    const editor = detail.pot.editor;
    if (editor)
      items.push({
        label: HOME_COPY.editLine,
        onPress: () => openLineEditor(editor.lineId),
      });
    items.push({ label: AHEAD_COPY.seeProjection, onPress: openProjection });
  }
  items.push(
    {
      label: copy.edit,
      onPress: () =>
        kind === "account" ? openEditAccount(id) : openEditPot(id),
    },
    { label: copy.archive, onPress: () => setAsking(true) },
  );
  const name =
    detail.kind === "account" ? detail.account.name : detail.pot.name;
  const error = save.error ? (
    <FormError message={save.error.message} onRetry={save.retry} />
  ) : null;
  return (
    <GestureHandlerRootView style={styles.screen}>
      <Screen
        titleContent={
          <Text
            accessibilityRole="header"
            style={[
              textStyle("titleLarge"),
              { color: pocket.ink, flexShrink: 1 },
            ]}
          >
            {name}
          </Text>
        }
        onBack={goBack}
        actions={
          <View>
            <IconButton
              icon="more_vert"
              label={copy.actions}
              disabled={busy}
              onPress={() => setMenu(true)}
            />
            <ComptesDetailMenu
              open={menu}
              onClose={() => setMenu(false)}
              items={items}
            />
          </View>
        }
      >
        <ScreenScrollView>
          <View style={styles.body}>
            {save.error?.action.kind !== "monthly" ? error : null}
            {detail.kind === "account" ? (
              <AccountContent
                detail={detail}
                onAllocate={() => setRequest({ kind: "allocate", id })}
                onCorrect={() => setRequest({ kind: "correct", id })}
                onTransfer={transfer ? send : undefined}
                busy={busy}
              />
            ) : null}
            {pot && props.kind === "pot" ? (
              <PotEditor
                pot={pot}
                renderPot={props.renderPot}
                busy={busy}
                onStep={(direction) => {
                  if (save.isBusy()) return;
                  save.clearError();
                  step(direction);
                }}
                onKeep={() => {
                  const trial = latest();
                  if (trial) void save.submit({ kind: "monthly", ...trial });
                }}
                onCancel={() => {
                  if (!save.isBusy()) {
                    save.clearError();
                    cancel();
                  }
                }}
                error={
                  save.error?.action.kind === "monthly" &&
                  pot.editor?.change &&
                  pot.editor.lineId === save.error.action.lineId &&
                  pot.editor.amount === save.error.action.amount
                    ? error
                    : null
                }
              />
            ) : null}
            <DatedRows
              subject={{ kind, id }}
              upcoming={detail.kind === "account" ? detail.upcoming : null}
              history={detail.history}
            />
          </View>
        </ScreenScrollView>
      </Screen>
      {asking ? (
        <ConfirmDialog
          title={
            kind === "pot" ? copy.archivePot(name) : copy.archiveAccount(name)
          }
          confirm={copy.archive}
          cancel={copy.undo}
          onClose={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            void save.submit({ kind: "archive" });
          }}
        />
      ) : null}
      {request ? (
        <AccountSheet request={request} onClose={() => setRequest(null)} />
      ) : null}
    </GestureHandlerRootView>
  );
}

function AccountContent({
  detail,
  onCorrect,
  onAllocate,
  onTransfer,
  busy,
}: {
  detail: Account;
  onCorrect: () => void;
  onAllocate: () => void;
  onTransfer: (() => void) | undefined;
  busy: boolean;
}) {
  const { pocket } = useTheme();
  const { account, checked, savings } = detail;
  const [euros, cents] = account.amount.split(",");
  return (
    <>
      <View>
        <Text
          accessibilityLabel={spokenMoney(account.balance)}
          style={[styles.figure, { color: pocket.ink }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {widenSeparators(euros ?? "", styles.figure)}
          {cents ? <Text style={styles.cents}>{`,${cents}`}</Text> : null}
        </Text>
        {checked ? (
          <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
            {checked}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <Button
            label={copy.correct}
            variant="tonal"
            disabled={busy}
            onPress={onCorrect}
          />
          {onTransfer ? (
            <Button
              label={copy.transfer}
              variant="text"
              disabled={busy}
              onPress={onTransfer}
            />
          ) : null}
        </View>
      </View>
      {savings ? (
        <View>
          <DetailHeading label={copy.inAccount} />
          {savings.pots.map((pot) => (
            <DetailRow
              key={pot.id}
              label={pot.name}
              amount={pot.exactBalance}
              spoken={pot.spoken}
              onPress={() => openPot(pot.id)}
            />
          ))}
          <DetailRow
            label={savings.loose < 0 ? savings.looseText : copy.loose}
            amount={
              savings.loose < 0
                ? undefined
                : formatMoney(savings.loose, { centsMode: "always" })
            }
            spoken={savings.looseSpoken}
            onPress={savings.allocate && !busy ? onAllocate : undefined}
          />
          {!savings.pots.length ? (
            <Button
              label={copy.createPot}
              variant="text"
              onPress={() => openNewPot(account.id)}
            />
          ) : null}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: {
    width: "100%",
    maxWidth: 540,
    alignSelf: "center",
    paddingHorizontal: space[4],
    paddingBottom: space[6],
    gap: size.sectionGap,
  },
  actions: {
    marginTop: space[2],
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
  },
  figure: {
    fontFamily: "PocketHero-SemiBold",
    fontVariant: ["tabular-nums"],
    fontSize: typography.amount.balance.fontSize,
    lineHeight: typography.amount.balance.lineHeight,
    letterSpacing: typography.amount.balance.letterSpacing,
  },
  cents: {
    fontSize: typography.amount.balanceCents.fontSize,
    letterSpacing: typography.amount.balanceCents.letterSpacing,
  },
});
