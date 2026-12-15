// The Plan tab (plan.md § Android layout: lines; bars spec § Header,
// Activité and Plan). The header: the title row with `autorenew` and
// `more_vert`, collapsing on scroll, over the sticky month strip, its range
// line ending with the sync status (_· hors ligne_ offline, P14). Then the
// month's receipt (P1), then the bands by kind with their subtotals (P2),
// each group in its own container (P6) with its total and its rows, a yearly
// line not due this month among them (S3). A band whose only group has its
// name stands alone: no group header, the band row takes its chevron and menu
// (audit question 8). A group with one row is that row, no header (P4); its long-press opens the editor's menu (`lineMenu`, with
// the _Groupe_ section). A line opens its editor; each group ends with the quiet
// _Ajouter une ligne_ and a group header has its own menu, on a long press (_Modifier le
// groupe_, _Ajouter une ligne_, _Déplacer_, _Archiver le groupe_, _Supprimer_ when it
// holds no line); the bar's overflow has _Nouvelle ligne_ and _Nouveau
// groupe_, then _Lignes archivées_ (`/plan/archived`) and _Réorganiser les groupes_
// (`/plan/groups`). Every month and every
// write is on the phone (local-first plan, Task RMP1): Plan reads
// `planBundle` from the local store, and its writes are commands that work
// offline and show at once. While setup is unfinished,
// _Reprendre les premiers pas_ sits above
// the groups (Home takes it over later). The bar's `autorenew` opens
// _Abonnements_. The segment _Lignes | À venir_ is the content's first row
// (`PlanViewSegment`; the route shows `AheadScreen` for `?view=ahead`). Pull
// to refresh fetches a plan changed elsewhere (system-components § Pull to
// refresh).
//
// Motion (06-motion-haptics): nothing for the first 300 ms of a load, then
// the skeleton; the content arrives (`Arrival`); a month change slides the
// content under the header along the shared axis in the direction of time
// (reduced: a cross-fade); a group's rows fade in and out while the groups
// below move (reduced: rows fade only).
import {
  backToNowLabel,
  type Group,
  type IsoDate,
  type Line,
  type MonthKey,
  monthSwitcherText,
  monthWords,
} from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  type EntryAnimationsValues,
  type ExitAnimationsValues,
  FadeIn,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  type SharedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { deviceToday } from "@/data/today";
import { PlanViewSegment } from "../ahead/PlanViewSegment";
import { takeViewSwitch, viewEntering } from "../ahead/view-switch";
import { useBackToNow } from "../bars/chrome";
import { MonthStripHeader } from "../bars/Headers";
import { MonthNote } from "../bars/MonthNote";
import { closedMonths } from "../bars/month-list";
import { COPY } from "../copy";
import { springFor, springLayout } from "../motion";
import { EmptyState } from "../pocket/EmptyState";
import { resumeTarget, setupStateOf } from "../setup/route";
import { SETUP_PHASE_STEPS } from "../setup/steps";
import { useSharedMonth } from "../shared-month";
import { Button } from "../system/Button";
import { IconButton } from "../system/IconButton";
import { Refreshable } from "../system/Refreshable";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import { ArrivalScope, Arrive } from "./Arrival";
import { CONTAINER_MARGIN } from "./amount-column";
import { ARCHIVED_LINES_COPY } from "./archived-lines";
import { BandHeader } from "./BandHeader";
import {
  firstArrival,
  monthDirection,
  SKELETON_AFTER_MS,
} from "./choreography";
import { addLineIn, notStartedYet, PLAN_COPY } from "./copy";
import { EmptyGroup, GroupHeader } from "./GroupHeader";
import { groupBands, movable } from "./group-order";
import { instalmentViewOf } from "./instalments";
import { groupLabel } from "./labels";
import { groupInView, headerTop } from "./new-line-group";
import { BAR_MENU_ANCHOR, type MenuItem, OverflowMenu } from "./OverflowMenu";
import { ConfirmDialog, DeleteDialog } from "./PlanDialogs";
import { PlanLineRow } from "./PlanLineRow";
import { PlanSkeleton } from "./PlanSkeleton";
import { PlanSummaryFigures } from "./PlanSummaryFigures";
import {
  countLineOperations,
  groupArchiveAsk,
  groupDeletable,
  lineMenu,
  recreateLineBody,
} from "./plan-actions";
import { archiveGroupTitle } from "./plan-copy";
import {
  bandAlone,
  buildPlanContext,
  type GroupSection,
  type MonthBounds,
  monthBounds,
  type PlanSource,
  planContextOf,
  planView,
  rulesOrDefault,
} from "./plan-data";
import { localApi as api, usePlanBundle, usePocketData } from "./pocket-store";
import { writeErrorMessage } from "./useOnline";
import { type PlanState, usePlan } from "./usePlan";

