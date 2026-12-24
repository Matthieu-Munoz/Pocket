// `/plan/archived`, _Lignes archivées_ from Plan's overflow (plan.md
// § Archive and delete; patterns § Archive versus delete): each archived
// line with its group's avatar, muted, meta _Archivée_ and _Désarchiver_; a
// press on the row opens its menu, _Voir les opérations_ and _Supprimer_.
// Then the lines that ended, which open their editor, and the archived
// groups. With no archived line, the section empty state _Aucune ligne
// archivée._ From the local store; every write is a command, offline too.
// What is restored or deleted here fades, then closes (`RowMotion`); a sync's
// only fade. A section goes with its last row, its heading too.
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
import { Arrival, Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { ConfirmDialog } from "../system/ConfirmDialog";
import { haptic } from "../system/haptics";
import { type MenuItem, OverflowMenu } from "../system/OverflowMenu";
import { Pressable } from "../system/Pressable";
import { RowMotion } from "../system/RowMotion";
import { Screen, ScreenScrollView } from "../system/Screen";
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
import { unarchiveCommand } from "./archived-writes";
import { PLAN_COPY } from "./copy";
import { endedLines } from "./ended-lines";
import { countLineOperations } from "./plan-actions";
import { deleteLineTitle } from "./plan-copy";
import { rulesOrDefault } from "./plan-data";
import { PLAN_MENU_COPY as M } from "./plan-menu-copy";
import { localApi as api, usePocketData } from "./pocket-store";
import { usePlanUndo } from "./use-plan-undo";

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
  // What goes while a write works is the person's doing.
  const own = busy !== null || undefined;
  const endedAt = Math.max(items.length, 1);
  const groupsAt = endedAt + ended.length;
  return (
    <View>
      <RowMotion scope="archived" own={own}>
        {items.length === 0 ? (
          <Arrive key="empty" index={0}>
            <EmptyState variant="section" title={C.empty} />
          </Arrive>
        ) : null}
        {items.map((item, i) => (
          <Arrive key={item.line.id} index={i}>
            <ArchivedRow item={item} menuFor={menuFor}>
              <Button
                variant="text"
                flush="end"
                label={C.unarchive}
                accessibilityLabel={item.unarchiveLabel}
                loading={busy === item.line.id}
                onPress={() => onUnarchive(item)}
              />
            </ArchivedRow>
          </Arrive>
        ))}
        {ended.length > 0 ? (
          <View key="ended">
            <Arrive
              index={endedAt}
              style={[styles.ended, { borderTopColor: colors.outlineVariant }]}
            >
              {null}
            </Arrive>
            <RowMotion scope="ended" own={own}>
              {ended.map((item, i) => (
                <Arrive key={item.line.id} index={endedAt + i}>
                  <View style={styles.row}>
                    <RowPress
                      label={item.spoken}
                      onPress={() => onOpen?.(item.line)}
                    >
                      <RowFace
                        avatar={item.avatar}
                        name={item.line.name}
                        meta={item.meta}
                      />
                    </RowPress>
                  </View>
                </Arrive>
              ))}
            </RowMotion>
          </View>
        ) : null}
        {archivedGroups.length > 0 ? (
          <View key="groups">
            <Arrive index={groupsAt}>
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
            </Arrive>
            <RowMotion scope="groups" own={own}>
              {archivedGroups.map((group, i) => (
                <Arrive key={group.id} index={groupsAt + 1 + i}>
                  <View style={styles.row}>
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
                </Arrive>
              ))}
            </RowMotion>
          </View>
        ) : null}
      </RowMotion>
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
  const { done, failed } = usePlanUndo();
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
      endedLines(data.lines, current, today, {
        rules,
        accounts: data.accounts,
      }),
      data.groups,
      current,
    );
  }, [data, today]);

  const write = (id: Id, work: () => Promise<void>) => {
    setBusy(id);
    settle(work(), { failed, always: () => setBusy(null) });
  };
  /** Without operations: deleted with Annuler. With: asked first, no Annuler. */
  const askDelete = (line: Line) => {
    const count = countLineOperations(data?.transactions ?? [], line.id);
    if (count > 0) return setDeleteAsk({ line, count });
    write(line.id, async () =>
      done(
        PLAN_COPY.lineDeleted,
        await api.undoably({ type: "line.delete", id: line.id }),
      ),
    );
  };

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
      onPress: () => askDelete(line),
    },
  ];
  return (
    <Screen title={C.title} onBack={goBack}>
      <ScreenScrollView contentContainerStyle={styles.content}>
        <Arrival ready={data !== null}>
          {/* Before the data, nothing says the list is empty. */}
          {data ? (
            <ArchivedLinesList
              items={items}
              ended={ended}
              archivedGroups={(data?.groups ?? []).filter((g) => g.archivedAt)}
              busy={busy}
              onUnarchive={({ line, group }) =>
                write(line.id, async () =>
                  done(
                    M.lineUnarchived,
                    await api.undoably(unarchiveCommand(line, group)),
                  ),
                )
              }
              onUnarchiveGroup={({ id }) =>
                write(id, async () =>
                  done(
                    M.saved,
                    await api.undoably({ type: "group.unarchive", id }),
                  ),
                )
              }
              menuFor={menuFor}
              onOpen={({ id }) =>
                router.push({ pathname: "/plan/line/[id]", params: { id } })
              }
            />
          ) : null}
        </Arrival>
      </ScreenScrollView>
      {deleteAsk ? (
        <ConfirmDialog
          title={deleteLineTitle(deleteAsk.line.name)}
          body={M.deleteArchived(deleteAsk.count)}
          confirm={PLAN_COPY.remove}
          destructive
          cancel={PLAN_COPY.cancel}
          onConfirm={() => {
            const { id } = deleteAsk.line;
            setDeleteAsk(null);
            write(id, async () => {
              await api.linesDelete({ params: { id } });
              haptic("confirm");
            });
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
