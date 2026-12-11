// Account, pot and loan details (accounts.md § Account detail, § Pot
// detail, § Loan detail): the small TopAppBar with the name and `more_vert`,
// the balance in amount.display ink, then the sections. Readable offline
// with the queue applied; structure writes (archive, edits) are online.
import {
  ACCOUNTS_COPY,
  accountRowView,
  ERROR_MESSAGES,
  type Id,
} from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { type ReactNode, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccounts } from "@/data/accounts";
import { api } from "@/data/api";
import { useLocalData } from "@/data/local";
import { refresh } from "@/data/sync";
import { deviceToday } from "@/data/today";
import { AHEAD_COPY } from "../ahead/ahead-model";
import { openProjection } from "../ahead/open-month";
import { amountTextStyle, textStyle } from "../fonts";
import { PLAN_COPY } from "../plan/copy";
import {
  BAR_MENU_ANCHOR,
  type MenuItem,
  OverflowMenu,
} from "../plan/OverflowMenu";
import { useOnline, writeErrorMessage } from "../plan/useOnline";
import { EmptyState } from "../pocket/EmptyState";
import { MoneyText, widenSeparators } from "../pocket/MoneyText";
import { settle } from "../settle";
import { Button } from "../system/Button";
import { Icon } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { CorrectSheet, PendingSheet } from "./AccountSheets";
import { ArchivedPotRow } from "./ArchivedPots";
import {
  type ArchivedAccountEntry,
  archivedAccountEntries,
  archivedPotView,
  unarchivePotSteps,
} from "./archived-model";
import { ACCOUNT_ICONS, type PendingItem, potAvatar } from "./comptes-model";
import { accountDetail, loanDetail, potDetail } from "./detail-model";
import {
  AccountRowItem,
  FactRow,
  HistoryList,
  PendingRow,
  PotAvatar,
  PotBar,
  SectionTitle,
} from "./parts";
import {
  openEditAccount,
  openEditPot,
  openLineEditor,
  openPayWithPot,
  openPot,
  openTransaction,
  openTransferFrom,
} from "./routes";
import { usePendingDone } from "./usePendingDone";
import { usePendingIgnore } from "./usePendingIgnore";

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/accounts");
}

/** The detail frame: bar, overflow, scrolling body, the overflow menu. */
function DetailFrame({
  title,
  menu,
  children,
}: {
  title: string;
  menu: MenuItem[];
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  return (
    <GestureHandlerRootView style={styles.screen}>
      <Screen
        title={title}
        onBack={goBack}
        actions={
          menu.length > 0 ? (
            <IconButton
              icon="more_vert"
              label={PLAN_COPY.moreActions}
              onPress={() => setOpen(true)}
            />
          ) : null
        }
      >
        <ScreenScrollView contentContainerStyle={styles.content}>
          {children}
        </ScreenScrollView>
      </Screen>
      <OverflowMenu
        open={open}
        onClose={() => setOpen(false)}
        anchor={[BAR_MENU_ANCHOR, { top: insets.top + size.topAppBarSmall }]}
        groups={[menu]}
      />
    </GestureHandlerRootView>
  );
}

function NotFound() {
  return (
    <Screen onBack={goBack}>
      <EmptyState icon="search_off" title={ERROR_MESSAGES.not_found} />
    </Screen>
  );
}

/** The figure at the top: amount.display ink, its caption under it. */
function Hero({
  cents,
  caption,
  note,
  loan = false,
  leading,
}: {
  cents: number;
  caption: string | null;
  note?: string | null;
  loan?: boolean;
  leading?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.hero}>
      {leading}
      <MoneyText
        cents={cents}
        kind="real"
        amountStyle="display"
        sign={loan ? "none" : "negativeOnly"}
        centsMode="always"
      />
      {caption ? (
        <Text
          style={[textStyle("bodyLarge"), { color: colors.onSurfaceVariant }]}
        >
          {caption}
        </Text>
      ) : null}
      {note ? (
        <Text
          style={[textStyle("bodySmall"), { color: colors.onSurfaceVariant }]}
        >
          {note}
        </Text>
      ) : null}
    </View>
  );
}

