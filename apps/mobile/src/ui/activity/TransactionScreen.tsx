// Expenses open as the form. Keep the read-only view for adjustments
// and records which can no longer be edited.

import {
  ACCOUNTS_COPY,
  ERROR_MESSAGES,
  type Id,
  type Transaction,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { syncLocalNow } from "@/data/local-store";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { textStyle } from "../fonts";
import { useStoreData } from "../home/store-data";
import { writes } from "../home/writes";
import { PocketFigure } from "../objects/PocketFigure";
import { rulesOrDefault } from "../plan/plan-data";
import { EmptyState } from "../pocket/EmptyState";
import { widenSeparators } from "../pocket/MoneyText";
import { settle } from "../settle";
import { Arrival, Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { BAR_MENU_ANCHOR } from "../system/OverflowMenu";
import { Reveal } from "../system/Reveal";
import { RingPressable } from "../system/RingPressable";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { ActivityAvatar } from "./ActivityAvatar";
import { ACTIVITY_COPY as C } from "./copy";
import { rowContext } from "./days";
import {
  canEditDetail,
  detailShown,
  findDetail,
  transactionDetail,
} from "./detail";
import { OperationMenu } from "./OperationMenu";
import { ReadRow } from "./ReadRow";
import { openPendingTransfers } from "./routes";
import { TransactionEditor } from "./TransactionEditor";
import { useDelete } from "./useDelete";
import { fetchedTransaction } from "./useOlderMonth";

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/activity");
}

export function TransactionScreen({ id }: { id: Id }) {
  const { data } = useStoreData();
  const { pocket } = useTheme();
  const remove = useDelete();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const insets = useSafeAreaInsets();
  // Deleted from here: keep showing it while the screen goes back.
  const leaving = useRef<Transaction | null>(null);
  const found = data
    ? findDetail(id, data.transactions, fetchedTransaction)
    : null;
  const tx = leaving.current ?? found?.tx;
  const editable = tx ? canEditDetail(tx, found?.fetched ?? false) : false;
  if (!data) return <Screen onBack={goBack} />;
  if (!tx || (!detailShown(tx, data.delivery[tx.id]) && !leaving.current))
    return (
      <Screen onBack={goBack}>
        <EmptyState icon="search_off" title={ERROR_MESSAGES.not_found} />
      </Screen>
    );
  const del = () => {
    leaving.current = tx;
    goBack();
    remove(tx);
  };
  if (editable) {
    const detail = transactionDetail(
      tx,
      rowContext(
        { ...data, rules: rulesOrDefault(data.rules, deviceToday()) },
        deviceToday(),
      ),
    );
    const failure =
      data.delivery[tx.id] === "failed" ? data.failures[tx.id] : undefined;
    return (
      <TransactionEditor
        key={tx.id}
        transaction={tx}
        data={data}
        leave={goBack}
        onDelete={del}
      >
        <Reveal open={failure !== undefined}>
          {failure ? (
            <FailedNote reason={failure.reason} onDelete={del} />
          ) : null}
        </Reveal>
        <Reveal open={Boolean(detail.pending)}>
          {detail.pending ? <PendingNote pending={detail.pending} /> : null}
        </Reveal>
        {detail.note ? (
          <Text style={[styles.note, { color: pocket.pencil }]}>
            {detail.note}
          </Text>
        ) : null}
      </TransactionEditor>
    );
  }
  return (
    <View style={styles.screen}>
      <Screen
        onBack={goBack}
        actions={
          <IconButton
            icon="more_vert"
            label={C.moreActions}
            onPress={() => setMenuOpen(true)}
          />
        }
      >
        <Detail data={data} tx={tx} onDelete={del} />
      </Screen>
      {menuOpen ? (
        // An adjustment's: the way to its correction (LG-71), _Supprimer_.
        <OperationMenu
          id={tx.id}
          anchor={[BAR_MENU_ANCHOR, { top: insets.top + size.topAppBarSmall }]}
          onDelete={del}
          onClose={closeMenu}
        />
      ) : null}
    </View>
  );
}

function Detail({
  data,
  tx,
  onDelete,
}: {
  data: LocalData;
  tx: Transaction;
  onDelete: () => void;
}) {
  const { colors, pocket } = useTheme();
  const today = deviceToday();
  const detail = useMemo(() => {
    const rules = rulesOrDefault(data.rules, today);
    return transactionDetail(tx, rowContext({ ...data, rules }, today));
  }, [data, tx, today]);
  const failure =
    data.delivery[tx.id] === "failed" ? data.failures[tx.id] : undefined;

  return (
    <ScreenScrollView contentContainerStyle={styles.content}>
      <Arrival>
        <Reveal open={failure !== undefined}>
          {failure ? (
            <FailedNote reason={failure.reason} onDelete={onDelete} />
          ) : null}
        </Reveal>
        <Arrive index={0} style={styles.head}>
          <ActivityAvatar avatar={detail.avatar} />
          <Text
            accessibilityRole="header"
            style={[
              textStyle("titleLarge"),
              styles.title,
              { color: colors.onSurface },
            ]}
          >
            {detail.title}
          </Text>
        </Arrive>
        <Arrive index={1} style={styles.amount}>
          {/* FA-13: the pocket's figure, big euros and small ",cents €". */}
          <PocketFigure
            cents={detail.amount.cents}
            kind="real"
            sign={detail.amount.sign}
            color={
              detail.amount.neutral ? colors.onSurfaceVariant : colors.onSurface
            }
          />
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: colors.onSurfaceVariant },
            ]}
          >
            {detail.kind}
          </Text>
        </Arrive>
        {detail.rows.map((row, i) => (
          <Arrive key={row.key} index={2 + i}>
            <ReadRow row={row} />
          </Arrive>
        ))}
        <Arrive index={2 + detail.rows.length}>
          <Reveal open={Boolean(detail.pending)}>
            {detail.pending ? <PendingNote pending={detail.pending} /> : null}
          </Reveal>
          {detail.note ? (
            <Text
              style={[
                textStyle("bodyMedium"),
                styles.note,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {detail.note}
            </Text>
          ) : null}
          <Text
            style={[
              textStyle("bodySmall"),
              styles.footer,
              { color: pocket.pencil },
            ]}
          >
            {detail.footer}
          </Text>
        </Arrive>
      </Arrival>
    </ScreenScrollView>
  );
}