const newLine = (group?: string) =>
  router.push(
    group
      ? { pathname: "/plan/line/[id]", params: { id: "new", group } }
      : { pathname: "/plan/line/[id]", params: { id: "new" } },
  );
const openGroupOrder = () => router.push("/plan/groups");
const openGroup = (id: string) =>
  router.push({ pathname: "/plan/group/[id]", params: { id } });

/**
 * Where Plan's group sections sit (in the month's view, which starts `top`
 * down the scroll content), how far the list is scrolled and how tall it is,
 * so _Nouvelle ligne_ opens on the group in view (owner round, Settled
 * point 4). A section's y is its top, `GROUP_HEADER_GAP` above its header row
 * (`headerTop`).
 */
type PlanLayout = {
  month: MonthKey | null;
  top: number;
  headers: Map<string, { month: MonthKey; y: number }>;
  scrollY: number;
  viewport: number;
};
type PlanLayoutEvents = {
  scrolled: (y: number, contentHeight: number, viewport: number) => void;
  viewport: (height: number) => void;
  top: (month: MonthKey, y: number) => void;
  header: (month: MonthKey, groupId: string, y: number) => void;
};

export function PlanScreen() {
  const { state, retry } = usePlan();
  const insets = useSafeAreaInsets();
  const { data } = usePocketData(deviceToday());
  const [menuOpen, setMenuOpen] = useState(false);
  const ready = state.status === "ready" ? state : null;
  const layout = useRef<PlanLayout>({
    month: null,
    top: 0,
    headers: new Map(),
    scrollY: 0,
    viewport: Number.POSITIVE_INFINITY,
  });
  const layoutEvents = useMemo<PlanLayoutEvents>(
    () => ({
      scrolled: (y, _contentHeight, viewport) => {
        layout.current.scrollY = y;
        layout.current.viewport = viewport;
      },
      viewport: (height) => {
        layout.current.viewport = height;
      },
      top: (m, y) => {
        layout.current.month = m;
        layout.current.top = y;
      },
      header: (m, groupId, y) => {
        layout.current.headers.set(groupId, { month: m, y });
      },
    }),
    [],
  );
  // The first active group whose header is on screen; else none, and the
  // editor takes the first group.
  const inView = () => {
    const { month: shown, top, headers, scrollY, viewport } = layout.current;
    const active = new Set(
      (data?.groups ?? [])
        .filter((g) => g.archivedAt === null)
        .map((g) => g.id as string),
    );
    return groupInView(
      [...headers]
        .filter(([id, h]) => h.month === shown && active.has(id))
        .map(([groupId, h]) => ({ groupId, y: headerTop(top, h.y) })),
      scrollY,
      viewport,
    );
  };
  const rules = useMemo(
    () => (ready ? rulesOrDefault(ready.source.rules, ready.today) : null),
    [ready],
  );
  const bounds = useMemo(
    () => (ready ? monthBounds(ready.source.rules, ready.today) : null),
    [ready],
  );
  // Shared with Activity for the session (patterns § Month navigation).
  const [picked, setPicked] = useSharedMonth();
  const month =
    bounds && picked && picked >= bounds.first && picked <= bounds.last
      ? picked
      : (bounds?.current ?? null);
  const closed = useMemo(
    () => closedMonths(data?.closes ?? []),
    [data?.closes],
  );
  useBackToNow(
    "plan",
    ready && rules && bounds && month !== bounds.current
      ? backToNowLabel(ready.today, rules)
      : null,
    () => setPicked(null),
  );
  const actions = (
    <>
      {/* Readable offline: Abonnements reads the cache. */}
      <IconButton
        icon="autorenew"
        label={PLAN_COPY.subscriptions}
        onPress={() => router.push("/subscriptions")}
      />
      {ready ? (
        <IconButton
          icon="more_vert"
          label={PLAN_COPY.moreActions}
          onPress={() => setMenuOpen(true)}
        />
      ) : null}
    </>
  );
  return (
    <View style={styles.root}>
      <Screen
        tab="plan"
        title={ready ? undefined : COPY.tabs.plan}
        actions={ready ? undefined : actions}
        header={
          ready && rules && bounds && month ? (
            <MonthStripHeader
              title={COPY.tabs.plan}
              actions={actions}
              model={{
                month,
                today: ready.today,
                rules,
                bounds,
                closed,
                onChange: setPicked,
                sync: data,
              }}
            />
          ) : undefined
        }
      >
        {state.status === "loading" ? (
          <Loading />
        ) : state.status === "error" ? (
          <ErrorState state={state} retry={retry} />
        ) : bounds && month ? (
          <PlanContent
            source={state.source}
            today={state.today}
            bounds={bounds}
            month={month}
            layout={layoutEvents}
          />
        ) : null}
      </Screen>
      <OverflowMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        anchor={[BAR_MENU_ANCHOR, { top: insets.top + size.topAppBarCompact }]}
        groups={[
          [
            {
              label: PLAN_COPY.newLine,
              onPress: () => newLine(inView()),
            },
            {
              label: PLAN_COPY.instalment,
              onPress: () => router.push("/plan/instalment/new"),
            },
            {
              label: PLAN_COPY.setAside,
              onPress: () => router.push("/plan/set-aside/new"),
            },
            {
              label: PLAN_COPY.newGroup,
              onPress: () => openGroup("new"),
            },
          ],
          [
            {
              label: ARCHIVED_LINES_COPY.title,
              onPress: () => router.push("/plan/archived"),
            },
            {
              label: PLAN_COPY.reorderGroups,
              onPress: openGroupOrder,
            },
          ],
        ]}
      />
    </View>
  );
}

