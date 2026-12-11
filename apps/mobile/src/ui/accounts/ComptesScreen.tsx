// Comptes (accounts.md § Android layout, § States; Phase 4 Task MA1): under
// the bars' header (_Comptes_, _Soldes au 10 déc._, _· hors ligne_ offline,
// `more_vert` with _Comptes archivés_ and, without loans, _Ajouter un prêt_),
// _Virements à faire_ first (only when any), then _Comptes_, each savings
// account with its pots nested under it and _Non attribué_ last, so the
// parts add up to its balance (audit A1), then _Prêts_ (loans, then
// instalment purchases). Readable offline, balances with the queue applied;
// _C’est fait_ is queued like any operation. Home's _Voir_ lands here
// scrolled to _Virements à faire_.
import {
  ACCOUNT_KIND_LABELS,
  ACCOUNTS_COPY,
  type AccountKind,
  balancesAsOf,
  ERROR_MESSAGES,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { useIsFocused } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
  type ViewInstance,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccounts } from "@/data/accounts";
import { useLocalData } from "@/data/local";
import { refresh } from "@/data/sync";
import { deviceToday } from "@/data/today";
import { TitleHeader } from "../bars/Headers";
import { COPY } from "../copy";
import { textStyle } from "../fonts";
import { PLAN_COPY } from "../plan/copy";
import {
  BAR_MENU_ANCHOR,
  type MenuItem,
  OverflowMenu,
} from "../plan/OverflowMenu";
import { EmptyState } from "../pocket/EmptyState";
import { useSessionStore } from "../session-store";
import { Button } from "../system/Button";
import { IconButton } from "../system/IconButton";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useTheme } from "../theme";
import { PendingSheet } from "./AccountSheets";
import { comptesModel, type PendingItem } from "./comptes-model";
import {
  AccountRowItem,
  LoanRowItem,
  NEST_INDENT,
  PendingRow,
  PotRowItem,
  SectionButton,
  SectionTitle,
  UnassignedRowItem,
} from "./parts";
import {
  openAccount,
  openArchived,
  openLineEditor,
  openLoan,
  openNewAccount,
  openNewPot,
  openPot,
  showPendingRequest,
} from "./routes";
import { usePendingDone } from "./usePendingDone";
import { usePendingIgnore } from "./usePendingIgnore";

/** The account types _Ajouter un compte_ offers (loans have _Ajouter un prêt_). */
const NEW_ACCOUNT_KINDS: readonly AccountKind[] = [
  "current",
  "savings",
  "mealVoucher",
  "cash",
];