/** Archive with undo (_Compte archivé_, _Annuler_), online. */
function useArchive() {
  const snackbar = useSnackbar();
  return (id: Id) =>
    settle(
      (async () => {
        await api.accountsArchive({ params: { id } });
        await refresh().catch(() => {});
      })(),
      {
        done: () => {
          goBack();
          snackbar.show({
            message: ACCOUNTS_COPY.accountArchived,
            action: {
              label: PLAN_COPY.undo,
              onPress: () =>
                settle(
                  (async () => {
                    await api.accountsUnarchive({ params: { id } });
                    await refresh().catch(() => {});
                  })(),
                  {
                    failed: (e) =>
                      snackbar.show({ message: writeErrorMessage(e) }),
                  },
                ),
            },
          });
        },
        failed: (e) => snackbar.show({ message: writeErrorMessage(e) }),
      },
    );
}

// ---- account ----

export function AccountDetailScreen({ id }: { id: Id }) {
  const { data } = useLocalData();
  const acc = useAccounts();
  const online = useOnline();
  const snackbar = useSnackbar();
  const archive = useArchive();
  const today = deviceToday();
  const detail = useMemo(
    () => (data ? accountDetail(data, acc, id, today) : null),
    [data, acc, id, today],
  );
  const [correcting, setCorrecting] = useState(false);
  if (!data) return <Screen onBack={goBack} />;
  if (!detail) return <NotFound />;
  const { account } = detail;
  const archived = account.archivedAt !== null;
  const offline = () => snackbar.show({ message: ACCOUNTS_COPY.onlineOnly });
  const menu: MenuItem[] = archived
    ? []
    : [
        {
          label: ACCOUNTS_COPY.edit,
          onPress: () => (online ? openEditAccount(id) : offline()),
        },
        {
          label: ACCOUNTS_COPY.archive,
          onPress: () => (online ? archive(id) : offline()),
        },
      ];
  return (
    <>
      <DetailFrame title={account.name} menu={menu}>
        <Hero
          cents={account.balance}
          caption={
            archived
              ? `${detail.kindLabel}, ${ACCOUNTS_COPY.archived.toLocaleLowerCase("fr-FR")}`
              : detail.kindLabel
          }
          note={detail.checked}
        />
        {!archived ? (
          <View style={styles.buttons}>
            <Button
              variant="tonal"
              label={ACCOUNTS_COPY.correct.title}
              onPress={() => setCorrecting(true)}
            />
            <Button
              variant="secondary"
              label={ACCOUNTS_COPY.transfer}
              onPress={() => openTransferFrom(id)}
            />
          </View>
        ) : null}
        {detail.inAccount ? (
          <>
            <SectionTitle>{ACCOUNTS_COPY.sections.inAccount}</SectionTitle>
            {detail.inAccount.pots.map((p) => (
              <ListRow
                key={p.id}
                leading={<PotAvatar look={p.avatar} />}
                title={p.name}
                trailing={
                  <MoneyText cents={p.balance} kind="real" centsMode="always" />
                }
                sub={p.owedNote}
                subTone="pencil"
                onPress={() => openPot(p.id)}
              />
            ))}
            <ListRow
              leading={<View style={styles.avatarSpace} />}
              title={ACCOUNTS_COPY.unassigned}
              trailing={
                <MoneyText
                  cents={detail.inAccount.unassigned}
                  kind="real"
                  centsMode="always"
                />
              }
            />
          </>
        ) : null}
        <History days={detail.history} />
      </DetailFrame>
      {correcting ? (
        <CorrectSheet
          accountId={id}
          name={account.name}
          current={account.balance}
          loan={false}
          onClose={() => setCorrecting(false)}
        />
      ) : null}
    </>
  );
}

function History({
  days,
  title = ACCOUNTS_COPY.sections.history,
}: {
  days: Parameters<typeof HistoryList>[0]["days"];
  title?: string;
}) {
  if (days.length === 0) return null;
  return (
    <>
      <SectionTitle>{title}</SectionTitle>
      <HistoryList days={days} onOpen={openTransaction} />
    </>
  );
}