/** Blank under 300 ms, then the skeleton (patterns § Loading). */
function Loading() {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), SKELETON_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return late ? <PlanSkeleton /> : null;
}

function ErrorState({
  state,
  retry,
}: {
  state: Extract<PlanState, { status: "error" }>;
  retry: () => void;
}) {
  return (
    <EmptyState
      icon="cloud_off"
      title={state.message}
      action={
        <Button
          variant="text"
          label={PLAN_COPY.retry}
          loading={state.retrying}
          onPress={retry}
        />
      }
    />
  );
}

/** Groups collapsed on this device, kept while the app runs (all expanded at first). */
const collapsedGroups = new Set<string>();

const SPATIAL = springFor(motion.expressive.spatialDefault);
const EFFECTS = springFor(motion.expressive.effectsDefault);
/** Reduced forms are fades, which run whatever the system setting. */
const REDUCED_EFFECTS = { ...EFFECTS, reduceMotion: ReduceMotion.Never };
const HEIGHT = motion.standard.spatialDefault;

const ROWS_IN = springLayout(
  FadeIn,
  motion.expressive.effectsDefault,
).reduceMotion(ReduceMotion.Never);
const ROWS_OUT = springLayout(
  FadeOut,
  motion.expressive.effectsDefault,
).reduceMotion(ReduceMotion.Never);
const GROUPS_MOVE = springLayout(LinearTransition, HEIGHT);

