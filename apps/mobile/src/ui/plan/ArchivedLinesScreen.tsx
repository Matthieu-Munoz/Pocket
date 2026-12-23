// `/plan/archived`, _Lignes archivées_ from Plan's overflow (plan.md
// § Archive and delete; patterns § Archive versus delete): each archived
// line with its group's avatar, muted, meta _Archivée_ and _Désarchiver_; a
// press on the row opens its menu, _Voir les opérations_ and _Supprimer_.
// Then the lines that ended, which open their editor, and the archived
// groups. With no archived line, the section empty state _Aucune ligne
// archivée._ From the local store; every write is a command, offline too.
import { budgetMonthOf, type Group, type Id, type Line } from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { type ReactNode, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { deviceToday } from "@/data/today";
import { textStyle } from "../fonts";
import { EmptyState } from "../pocket/EmptyState";
import { GroupAvatar } from "../pocket/GroupAvatar";
import { settle } from "../settle";
import { Button } from "../system/Button";
import { ConfirmDialog } from "../system/ConfirmDialog";
import { type MenuItem, OverflowMenu } from "../system/OverflowMenu";
import { Pressable } from "../system/Pressable";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import {
  type ArchivedLineItem,
  archivedLineItems,
  ARCHIVED_LINES_COPY as C,
  type EndedLineItem,
  endedLineItems,
  lastOperationMonth,
} from "./archived-lines";
import { removeLine, restoreLine, type Undo } from "./archived-writes";
import { PLAN_COPY } from "./copy";
import { endedLines } from "./ended-lines";
import { countLineOperations } from "./plan-actions";
import { deleteLineTitle } from "./plan-copy";
import { rulesOrDefault } from "./plan-data";
import { PLAN_MENU_COPY as M } from "./plan-menu-copy";
import { localApi as api, usePocketData } from "./pocket-store";
import { writeErrorMessage } from "./useOnline";

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/plan");
}

type ListProps = {
  items: readonly ArchivedLineItem[];
  /** The lines whose last month is over. */
  ended?: readonly EndedLineItem[];
  archivedGroups?: readonly Group[];
  busy: Id | null;
  onUnarchive: (item: ArchivedLineItem) => void;
  onUnarchiveGroup?: (group: Group) => void;
  /** An archived line's menu, from its row. */
  menuFor?: (line: Line) => MenuItem[];
  onOpen?: (line: Line) => void;
};

/** The list, from its items (tests render it without data). */
export function ArchivedLinesList({
  items,
  ended = [],
  archivedGroups = [],
  busy,
  onUnarchive,
  onUnarchiveGroup,
  menuFor,
  onOpen,
}: ListProps) {
  const { colors } = useTheme();
  return (
    <View>
      {items.length === 0 ? (
        <EmptyState variant="section" title={C.empty} />
      ) : null}
      {items.map((item) => (
        <ArchivedRow key={item.line.id} item={item} menuFor={menuFor}>
          <Button
            variant="text"
            flush="end"
            label={C.unarchive}
            accessibilityLabel={item.unarchiveLabel}
            loading={busy === item.line.id}
            onPress={() => onUnarchive(item)}
          />
        </ArchivedRow>
      ))}
      {ended.length > 0 ? (
        <View style={[styles.ended, { borderTopColor: colors.outlineVariant }]}>
          {ended.map((item) => (
            <View key={item.line.id} style={styles.row}>
              <RowPress label={item.spoken} onPress={() => onOpen?.(item.line)}>
                <RowFace
                  avatar={item.avatar}
                  name={item.line.name}
                  meta={item.meta}
                />
              </RowPress>
            </View>
          ))}
        </View>
      ) : null}
      {archivedGroups.length > 0 ? (
        <>
          <Text
            accessibilityRole="header"
            style={[
              textStyle("titleMedium"),
              styles.heading,
              { color: colors.onSurface },
            ]}
          >
            {M.archivedGroups}
          </Text>
          {archivedGroups.map((group) => (
            <View key={group.id} style={styles.row}>
              <View
                accessible
                accessibilityLabel={group.name}
                style={styles.main}
              >
                <RowFace avatar={group} name={group.name} />
              </View>
              <Button
                variant="text"
                flush="end"
                label={C.unarchive}
                accessibilityLabel={`${C.unarchive} ${group.name}`}
                loading={busy === group.id}
                onPress={() => onUnarchiveGroup?.(group)}
              />
            </View>
          ))}
        </>
      ) : null}
    </View>
  );
}