/**
 * A pot payment's pending transfer (activity.md § Transaction detail): the
 * pending icon and _180 € à reprendre de la poche Voyage_ in pencil, which
 * opens it in Comptes (_Voir le virement à faire_), and _C’est fait_
 * (works offline: queued; snackbar _Virement noté_ with _Annuler_).
 */
function PendingNote({
  pending,
}: {
  pending: { id: Id; amount: number; text: string; spoken: string };
}) {
  const { colors, pocket } = useTheme();
  const snackbar = useSnackbar();
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const done = () => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    settle(writes.markTransferDone(pending.id, deviceToday(), pending.amount), {
      done: ({ transactionId }) => {
        haptic("confirm");
        snackbar.show({
          message: ACCOUNTS_COPY.doneMessage,
          action: {
            label: C.undo,
            onPress: () => settle(writes.undoTransferDone(transactionId)),
          },
        });
      },
      failed: () => {
        haptic("reject");
        saving.current = false;
        setBusy(false);
      },
    });
  };
  return (
    <View style={styles.pending}>
      <RingPressable
        ring={{ radius: corner.small, inside: true }}
        onPress={() => openPendingTransfers(pending.id)}
        accessibilityRole="button"
        accessibilityLabel={pending.spoken}
        accessibilityHint={ACCOUNTS_COPY.viewPending}
        accessibilityActions={[{ name: "done", label: ACCOUNTS_COPY.done }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "done") done();
        }}
        style={styles.row}
      >
        <Icon name="pending" color={colors.onSurfaceVariant} />
        <Text
          style={[
            textStyle("bodyLarge"),
            styles.value,
            { color: pocket.pencil },
          ]}
        >
          {widenSeparators(pending.text, textStyle("bodyLarge"))}
        </Text>
      </RingPressable>
      <View style={styles.pendingAction}>
        <Button
          variant="text"
          label={ACCOUNTS_COPY.done}
          disabled={busy}
          onPress={done}
        />
      </View>
    </View>
  );
}

/**
 * The failed operation's note (patterns § Offline; pocket-components §
 * Banner parts): `sync_problem`, _Pas envoyée_, the server's reason, then
 * _Réessayer_ and _Supprimer_ under the text, end-aligned.
 */
function FailedNote({
  reason,
  onDelete,
}: {
  reason: string;
  onDelete: () => void;
}) {
  const { colors } = useTheme();
  const [retrying, setRetrying] = useState(false);
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.banner, { backgroundColor: colors.surfaceContainerLow }]}
    >
      <View style={styles.bannerText}>
        <Icon name="sync_problem" color={colors.onSurfaceVariant} />
        <View style={styles.bannerBody}>
          <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
            {C.notSent}
          </Text>
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: colors.onSurfaceVariant },
            ]}
          >
            {reason}
          </Text>
        </View>
      </View>
      <View style={styles.bannerActions}>
        <Button variant="text" label={C.remove} onPress={onDelete} />
        <Button
          variant="text"
          flush="end"
          label={C.retry}
          loading={retrying}
          onPress={() => {
            setRetrying(true);
            settle(syncLocalNow(), { always: () => setRetrying(false) });
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: space[8] },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    paddingHorizontal: space[4],
    paddingTop: space[4],
  },
  title: { flex: 1 },
  amount: {
    paddingLeft: space[4] + size.avatar + space[4],
    paddingRight: space[4],
    paddingTop: space[4],
    paddingBottom: space[6],
    gap: space[1],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    minHeight: size.listOneLine,
    paddingHorizontal: space[4],
  },
  pending: { gap: 0 },
  pendingAction: { alignItems: "flex-end" },
  value: { flex: 3 },
  note: { paddingHorizontal: space[4], paddingTop: space[2] },
  footer: { paddingHorizontal: space[4], paddingTop: space[6] },
  banner: {
    marginHorizontal: space[4],
    marginTop: space[2],
    minHeight: size.listTwoLine,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderRadius: corner.large,
  },
  bannerText: { flexDirection: "row", gap: space[4] },
  bannerBody: { flex: 1, gap: space[1] },
  bannerActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: space[2],
  },
});