/**
 * Shared axis X (06 § Transitions, Month switching): the new month's content
 * comes in from `offset-shared-axis` on the side time moves to, the old one
 * leaves the other way, both fading. `axis` is +1 / −1 for the change being
 * made, 0 before any (the first content doesn't slide in). Reduced motion:
 * the fade alone.
 */
function sharedAxis(axis: SharedValue<number>, reduced: boolean) {
  const distance = motion.offset.sharedAxis;
  const entering = (_values: EntryAnimationsValues) => {
    "worklet";
    if (axis.value === 0) return { initialValues: {}, animations: {} };
    if (reduced)
      return {
        initialValues: { opacity: 0 },
        animations: { opacity: withSpring(1, REDUCED_EFFECTS) },
      };
    return {
      initialValues: {
        opacity: 0,
        transform: [{ translateX: axis.value * distance }],
      },
      animations: {
        opacity: withSpring(1, EFFECTS),
        transform: [{ translateX: withSpring(0, SPATIAL) }],
      },
    };
  };
  const exiting = (_values: ExitAnimationsValues) => {
    "worklet";
    if (axis.value === 0) return { initialValues: {}, animations: {} };
    if (reduced)
      return {
        initialValues: { opacity: 1 },
        animations: { opacity: withSpring(0, REDUCED_EFFECTS) },
      };
    return {
      initialValues: { opacity: 1, transform: [{ translateX: 0 }] },
      animations: {
        opacity: withSpring(0, EFFECTS),
        transform: [
          { translateX: withSpring(-axis.value * distance, SPATIAL) },
        ],
      },
    };
  };
  return { entering, exiting };
}

