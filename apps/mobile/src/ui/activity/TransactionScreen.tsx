// The transaction screen (activity.md § Transaction detail): a pushed screen
// with `arrow_back`, _Modifier_ (`edit`) and `more_vert` holding _Supprimer_.
// The avatar and line (titleLarge), the amount (amount.display, ink), the
// kind and date, then read-only rows; tapping any row opens Add in edit mode
// too, except for what Add doesn't edit (an adjustment, a row fetched from
// a month older than the cache: `canEditDetail`). The footer says when it
// was added (bodySmall, pencil). A failed operation opens with a note at the
// top: _Pas envoyée_, the server's reason, and _Réessayer_ / _Supprimer_
// (patterns § Offline: failed operations).
// Deleting goes back to the list, where the snackbar offers _Annuler_.
//
// A pot payment's pending transfer shows under the rows, with _C’est fait_.
// Not here yet (reported): an adjustment's before and after balances, the
// closed-month note.
import {
  Box,
  Text as ComposeText,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuPopup,
} from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import {
  ACCOUNTS_COPY,
  ERROR_MESSAGES,
  type Id,
  type Transaction,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { syncLocalNow } from "@/data/local-store";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { textStyle } from "../fonts";
import { useStoreData } from "../home/store-data";
import { writes } from "../home/writes";
import { rulesOrDefault } from "../plan/plan-data";
import { EmptyState } from "../pocket/EmptyState";
import { MoneyText } from "../pocket/MoneyText";
import { settle } from "../settle";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { PocketHost } from "../system/PocketHost";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { ActivityAvatar } from "./ActivityAvatar";
import { ACTIVITY_COPY as C } from "./copy";
import { rowContext } from "./days";
import {
  canEditDetail,
  type DetailRow,
  detailShown,
  findDetail,
  transactionDetail,
} from "./detail";
import { openEdit, openPendingTransfers } from "./routes";
import { useDelete } from "./useDelete";
import { fetchedTransaction } from "./useOlderMonth";

function goBack() {
  if (router.canGoBack()) router.back();
}

export function TransactionScreen({ id }: { id: Id }) {
  const { data } = useStoreData();
  const remove = useDelete();
  const [menuOpen, setMenuOpen] = useState(false);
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
  return (
    <View style={styles.screen}>
      <Screen
        onBack={goBack}
        actions={
          <>
            {editable ? (
              <IconButton
                icon="edit"
                label={C.edit}
                onPress={() => openEdit(tx.id)}
              />
            ) : null}
            <IconButton
              icon="more_vert"
              label={C.moreActions}
              onPress={() => setMenuOpen(true)}
            />
          </>
        }
      >
        <Detail data={data} tx={tx} editable={editable} onDelete={del} />
      </Screen>
      <MoreMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onDelete={del}
      />
    </View>
  );
}

function Detail({
  data,
  tx,
  editable,
  onDelete,
}: {
  data: LocalData;
  tx: Transaction;
  /** _Modifier_ and the tap-to-edit rows (`canEditDetail`). */
  editable: boolean;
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
  const edit = editable ? () => openEdit(tx.id) : undefined;
  return (
    <ScreenScrollView contentContainerStyle={styles.content}>
      {failure ? (
        <FailedNote reason={failure.reason} id={tx.id} onDelete={onDelete} />
      ) : null}
      <View style={styles.head}>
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
      </View>
      <View style={styles.amount}>
        <MoneyText
          cents={detail.amount.cents}
          kind="real"
          amountStyle="display"
          sign={detail.amount.sign}
          style={
            detail.amount.neutral ? { color: colors.onSurfaceVariant } : null
          }
        />
        <Text
          style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
        >
          {detail.kind}
        </Text>
      </View>
      {detail.rows.map((row) => (
        <ReadRow key={row.key} row={row} onPress={edit} />
      ))}
      {detail.pending ? <PendingNote pending={detail.pending} /> : null}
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
    </ScreenScrollView>
  );
}

/** A read-only row: icon, label, value; tapping it opens edit mode (when Add edits it). */
function ReadRow({ row, onPress }: { row: DetailRow; onPress?: () => void }) {
  const { colors } = useTheme();
  const content = (
    <>
      <Icon name={row.icon} color={colors.onSurfaceVariant} />
      <Text
        style={[
          textStyle("bodyLarge"),
          styles.label,
          { color: colors.onSurfaceVariant },
        ]}
      >
        {row.label}
      </Text>
      <Text
        style={[
          textStyle("bodyLarge"),
          styles.value,
          { color: colors.onSurface },
        ]}
      >
        {row.value}
      </Text>
    </>
  );
  const label = `${row.label}, ${row.value}`;
  // Not editable: a plain view, not a disabled Pressable (TalkBack would say
  // _désactivé_).
  if (!onPress)
    return (
      <View accessible accessibilityLabel={label} style={styles.row}>
        {content}
      </View>
    );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={C.edit}
      style={styles.row}
    >
      {content}
    </Pressable>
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
  pending: { id: Id; text: string; spoken: string };
}) {
  const { colors, pocket } = useTheme();
  const snackbar = useSnackbar();
  const [busy, setBusy] = useState(false);
  const done = () => {
    if (busy) return;
    setBusy(true);
    haptic("confirm");
    settle(writes.markTransferDone(pending.id, deviceToday()), {
      done: ({ transactionId }) =>
        snackbar.show({
          message: ACCOUNTS_COPY.doneMessage,
          action: {
            label: C.undo,
            onPress: () => settle(writes.undoTransferDone(transactionId)),
          },
        }),
      failed: () => setBusy(false),
    });
  };
  return (
    <View style={styles.pending}>
      <Pressable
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
          {pending.text}
        </Text>
      </Pressable>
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
  id,
  onDelete,
}: {
  reason: string;
  id: Id;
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

/**
 * The menu of `more_vert` (_Plus d’actions_): _Supprimer_. Its Compose host
 * is a zero-height strip under the bar's end, outside the bar. On the
 * emulator, a host laid over the button (inside the bar's RNHostView, or
 * over it) took the taps meant for `more_vert` despite `pointerEvents`, so
 * the menu never opened. Anchored there, it opens under the button.
 */
function MoreMenu({
  open,
  onClose,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  onDelete: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const item = textStyle("labelLarge");
  return (
    <PocketHost
      style={[styles.menuAnchor, { top: insets.top + size.topAppBarSmall }]}
      pointerEvents="none"
    >
      <Box modifiers={[fillMaxSize()]}>
        <DropdownMenuPopup expanded={open} onDismissRequest={onClose}>
          <DropdownMenuGroup containerColor={colors.surfaceContainer}>
            <DropdownMenuItem
              shape={{ index: 0, count: 1 }}
              elementColors={{ textColor: colors.onSurface }}
              onClick={() => {
                onClose();
                onDelete();
              }}
            >
              <DropdownMenuItem.Text>
                <ComposeText
                  style={{
                    fontFamily: item.fontFamily,
                    fontSize: item.fontSize,
                  }}
                >
                  {C.remove}
                </ComposeText>
              </DropdownMenuItem.Text>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuPopup>
      </Box>
    </PocketHost>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // Under `more_vert`: the bar's last 48dp button and its 4dp end padding.
  menuAnchor: {
    position: "absolute",
    right: 0,
    width: size.touchTarget + space[1],
    height: 0,
  },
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
  label: { flex: 2 },
  pending: { gap: 0 },
  pendingAction: { alignItems: "flex-end" },
  value: { flex: 3 },
  note: { paddingHorizontal: space[4], paddingTop: space[2] },
  footer: { paddingHorizontal: space[4], paddingTop: space[6] },
  banner: {
    marginHorizontal: space[4],
    marginTop: space[2],
    minHeight: size.listTwoLine,
    paddingStart: space[4],
    paddingEnd: space[2],
    paddingVertical: space[3],
    borderRadius: corner.large,
  },
  bannerText: { flexDirection: "row", gap: space[4], paddingEnd: space[2] },
  bannerBody: { flex: 1, gap: space[1] },
  bannerActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: space[2],
  },
});