function ArchivedRow({
  item,
  menuFor,
  children,
}: {
  item: ArchivedLineItem;
  menuFor?: (line: Line) => MenuItem[];
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const face = (
    <RowFace avatar={item.avatar} name={item.line.name} meta={item.meta} />
  );
  return (
    <View style={styles.row}>
      {menuFor ? (
        <RowPress label={item.spoken} onPress={() => setOpen(true)}>
          {face}
        </RowPress>
      ) : (
        <View accessible accessibilityLabel={item.spoken} style={styles.main}>
          {face}
        </View>
      )}
      {children}
      {menuFor ? (
        <OverflowMenu
          open={open}
          onClose={() => setOpen(false)}
          anchor={styles.menu}
          groups={[menuFor(item.line)]}
        />
      ) : null}
    </View>
  );
}

function RowPress({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
      }}
      style={styles.main}
    >
      {children}
    </Pressable>
  );
}

function RowFace({
  avatar,
  name,
  meta,
}: {
  avatar: ArchivedLineItem["avatar"];
  name: string;
  meta?: string;
}) {
  const { colors } = useTheme();
  const color = { color: colors.onSurfaceVariant };
  return (
    <>
      {avatar ? <GroupAvatar group={avatar} size="row" /> : null}
      <View style={styles.text}>
        <Text style={[textStyle("bodyLarge"), color]}>{name}</Text>
        {meta ? (
          <Text style={[textStyle("bodyMedium"), color]}>{meta}</Text>
        ) : null}
      </View>
    </>
  );
}

export function ArchivedLinesScreen() {
  const today = deviceToday();
  const { data } = usePocketData(today);
  const snackbar = useSnackbar();
  const [busy, setBusy] = useState<Id | null>(null);
  const [deleteAsk, setDeleteAsk] = useState<{
    line: Line;
    count: number;
  } | null>(null);
  const items = archivedLineItems(data?.lines ?? [], data?.groups ?? []);
  const ended = useMemo(() => {
    if (!data) return [];
    const rules = rulesOrDefault(data.rules, today);
    const current = budgetMonthOf(today, rules);
    return endedLineItems(
      endedLines(data.lines, current, { rules, accounts: data.accounts }),
      data.groups,
      current,
    );
  }, [data, today]);

  const failed = (e: unknown) =>
    snackbar.show({ message: writeErrorMessage(e) });
  const done = (message: string, undo: Undo) =>
    snackbar.show({
      message,
      action: {
        label: PLAN_COPY.undo,
        onPress: () => void undo().catch(failed),
      },
    });
  const write = (id: Id, work: () => Promise<void>) => {
    setBusy(id);
    settle(work(), { failed, always: () => setBusy(null) });
  };

  const remove = (line: Line, withUndo: boolean) =>
    write(line.id, async () => {
      const undo = await removeLine(api, line, data?.overrides ?? []);
      if (withUndo) done(PLAN_COPY.lineDeleted, undo);
    });
  const menuFor = (line: Line): MenuItem[] => [
    {
      label: M.operations,
      onPress: () => {
        const month = lastOperationMonth(data?.transactions ?? [], line.id);
        router.push({
          pathname: "/line/[id]",
          params: { id: line.id, ...(month ? { month } : null) },
        });
      },
    },
    {
      label: PLAN_COPY.remove,
      danger: true,
      onPress: () => {
        const count = countLineOperations(data?.transactions ?? [], line.id);
        if (count > 0) setDeleteAsk({ line, count });
        else remove(line, true);
      },
    },
  ];
  return (
    <Screen title={C.title} onBack={goBack}>
      <ScreenScrollView contentContainerStyle={styles.content}>
        <ArchivedLinesList
          items={items}
          ended={ended}
          archivedGroups={(data?.groups ?? []).filter((g) => g.archivedAt)}
          busy={busy}
          onUnarchive={({ line, group }) =>
            write(line.id, async () =>
              done(M.lineUnarchived, await restoreLine(api, line, group)),
            )
          }
          onUnarchiveGroup={({ id }) =>
            write(id, async () => {
              await api.groupsUnarchive({ params: { id } });
            })
          }
          menuFor={menuFor}
          onOpen={({ id }) =>
            router.push({ pathname: "/plan/line/[id]", params: { id } })
          }
        />
      </ScreenScrollView>
      {deleteAsk ? (
        <ConfirmDialog
          title={deleteLineTitle(deleteAsk.line.name)}
          body={M.deleteArchived(deleteAsk.count)}
          confirm={PLAN_COPY.remove}
          destructive
          cancel={PLAN_COPY.cancel}
          onConfirm={() => {
            const { line } = deleteAsk;
            setDeleteAsk(null);
            remove(line, false);
          }}
          onClose={() => setDeleteAsk(null)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: space[8] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.listTwoLine,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    gap: space[2],
  },
  main: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    minHeight: size.touchTarget,
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
  },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  // Apart from the archived ones: these are still live.
  ended: {
    marginTop: space[4],
    paddingTop: space[2],
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  heading: { paddingHorizontal: space[4], marginTop: space[6] },
  menu: { top: size.touchTarget, left: space[4], width: size.touchTarget },
});