function PlanContent({
  source,
  today,
  bounds,
  month,
  layout,
}: {
  source: PlanSource;
  today: IsoDate;
  bounds: MonthBounds;
  month: MonthKey;
  layout: PlanLayoutEvents;
}) {
  const reduced = useReducedMotion();
  const theme = useTheme();
  // Back from À venir: the lines come in from the left (shared axis X), and
  // that slide plays alone: no first arrival with it.
  const [switched] = useState(takeViewSwitch);
  const [viewEnter] = useState(() => viewEntering(switched, reduced));
  const { data } = usePocketData(today);
  const snackbar = useSnackbar();
  // The month from the store (`planBundle`): its carries, its close.
  const bundle = usePlanBundle(today, month);
  const ctx = useMemo(
    () =>
      bundle
        ? planContextOf(bundle, data?.transactions)
        : buildPlanContext(source, today),
    [bundle, source, today, data?.transactions],
  );
  const [revealed, setRevealed] = useState<MonthKey | null>(null);
  const view = useMemo(
    () => planView(month, ctx, { reveal: revealed === month }),
    [month, ctx, revealed],
  );
  // Setup left unfinished: where _Reprendre les premiers pas_ goes.
  const resume = useMemo(() => {
    if (!data) return null;
    const state = setupStateOf(data.settings);
    return resumeTarget(state, SETUP_PHASE_STEPS);
  }, [data]);
  const [collapsed, setCollapsed] = useState(() => new Set(collapsedGroups));
  const [archiveAsk, setArchiveAsk] = useState<{
    group: Group;
    lines: number;
  } | null>(null);
  /** The group whose menu is open, from a long press on its row or header. */
  const [rowMenu, setRowMenu] = useState<string | null>(null);
  const [deleteAsk, setDeleteAsk] = useState<{
    line: Line;
    count: number;
  } | null>(null);
  /** The group just opened: only its rows fade in (not every group on arrival). */
  const [opened, setOpened] = useState<string | null>(null);
  const axis = useSharedValue(0);
  const slide = sharedAxis(axis, reduced);
  // The first content mounts with no entering animation at all: an empty
  // custom one left Plan's first content laid out but invisible on Android.
  // A month change while Plan shows (the header, the accessory) slides.
  const shown = useRef(month);
  const slides = useRef(false);
  if (shown.current !== month) {
    axis.value = monthDirection(shown.current, month);
    slides.current = true;
    shown.current = month;
    // A new month: no group was just opened in it (state adjusted while
    // rendering, React's pattern for a changed prop).
    if (opened !== null) setOpened(null);
  }

  if (view.empty) {
    return (
      <EmptyState
        icon="edit_note"
        title={PLAN_COPY.empty}
        action={
          resume ? (
            <Button
              variant="tonal"
              label={PLAN_COPY.resumeSetup}
              onPress={() => router.push(resume as `/setup/${string}`)}
            />
          ) : (
            <Button
              variant="tonal"
              label={PLAN_COPY.addLine}
              onPress={() => newLine()}
            />
          )
        }
      />
    );
  }

  const archiveGroup = async (group: Group) => {
    try {
      await api.groupsArchive({ params: { id: group.id } });
    } catch (error) {
      snackbar.show({ message: writeErrorMessage(error) });
    }
  };
  const deleteGroup = async (group: Group) => {
    try {
      await api.groupsDelete({ params: { id: group.id } });
      snackbar.show({
        message: PLAN_COPY.groupDeleted,
        action: {
          label: PLAN_COPY.undo,
          onPress: () => {
            api
              .groupsCreate({
                body: {
                  id: group.id,
                  name: group.name,
                  icon: group.icon,
                  color: group.color,
                  sortOrder: group.sortOrder,
                },
              })
              .catch((e) => snackbar.show({ message: writeErrorMessage(e) }));
          },
        },
      });
    } catch (error) {
      snackbar.show({ message: writeErrorMessage(error) });
    }
  };
  // A one-line group's long-press: the editor's menu, run from the list.
  const archiveLine = async (line: Line) => {
    try {
      await api.linesArchive({ params: { id: line.id } });
      snackbar.show({
        message: PLAN_COPY.lineArchived,
        action: {
          label: PLAN_COPY.undo,
          onPress: () => {
            api
              .linesUnarchive({ params: { id: line.id } })
              .catch((e) => snackbar.show({ message: writeErrorMessage(e) }));
          },
        },
      });
    } catch (error) {
      snackbar.show({ message: writeErrorMessage(error) });
    }
  };
  /** Without history: deleted with undo. With: only after the dialog, no undo. */
  const deleteLine = async (line: Line, withUndo: boolean) => {
    const saved = ctx.overrides.filter((o) => o.lineId === line.id);
    try {
      await api.linesDelete({ params: { id: line.id } });
      if (!withUndo) return;
      snackbar.show({
        message: PLAN_COPY.lineDeleted,
        action: {
          label: PLAN_COPY.undo,
          onPress: () => {
            api
              .linesCreate({ body: recreateLineBody(line) })
              .then(() =>
                Promise.all(
                  saved.map((o) =>
                    api.lineOverridesPut({
                      params: { id: line.id, month: o.month },
                      body: { amount: o.amount },
                    }),
                  ),
                ),
              )
              .catch((e) => snackbar.show({ message: writeErrorMessage(e) }));
          },
        },
      });
    } catch (error) {
      snackbar.show({ message: writeErrorMessage(error) });
    }
  };
  const askDelete = async (line: Line) => {
    try {
      const count = countLineOperations(data?.transactions ?? [], line.id);
      if (count === 0) await deleteLine(line, true);
      else setDeleteAsk({ line, count });
    } catch (error) {
      snackbar.show({ message: writeErrorMessage(error) });
    }
  };
  const archiveGroupAsking = (group: Group) => {
    // With active lines, the dialog first; with none, archived directly.
    const ask = groupArchiveAsk(group, ctx.lines);
    if (ask) setArchiveAsk(ask);
    else void archiveGroup(group);
  };
  const orderable = groupBands(ctx);
  const canMove = (group: Group) => movable(orderable, group.id);
  const rowMenuOf = (group: Group, line: Line) =>
    lineMenu({
      archiveLine: () => void archiveLine(line),
      deleteLine: () => void askDelete(line),
      group: {
        edit: () => openGroup(group.id),
        move: canMove(group) ? openGroupOrder : null,
        archive: () => archiveGroupAsking(group),
      },
    });

  const groupMenu = (group: Group): MenuItem[][] => {
    return [
      [
        {
          label: PLAN_COPY.editGroup,
          onPress: () => openGroup(group.id),
        },
        {
          label: PLAN_COPY.addLine,
          onPress: () => newLine(group.id),
        },
        ...(canMove(group)
          ? [{ label: PLAN_COPY.move, onPress: openGroupOrder }]
          : []),
        {
          label: PLAN_COPY.archiveGroup,
          onPress: () => archiveGroupAsking(group),
        },
      ],
      groupDeletable(group.id, ctx.lines)
        ? [
            {
              label: PLAN_COPY.remove,
              danger: true,
              onPress: () => void deleteGroup(group),
            },
          ]
        : [],
    ];
  };

  const toggle = (groupId: string) => {
    if (collapsedGroups.has(groupId)) {
      collapsedGroups.delete(groupId);
      setOpened(groupId);
    } else collapsedGroups.add(groupId);
    setCollapsed(new Set(collapsedGroups));
  };
  const options = { month, current: bounds.current };
  const text = monthSwitcherText(month, today, ctx.rules, { menu: false });
  const footer =
    text.isFuture && view.notStarted && revealed !== month
      ? notStartedYet(
          view.notStarted.count,
          monthWords(view.notStarted.from, bounds.current),
        )
      : null;

  // Arrival order, top to bottom: figures (1), then the bands, the headers
  // and rows as they show.
  const order = new Map<string, number>();
  for (const band of view.bands) {
    order.set(band.kind, order.size + 2);
    for (const section of band.sections) {
      order.set(section.group.id, order.size + 2);
      if (section.rows.length > 1 && collapsed.has(section.group.id)) continue;
      for (const r of section.rows)
        order.set(r.planned.line.id, order.size + 2);
    }
  }
  const openLine = (id: string) =>
    router.push({ pathname: "/plan/line/[id]", params: { id } });
  const addButton = (section: GroupSection) =>
    section.group.archivedAt === null ? (
      <View style={styles.addLine}>
        <Button
          variant="text"
          tone="muted"
          icon="add"
          label={PLAN_COPY.addLine}
          accessibilityLabel={addLineIn(section.group.name)}
          onPress={() => newLine(section.group.id)}
        />
      </View>
    ) : null;
  const rowOf = (
    section: GroupSection,
    r: GroupSection["rows"][number],
    j: number,
  ) => (
    <Arrive key={r.planned.line.id} index={order.get(r.planned.line.id) ?? 0}>
      <PlanLineRow
        planned={r.planned}
        group={section.group}
        options={options}
        row={r.notDue ? { notDue: r.notDue } : undefined}
        ignored={r.ignored}
        instalment={
          data && !r.notDue
            ? instalmentViewOf(r.planned.line, data, today, "compact")
            : null
        }
        divider={j < section.rows.length - 1}
        onPress={() => openLine(r.planned.line.id)}
      />
    </Arrive>
  );
  /** A header's menu, anchored under the row's end, opened by its long press. */
  const menuOf = (section: GroupSection, alone = false) =>
    section.group.archivedAt === null ? (
      <OverflowMenu
        open={rowMenu === section.group.id}
        onClose={() => setRowMenu(null)}
        anchor={alone ? styles.bandMenu : styles.rowMenu}
        groups={groupMenu(section.group)}
      />
    ) : null;
  const sectionOf = (section: GroupSection, alone = false) => {
    const [only] = section.rows;
    // One row: the group is that row, no header, no chevron (P4).
    if (only && section.rows.length === 1)
      return (
        <Animated.View
          key={section.group.id}
          layout={reduced ? undefined : GROUPS_MOVE}
          onLayout={(e) =>
            layout.header(month, section.group.id, e.nativeEvent.layout.y)
          }
          style={[
            styles.container,
            { backgroundColor: theme.colors.surfaceContainerLow },
          ]}
        >
          <Arrive index={order.get(section.group.id) ?? 0}>
            <PlanLineRow
              planned={only.planned}
              group={section.group}
              options={options}
              row={{
                groupName: section.group.name,
                ...(only.notDue ? { notDue: only.notDue } : {}),
              }}
              ignored={only.ignored}
              instalment={
                data && !only.notDue
                  ? instalmentViewOf(only.planned.line, data, today, "compact")
                  : null
              }
              divider={false}
              onPress={() => openLine(only.planned.line.id)}
              onLongPress={
                section.group.archivedAt === null
                  ? () => setRowMenu(section.group.id)
                  : undefined
              }
            />
          </Arrive>
          {addButton(section)}
          {section.group.archivedAt === null ? (
            <OverflowMenu
              open={rowMenu === section.group.id}
              onClose={() => setRowMenu(null)}
              anchor={styles.rowMenu}
              groups={rowMenuOf(section.group, only.planned.line)}
            />
          ) : null}
        </Animated.View>
      );
    const expanded = !collapsed.has(section.group.id);
    // Alone in a band of its name (Q8): the band row is its header.
    if (alone) {
      if (!expanded) return null;
      return (
        <Animated.View
          key={section.group.id}
          layout={reduced ? undefined : GROUPS_MOVE}
          onLayout={(e) =>
            layout.header(month, section.group.id, e.nativeEvent.layout.y)
          }
          entering={opened === section.group.id ? ROWS_IN : undefined}
          exiting={ROWS_OUT}
          style={[
            styles.container,
            { backgroundColor: theme.colors.surfaceContainerLow },
          ]}
        >
          {section.rows.length === 0 ? (
            <EmptyGroup text={PLAN_COPY.emptyGroup} />
          ) : null}
          {section.rows.map((r, j) => rowOf(section, r, j))}
          {addButton(section)}
        </Animated.View>
      );
    }
    return (
      <Animated.View
        key={section.group.id}
        layout={reduced ? undefined : GROUPS_MOVE}
        onLayout={(e) =>
          layout.header(month, section.group.id, e.nativeEvent.layout.y)
        }
        style={[
          styles.container,
          { backgroundColor: theme.colors.surfaceContainerLow },
        ]}
      >
        <Arrive index={order.get(section.group.id) ?? 0}>
          <GroupHeader
            section={section}
            expanded={expanded}
            onToggle={() => toggle(section.group.id)}
            onMenu={
              section.group.archivedAt === null
                ? () => setRowMenu(section.group.id)
                : undefined
            }
          />
        </Arrive>
        {menuOf(section)}
        {expanded ? (
          <Animated.View
            entering={opened === section.group.id ? ROWS_IN : undefined}
            exiting={ROWS_OUT}
          >
            {section.rows.length === 0 ? (
              <EmptyGroup text={PLAN_COPY.emptyGroup} />
            ) : null}
            {section.rows.map((r, j) => rowOf(section, r, j))}
            {addButton(section)}
          </Animated.View>
        ) : null}
      </Animated.View>
    );
  };
  return (
    <Refreshable>
      <ScreenScrollView
        nestedScrollEnabled
        onScrollY={layout.scrolled}
        onLayout={(e) => layout.viewport(e.nativeEvent.layout.height)}
      >
        {archiveAsk ? (
          <ConfirmDialog
            title={archiveGroupTitle(archiveAsk.group.name, archiveAsk.lines)}
            confirm={PLAN_COPY.archive}
            cancel={PLAN_COPY.cancel}
            onConfirm={() => {
              const ask = archiveAsk;
              setArchiveAsk(null);
              void archiveGroup(ask.group);
            }}
            onClose={() => setArchiveAsk(null)}
          />
        ) : null}
        {deleteAsk ? (
          <DeleteDialog
            line={deleteAsk.line}
            count={deleteAsk.count}
            onClose={() => setDeleteAsk(null)}
            onArchive={() => {
              const { line } = deleteAsk;
              setDeleteAsk(null);
              void archiveLine(line);
            }}
            onDelete={() => {
              const { line } = deleteAsk;
              setDeleteAsk(null);
              void deleteLine(line, false);
            }}
          />
        ) : null}
        <PlanViewSegment value="lines" />
        <Animated.View entering={viewEnter}>
          <ArrivalScope first={firstArrival(switched)}>
            <Animated.View
              key={month}
              entering={slides.current ? slide.entering : undefined}
              exiting={slide.exiting}
              onLayout={(e) => layout.top(month, e.nativeEvent.layout.y)}
            >
              {resume ? (
                <View style={styles.resume}>
                  <Button
                    variant="text"
                    icon="arrow_forward"
                    label={PLAN_COPY.resumeSetup}
                    onPress={() => router.push(resume as `/setup/${string}`)}
                  />
                </View>
              ) : null}
              <Arrive index={1}>
                {text.note ? <MonthNote note={text.note} /> : null}
                <PlanSummaryFigures
                  summary={view.summary}
                  month={month}
                  currentMonth={bounds.current}
                  rules={ctx.rules}
                />
              </Arrive>
              {view.bands.map((band) => {
                // A band whose only group has its name stands alone (Q8):
                // it takes the group's chevron and menu.
                const alone = bandAlone(band);
                return (
                  <Fragment key={band.kind}>
                    <Arrive index={order.get(band.kind) ?? 0}>
                      {alone ? (
                        <BandHeader
                          kind={band.kind}
                          subtotal={band.subtotal}
                          expanded={!collapsed.has(alone.group.id)}
                          onToggle={() => toggle(alone.group.id)}
                          spoken={groupLabel(alone)}
                          onMenu={
                            alone.group.archivedAt === null
                              ? () => setRowMenu(alone.group.id)
                              : undefined
                          }
                        />
                      ) : (
                        <BandHeader kind={band.kind} subtotal={band.subtotal} />
                      )}
                      {alone ? menuOf(alone, true) : null}
                    </Arrive>
                    {band.sections.map((section) =>
                      sectionOf(section, alone !== null),
                    )}
                  </Fragment>
                );
              })}
              {footer ? (
                <View style={styles.footer}>
                  <Button
                    variant="text"
                    label={footer}
                    onPress={() => setRevealed(month)}
                  />
                </View>
              ) : null}
            </Animated.View>
          </ArrivalScope>
        </Animated.View>
      </ScreenScrollView>
    </Refreshable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  resume: {
    alignItems: "flex-start",
    paddingHorizontal: space[1],
    marginTop: space[2],
  },
  // A long press's menu: under the row's top end, a header's or a one-line
  // group's; a band's starts under the space above its name.
  rowMenu: { top: size.touchTarget, right: 0, width: size.touchTarget },
  bandMenu: {
    top: space[6] + size.touchTarget,
    right: CONTAINER_MARGIN,
    width: size.touchTarget,
  },
  // Each group in its own container (P6): `surfaceContainerLow`,
  // `corner.large`, `space.3` between containers (and under a band's name).
  container: {
    marginHorizontal: CONTAINER_MARGIN,
    marginTop: space[3],
    borderRadius: corner.large,
    overflow: "hidden",
  },
  // The icon on the names' edge, lines or none (16 + 40 + 16), less the
  // button's 16dp padding before it.
  addLine: {
    alignItems: "flex-start",
    paddingStart: space[4] + size.avatar + space[4] - space[4],
  },
  footer: {
    alignItems: "flex-start",
    paddingHorizontal: space[1],
    marginTop: space[4],
  },
});