/** A one- or two-line list row (pots in an account, feeding lines). */
function ListRow({
  leading,
  title,
  trailing,
  sub,
  subTone = "muted",
  onPress,
  spoken,
}: {
  leading: ReactNode;
  title: string;
  trailing?: ReactNode;
  sub?: string | null;
  subTone?: "muted" | "pencil";
  onPress?: () => void;
  spoken?: string;
}) {
  const theme = useTheme();
  const body = (
    <>
      {leading}
      <View style={styles.rowText}>
        <View style={styles.rowTop}>
          <Text
            style={[
              textStyle("bodyLarge"),
              styles.grow,
              { color: theme.colors.onSurface },
            ]}
          >
            {title}
          </Text>
          {trailing}
        </View>
        {sub ? (
          <Text
            style={[
              textStyle("bodyMedium"),
              {
                color:
                  subTone === "pencil"
                    ? theme.pocket.pencil
                    : theme.colors.onSurfaceVariant,
              },
            ]}
          >
            {sub}
          </Text>
        ) : null}
      </View>
    </>
  );
  if (!onPress)
    return (
      <View accessible accessibilityLabel={spoken} style={styles.row}>
        {body}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken}
      onPress={onPress}
      android_ripple={{
        color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
      }}
      style={styles.row}
    >
      {body}
    </Pressable>
  );
}

// ---- pot ----

export function PotDetailScreen({ id }: { id: Id }) {
  const theme = useTheme();
  const { data } = useLocalData();
  const acc = useAccounts();
  const online = useOnline();
  const snackbar = useSnackbar();
  const today = deviceToday();
  const detail = useMemo(
    () => (data ? potDetail(data, acc, id, today) : null),
    [data, acc, id, today],
  );
  const { confirming, done } = usePendingDone();
  const { online: canIgnore, ignore, generation } = usePendingIgnore();
  const [openPending, setOpenPending] = useState<PendingItem | null>(null);
  if (!data) return <Screen onBack={goBack} />;
  if (!detail) return <NotFound />;
  const { pot, view } = detail;
  const muted = theme.colors.onSurfaceVariant;
  const accent = detail.avatar.color
    ? theme.group(detail.avatar.color).accent
    : theme.colors.primary;
  const feeding = detail.fedBy[0];
  const menu: MenuItem[] = [
    {
      label: ACCOUNTS_COPY.edit,
      onPress: () =>
        online
          ? openEditPot(id)
          : snackbar.show({ message: ACCOUNTS_COPY.onlineOnly }),
    },
  ];
  return (
    <>
      <DetailFrame title={pot.name} menu={menu}>
        <Hero
          leading={<PotAvatar look={detail.avatar} />}
          cents={pot.balance}
          caption={null}
        />
        <View style={styles.potBody}>
          {view.targetDetail ? (
            <Text
              style={[textStyle("bodyLarge"), { color: theme.pocket.pencil }]}
            >
              {widenSeparators(view.targetDetail, textStyle("bodyLarge"))}
            </Text>
          ) : null}
          {/* What is owed back is the bar's dashed part and the transfer's
              row below, shown once (accounts.md § Pot detail, audit A2). */}
          {view.bar ? <PotBar bar={view.bar} accent={accent} /> : null}
          {view.projection ? (
            <Text
              style={[
                textStyle("bodyMedium"),
                {
                  color:
                    view.projection.tone === "ink"
                      ? theme.pocket.ink
                      : theme.pocket.pencil,
                },
              ]}
            >
              {widenSeparators(view.projection.text, textStyle("bodyMedium"))}
            </Text>
          ) : null}
          {view.fact ? (
            <Text
              style={[
                textStyle("bodyMedium"),
                { color: theme.colors.onSurface },
              ]}
            >
              {widenSeparators(view.fact.text, textStyle("bodyMedium"))}
            </Text>
          ) : null}
          {view.fact && feeding ? (
            <View style={styles.textButton}>
              <Button
                variant="text"
                label={ACCOUNTS_COPY.changeSavings}
                onPress={() => openLineEditor(feeding.lineId)}
              />
            </View>
          ) : null}
          <View style={styles.textButton}>
            <Button
              variant="text"
              label={AHEAD_COPY.seeProjection}
              onPress={openProjection}
            />
          </View>
        </View>
        {detail.pending.length > 0 ? (
          <View style={styles.pendingList}>
            {detail.pending.map((item) => (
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
        ) : null}
        <View style={styles.payButton}>
          <Button
            variant="tonal"
            label={ACCOUNTS_COPY.payWithPot}
            disabled={view.empty}
            onPress={() => openPayWithPot(id)}
          />
          {view.empty ? (
            <Text style={[textStyle("bodySmall"), { color: muted }]}>
              {ACCOUNTS_COPY.potEmpty}
            </Text>
          ) : null}
        </View>
        {detail.fedBy.length > 0 ? (
          <>
            <SectionTitle>{ACCOUNTS_COPY.sections.fedBy}</SectionTitle>
            {detail.fedBy.map((line) => (
              <ListRow
                key={line.lineId}
                leading={<LineIcon name="savings" />}
                title={line.name}
                trailing={
                  <Text
                    style={[
                      amountTextStyle("body", "planned"),
                      { color: theme.pocket.pencil },
                    ]}
                  >
                    {line.amount}
                  </Text>
                }
                sub={line.schedule}
                spoken={`${line.name}, ${line.amount}, ${line.schedule}`}
                onPress={() => openLineEditor(line.lineId)}
              />
            ))}
          </>
        ) : null}
        {detail.pays.length > 0 ? (
          <>
            <SectionTitle>{ACCOUNTS_COPY.sections.pays}</SectionTitle>
            {detail.pays.map((line) => (
              <ListRow
                key={line.lineId}
                leading={<LineIcon name="receipt_long" />}
                title={line.label}
                spoken={line.label}
                onPress={() => openLineEditor(line.lineId)}
              />
            ))}
          </>
        ) : null}
        <History days={detail.history} />
      </DetailFrame>
      {openPending ? (
        <PendingSheet
          key={openPending.id}
          item={
            detail.pending.find((p) => p.id === openPending.id) ?? openPending
          }
          onClose={() => setOpenPending(null)}
        />
      ) : null}
    </>
  );
}

function LineIcon({ name }: { name: "savings" | "receipt_long" }) {
  const { colors } = useTheme();
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.lineIcon, { backgroundColor: colors.secondaryContainer }]}
    >
      <Icon name={name} color={colors.onSecondaryContainer} />
    </View>
  );
}

