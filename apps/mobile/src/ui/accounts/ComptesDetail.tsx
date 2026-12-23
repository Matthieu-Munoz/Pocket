import {
  type AccountCorrectResponse,
  type ComptesPot,
  type ComptesView,
  comptesPage,
  COMPTES_COPY as copy,
  formatMoney,
  HOME_COPY,
  type Id,
  type LocalState,
  transferStart,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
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
import { openProjection } from "../ahead/open-month";
import { textStyle } from "../fonts";
import { Arrival, Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { ConfirmDialog } from "../system/ConfirmDialog";
import { CrossFade } from "../system/CrossFade";
import { FormError } from "../system/FormError";
import { IconButton } from "../system/IconButton";
import { useLastShown } from "../system/last-shown";
import { type MenuItem, OverflowMenu } from "../system/OverflowMenu";
import { Reveal } from "../system/Reveal";
import { RowMotion } from "../system/RowMotion";
import { Screen, ScreenScrollView } from "../system/Screen";
import { StoreFailed } from "../system/StoreGate";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { AccountBalance } from "./AccountBalance";
import { useAccountSave } from "./account-sheet-save";
import { type AccountSheetRequest, BalanceSheet } from "./BalanceSheet";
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
  const now = useBundle(read);
  const current = now?.view.detail;
  const gone = current?.kind === "gone" ? current.message : null;
  // Archived or removed, the page leaves with its last content (M5).
  const page = useLastShown(now, gone === null);
  const detail = page?.view.detail;
  const [menu, setMenu] = useState(false);
  const [asking, setAsking] = useState(false);
  const [correction, setCorrection] = useState<AccountCorrectResponse | null>(
    null,
  );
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
  /** Nothing to press any more: a save runs, or the page is on its way out. */
  const off = busy || gone !== null;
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
        {phase === "failed" ? <StoreFailed /> : null}
      </Screen>
    );
  }
  const transfer = transferStart(page.bundle, { kind, id });
  const send = () => {
    if (transfer) setRequest({ kind: "transfer", draft: transfer });
  };
  const items: MenuItem[] = [];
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
    items.push({
      label: copy.monthsAhead,
      onPress: () => openProjection(id),
    });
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
  const failed = save.error;
  const elsewhere = failed?.action.kind === "monthly" ? null : failed;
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
              disabled={off}
              onPress={() => setMenu(true)}
            />
            <OverflowMenu
              open={menu && gone === null}
              onClose={() => setMenu(false)}
              groups={[items]}
              anchor={styles.menuAnchor}
            />
          </View>
        }
      >
        <ScreenScrollView>
          <Arrival>
            <View
              style={styles.body}
              pointerEvents={gone === null ? "auto" : "none"}
            >
              <FormError
                message={elsewhere?.message ?? null}
                gap={size.sectionGap}
                onRetry={save.retry}
              />
              {detail.kind === "account" ? (
                <AccountContent
                  detail={detail}
                  balance={
                    <AccountBalance
                      account={detail.account}
                      input={page.input}
                      focused={focused}
                      covered={request?.kind === "correct"}
                      correction={correction}
                    />
                  }
                  onAllocate={() => setRequest({ kind: "allocate", id })}
                  onCorrect={() => setRequest({ kind: "correct", id })}
                  onTransfer={transfer ? send : undefined}
                  busy={off}
                />
              ) : null}
              {pot && props.kind === "pot" ? (
                <PotEditor
                  pot={pot}
                  renderPot={props.renderPot}
                  busy={off}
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
                    <FormError
                      message={
                        failed?.action.kind === "monthly" &&
                        pot.editor?.change &&
                        pot.editor.lineId === failed.action.lineId &&
                        pot.editor.amount === failed.action.amount
                          ? failed.message
                          : null
                      }
                      onRetry={save.retry}
                    />
                  }
                />
              ) : null}
              <DatedRows
                subject={{ kind, id }}
                from={2}
                upcoming={detail.kind === "account" ? detail.upcoming : null}
                history={detail.history}
              />
            </View>
          </Arrival>
        </ScreenScrollView>
      </Screen>
      {asking && gone === null ? (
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
      {request && gone === null ? (
        <BalanceSheet
          request={request}
          onCorrected={setCorrection}
          onClose={() => setRequest(null)}
        />
      ) : null}
    </GestureHandlerRootView>
  );
}

function AccountContent({
  detail,
  balance,
  onCorrect,
  onAllocate,
  onTransfer,
  busy,
}: {
  detail: Account;
  balance: ReactNode;
  onCorrect: () => void;
  onAllocate: () => void;
  onTransfer: (() => void) | undefined;
  busy: boolean;
}) {
  const { pocket } = useTheme();
  const { account, checked, savings } = detail;
  return (
    <>
      <Arrive index={0}>
        {balance}
        <Reveal open={Boolean(checked)}>
          <CrossFade value={checked ?? ""} quiet>
            <Text style={[textStyle("bodyMedium"), { color: pocket.pencil }]}>
              {checked}
            </Text>
          </CrossFade>
        </Reveal>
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
      </Arrive>
      {savings ? (
        <Arrive index={1}>
          <DetailHeading label={copy.inAccount} />
          <RowMotion scope={account.id}>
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
              key="loose"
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
                key="create"
                label={copy.createPot}
                variant="text"
                flush="start"
                onPress={() => openNewPot(account.id)}
              />
            ) : null}
          </RowMotion>
        </Arrive>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  // Under the bar's `more_vert`, the bar's last 48dp button.
  menuAnchor: { right: 0, top: size.touchTarget, width: size.touchTarget },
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
});