export function ComptesScreen() {
  const insets = useSafeAreaInsets();
  const { data, loading, error } = useLocalData();
  const acc = useAccounts();
  const today = deviceToday();
  const model = useMemo(
    () => (data ? comptesModel(data, acc, today) : null),
    [data, acc, today],
  );
  const { confirming, done } = usePendingDone();
  const { online: canIgnore, ignore, generation } = usePendingIgnore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [addMenu, setAddMenu] = useState<{ top: number; left: number } | null>(
    null,
  );
  const [openPending, setOpenPending] = useState<PendingItem | null>(null);
  const addButton = useRef<ViewInstance | null>(null);

  // Home's _Voir_: scroll to _Virements à faire_ once the section is laid out.
  const scroller = useRef<ScrollViewInstance | null>(null);
  const pendingY = useRef<number | null>(null);
  const [request] = useSessionStore(showPendingRequest);
  const handled = useRef(0);
  const focused = useIsFocused();
  const scrollToPending = () => {
    if (handled.current === request || !focused) return;
    if (pendingY.current === null) {
      // Nothing to do (no pending transfer): the top of the page.
      if (model && model.pending.length === 0) {
        handled.current = request;
        scroller.current?.scrollTo({ y: 0, animated: true });
      }
      return;
    }
    handled.current = request;
    scroller.current?.scrollTo({ y: pendingY.current, animated: true });
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on a new request or once laid out
  useEffect(scrollToPending, [request, focused, model?.pending.length]);

  const menu: MenuItem[] = (model?.menu ?? ["archived"]).map((item) =>
    item === "archived"
      ? { label: ACCOUNTS_COPY.sections.archived, onPress: openArchived }
      : { label: ACCOUNTS_COPY.addLoan, onPress: () => openNewAccount("loan") },
  );

  const header = (
    <TitleHeader
      title={COPY.tabs.accounts}
      subtitle={balancesAsOf(today)}
      sync={data}
      actions={
        <IconButton
          icon="more_vert"
          label={PLAN_COPY.moreActions}
          onPress={() => setMenuOpen(true)}
        />
      }
    />
  );

  return (
    <GestureHandlerRootView style={styles.screen}>
      <Screen header={header} tab="accounts">
        {!model ? (
          loading ? (
            // No cache yet (first launch): skeleton rows until the bootstrap.
            <ComptesSkeleton />
          ) : (
            // The first bootstrap failed with nothing cached (patterns §
            // Errors: whole screen failed, nothing cached).
            <EmptyState
              icon="cloud_off"
              title={error?.message ?? ERROR_MESSAGES.network}
              action={<RetryButton />}
            />
          )
        ) : (
          <ScreenScrollView
            ref={(node) => {
              scroller.current = node;
            }}
            contentContainerStyle={styles.content}
          >
            {model.pending.length > 0 ? (
              <View
                onLayout={(e) => {
                  pendingY.current = e.nativeEvent.layout.y;
                  scrollToPending();
                }}
              >
                <SectionTitle count={model.pending.length}>
                  {ACCOUNTS_COPY.sections.pending}
                </SectionTitle>
                <View style={styles.pendingList}>
                  {model.pending.map((item) => (
                    <PendingRow
                      key={`${item.id}:${generation(item.id)}`}
                      item={item}
                      confirming={confirming.has(item.id)}
                      online={canIgnore}
                      onDone={() => done(item.id)}
                      onIgnore={() => ignore(item)}
                      onOpen={() => setOpenPending(item)}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            <SectionTitle>{ACCOUNTS_COPY.sections.accounts}</SectionTitle>
            {model.accounts.map((item) => (
              <View key={item.id}>
                <AccountRowItem
                  item={item}
                  onPress={() => openAccount(item.id)}
                />
                {item.inAccount ? (
                  // The account's parts: a list inside its item, so the
                  // nesting is heard (accounts.md § Accessibility).
                  <View accessibilityRole="list">
                    {item.inAccount.pots.map((pot) => (
                      <PotRowItem
                        key={pot.id}
                        item={pot}
                        onPress={() => openPot(pot.id)}
                        onShowPending={() => {
                          const first = model.pending.find(
                            (p) => p.potId === pot.id,
                          );
                          if (first) setOpenPending(first);
                        }}
                      />
                    ))}
                    {item.inAccount.unassigned ? (
                      <UnassignedRowItem row={item.inAccount.unassigned} />
                    ) : null}
                  </View>
                ) : null}
              </View>
            ))}
            <View
              ref={addButton}
              collapsable={false}
              style={styles.startButton}
            >
              <SectionButton
                label={ACCOUNTS_COPY.addAccount}
                onPress={() =>
                  addButton.current?.measureInWindow((x, y, _w, h) =>
                    setAddMenu({ top: y + h, left: x }),
                  )
                }
              />
            </View>
            {model.hasPots ? (
              <SectionButton
                label={ACCOUNTS_COPY.createPot}
                onPress={() => openNewPot()}
              />
            ) : (
              <NoPots onCreate={() => openNewPot()} />
            )}

            {model.showLoans ? (
              <>
                <SectionTitle>{ACCOUNTS_COPY.sections.loans}</SectionTitle>
                {model.loans.map((item) => (
                  <LoanRowItem
                    key={item.id}
                    item={item}
                    onPress={() =>
                      item.kind === "loan"
                        ? openLoan(item.id)
                        : openLineEditor(item.id)
                    }
                  />
                ))}
                <SectionButton
                  label={ACCOUNTS_COPY.addLoan}
                  onPress={() => openNewAccount("loan")}
                />
              </>
            ) : null}
          </ScreenScrollView>
        )}
      </Screen>
      <OverflowMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        anchor={[BAR_MENU_ANCHOR, { top: insets.top + size.monthHeader }]}
        groups={[menu]}
      />
      <OverflowMenu
        open={addMenu !== null}
        onClose={() => setAddMenu(null)}
        anchor={
          addMenu
            ? { top: addMenu.top, left: addMenu.left, width: 1 }
            : { top: 0, left: 0, width: 1 }
        }
        groups={[
          NEW_ACCOUNT_KINDS.map((kind) => ({
            label: ACCOUNT_KIND_LABELS[kind],
            onPress: () => openNewAccount(kind),
          })),
        ]}
      />
      {openPending ? (
        <PendingSheet
          key={openPending.id}
          item={
            // The row as it is now (an edit elsewhere, a sync).
            model?.pending.find((p) => p.id === openPending.id) ?? openPending
          }
          onClose={() => setOpenPending(null)}
        />
      ) : null}
    </GestureHandlerRootView>
  );
}

/** No pots: _Pas encore de poche_, the sentence, _Créer une poche_ (accounts.md § States). */
function NoPots({ onCreate }: { onCreate: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
        {ACCOUNTS_COPY.noPotsTitle}
      </Text>
      <Text
        style={[textStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}
      >
        {ACCOUNTS_COPY.noPotsText}
      </Text>
      <View style={styles.emptyAction}>
        <Button
          variant="text"
          label={ACCOUNTS_COPY.createPot}
          onPress={onCreate}
        />
      </View>
    </View>
  );
}

/** _Réessayer_ after a failed first load: refetches, loading meanwhile. */
function RetryButton() {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="text"
      label={PLAN_COPY.retry}
      loading={busy}
      onPress={() => {
        setBusy(true);
        refresh()
          .catch(() => {})
          .finally(() => setBusy(false));
      }}
    />
  );
}

/**
 * Loading (first launch, no cache yet): skeleton rows per section, _Comptes_
 * with a savings account's pots nested under it, then _Prêts_.
 */
function ComptesSkeleton() {
  const { colors } = useTheme();
  const block = (
    width: number | `${number}%`,
    height: number,
    round = false,
  ) => (
    <View
      style={{
        width,
        height,
        borderRadius: round ? corner.full : corner.small,
        backgroundColor: colors.surfaceContainerHigh,
      }}
    />
  );
  const row = (key: string, nested = false) => (
    <View
      key={key}
      style={[styles.skeletonRow, nested ? styles.skeletonNested : null]}
    >
      {block(size.avatar, size.avatar, true)}
      <View style={styles.skeletonText}>
        {block(nested ? 112 : 140, 16)}
        {block(nested ? 160 : 200, nested ? 6 : 14)}
      </View>
    </View>
  );
  return (
    <View accessible accessibilityLabel={COPY.loading} style={styles.skeleton}>
      <View style={styles.skeletonSection}>
        {block(96, 20)}
        {row("current")}
        {row("savings")}
        {row("pot-1", true)}
        {row("pot-2", true)}
      </View>
      <View style={styles.skeletonSection}>
        {block(96, 20)}
        {row("loan")}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: space[8] },
  pendingList: { gap: space[2] },
  startButton: { alignSelf: "flex-start" },
  empty: { paddingHorizontal: space[4], gap: space[1] },
  emptyAction: { alignItems: "flex-start", marginStart: -space[3] },
  skeleton: { padding: space[4], gap: space[8] },
  skeletonSection: { gap: space[4] },
  skeletonRow: { flexDirection: "row", alignItems: "center", gap: space[4] },
  // From the account name's edge, as the nested rows (the skeleton's own
  // padding stands for the row's).
  skeletonNested: { paddingStart: NEST_INDENT - space[4] },
  skeletonText: { gap: space[2] },
});