// ---- loan ----

export function LoanDetailScreen({ id }: { id: Id }) {
  const theme = useTheme();
  const { data } = useLocalData();
  const acc = useAccounts();
  const online = useOnline();
  const snackbar = useSnackbar();
  const today = deviceToday();
  const detail = useMemo(
    () => (data ? loanDetail(data, acc, id, today) : null),
    [data, acc, id, today],
  );
  const [correcting, setCorrecting] = useState(false);
  if (!data) return <Screen onBack={goBack} />;
  if (!detail) return <NotFound />;
  const { loan, view } = detail;
  const lineId = detail.lineId;
  const menu: MenuItem[] = [
    ...(lineId
      ? [
          {
            label: ACCOUNTS_COPY.editPayment,
            onPress: () => openLineEditor(lineId),
          },
        ]
      : []),
    {
      label: ACCOUNTS_COPY.edit,
      onPress: () =>
        online
          ? openEditAccount(id)
          : snackbar.show({ message: ACCOUNTS_COPY.onlineOnly }),
    },
  ];
  return (
    <>
      <DetailFrame title={loan.name} menu={menu}>
        <Hero
          cents={loan.balance}
          caption={view.remainingLabel}
          note={detail.checked}
          loan
        />
        <View style={styles.facts}>
          {view.rows.map((row, i) => (
            <FactRow
              key={row.label}
              label={row.label}
              value={row.value}
              // The payment is planned (pencil); the end and count are facts.
              tone={
                i === 0 && detail.progress.payment !== null ? "pencil" : "ink"
              }
            />
          ))}
          {view.mismatch ? (
            <Text
              style={[
                textStyle("bodyMedium"),
                { color: theme.colors.onSurface },
              ]}
            >
              {view.mismatch}
            </Text>
          ) : null}
        </View>
        <View style={styles.buttons}>
          <Button
            variant="tonal"
            label={ACCOUNTS_COPY.correct.loanTitle}
            onPress={() => setCorrecting(true)}
          />
          <Button
            variant="text"
            label={AHEAD_COPY.seeProjection}
            onPress={openProjection}
          />
        </View>
        <History
          days={detail.payments}
          title={ACCOUNTS_COPY.sections.payments}
        />
      </DetailFrame>
      {correcting ? (
        <CorrectSheet
          accountId={id}
          name={loan.name}
          current={loan.balance}
          loan
          onClose={() => setCorrecting(false)}
        />
      ) : null}
    </>
  );
}

// ---- archived ----

/**
 * `/accounts/archived`: archived accounts, muted, each with _Désarchiver_,
 * and archived pots nested under their account (an active account holding
 * one shows as its plain row, without action). A pot of an archived account
 * brings the account back first.
 */
export function ArchivedScreen() {
  const { data } = useLocalData();
  const online = useOnline();
  const snackbar = useSnackbar();
  const [busy, setBusy] = useState<Id | null>(null);
  const entries = archivedAccountEntries(
    data?.accounts ?? [],
    data?.pots ?? [],
  );
  const groups = useMemo(
    () => new Map((data?.groups ?? []).map((g) => [g.id, g])),
    [data?.groups],
  );
  const run = (id: Id, writes: () => Promise<void>) => {
    if (!online) {
      snackbar.show({ message: ACCOUNTS_COPY.onlineOnly });
      return;
    }
    setBusy(id);
    settle(
      (async () => {
        try {
          await writes();
        } finally {
          // A failure after a first write (the group, then the pot) still
          // shows what did change.
          await refresh().catch(() => {});
        }
      })(),
      {
        failed: (e) => snackbar.show({ message: writeErrorMessage(e) }),
        always: () => setBusy(null),
      },
    );
  };
  const unarchive = (id: Id) =>
    run(id, async () => {
      await api.accountsUnarchive({ params: { id } });
    });
  const unarchivePot = (entry: ArchivedAccountEntry, potId: Id) =>
    run(potId, async () => {
      for (const step of unarchivePotSteps(entry.account)) {
        if (step === "account")
          await api.accountsUnarchive({ params: { id: entry.account.id } });
        else await api.potsUnarchive({ params: { id: potId } });
      }
    });
  return (
    <Screen title={ACCOUNTS_COPY.sections.archived} onBack={goBack}>
      <ScreenScrollView contentContainerStyle={styles.content}>
        {entries.map((entry) => {
          const a = entry.account;
          return (
            <View key={a.id}>
              <AccountRowItem
                muted={entry.archived}
                item={{
                  icon: ACCOUNT_ICONS[a.kind],
                  view: accountRowView(a, { isDefault: false, potCount: 0 }),
                }}
                trailing={
                  entry.archived ? (
                    <Button
                      variant="text"
                      label={ACCOUNTS_COPY.unarchive}
                      accessibilityLabel={`${ACCOUNTS_COPY.unarchive} ${a.name}`}
                      loading={busy === a.id}
                      onPress={() => unarchive(a.id)}
                    />
                  ) : undefined
                }
              />
              {entry.pots.map((pot) => (
                <ArchivedPotRow
                  key={pot.id}
                  pot={pot}
                  look={potAvatar(pot, data?.lines ?? [], groups)}
                  trailing={
                    <Button
                      variant="text"
                      label={ACCOUNTS_COPY.unarchive}
                      accessibilityLabel={archivedPotView(pot).unarchiveLabel}
                      loading={busy === pot.id}
                      onPress={() => unarchivePot(entry, pot.id)}
                    />
                  }
                />
              ))}
            </View>
          );
        })}
      </ScreenScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: space[8] },
  hero: {
    paddingHorizontal: space[4],
    paddingTop: space[4],
    paddingBottom: space[2],
    gap: space[1],
  },
  buttons: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space[2],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  potBody: { paddingHorizontal: space[4], gap: space[2] },
  textButton: { alignItems: "flex-start", marginStart: -space[3] },
  pendingList: { gap: space[2], paddingTop: space[4] },
  payButton: {
    alignItems: "flex-start",
    paddingHorizontal: space[4],
    paddingTop: space[4],
    gap: space[1],
  },
  facts: { paddingHorizontal: space[4], gap: space[1] },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    minHeight: size.listTwoLine,
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[4],
  },
  rowText: { flex: 1, minWidth: 0 },
  rowTop: { flexDirection: "row", alignItems: "flex-start", gap: space[2] },
  grow: { flex: 1, minWidth: 0 },
  avatarSpace: { width: size.avatar },
  lineIcon: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: size.avatar / 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
