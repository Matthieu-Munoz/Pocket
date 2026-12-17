"use client";

import {
  type Account,
  type AccountWithBalance,
  type Cents,
  type Group,
  type Id,
  type IsoDate,
  inputOfMonth,
  type Line,
  type LineKind,
  type LineOverride,
  type MonthInput,
  type MonthKey,
  type MonthStartRule,
  monthClosedMessage,
  monthWords,
  newId,
  type PlanBar,
  type PlanBoard,
  type PlanPocket,
  type PotWithBalance,
  planPocket,
  type SetupStep,
  type SubscriptionsBundle,
  type savingsLinePrefill,
  startingKind,
  type Transaction,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import {
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { apiErrorMessage } from "@/lib/api";
import "@/ui/plan/plan.css";
import { HomeHeader } from "@/ui/bars/month-header";
import { DiscardDialog } from "@/ui/plan/discard-dialog";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { GroupEditorDialog } from "@/ui/plan/group-editor";
import {
  bandNeighbour as bandNeighbourOf,
  groupMovePatches,
} from "@/ui/plan/group-moves";
import { type GroupLook, nextGroupColor } from "@/ui/plan/group-style";
import { InstalmentDialog } from "@/ui/plan/instalment-dialog";
import { instalmentViews } from "@/ui/plan/instalment-meta";
import { InstalmentProgress } from "@/ui/plan/instalment-progress";
import { LineEditor } from "@/ui/plan/line-editor";
import { emptyLineForm, lineFormFromLine } from "@/ui/plan/line-form";
import { neighbourAfterRemoval, nextRowId } from "@/ui/plan/list-nav";
import { useStoreWriter } from "@/ui/plan/local-data";
import { OverridesSection } from "@/ui/plan/overrides-section";
import { BudgetBar, BudgetSection, clusterId } from "@/ui/plan/plan-bars";
import {
  archiveGroupTitle,
  deleteLineBody,
  deleteLineTitle,
  notStartedText,
} from "@/ui/plan/plan-copy";
import { PlanMonths, SubscriptionList } from "@/ui/plan/plan-months";
import { BudgetPocket } from "@/ui/plan/plan-pocket";
import type { PlanView } from "@/ui/plan/plan-view";
import { saveGroup as saveGroupLook } from "@/ui/plan/plan-writes";
import { SetAsideDialog } from "@/ui/plan/set-aside-dialog";
import {
  emptySetAsideForm,
  offersSetAside,
  setAsideFromBill,
} from "@/ui/plan/set-aside-form";
import { EmptyState } from "@/ui/pocket/empty-state";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { Button } from "@/ui/system/button";
import { LiveAmounts } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import { IconButton } from "@/ui/system/icon-button";
import type { IconName } from "@/ui/system/icon-names";
import {
  contextMenuHandler,
  Menu,
  type MenuHandle,
  type MenuItem,
  type MenuSection,
} from "@/ui/system/menu";
import { clockValue } from "@/ui/system/motion-clock";
import { useSnackbar } from "@/ui/system/snackbar";
import { TopAppBar } from "@/ui/system/top-app-bar";
import { useCompact } from "@/ui/system/use-compact";

export type PlanSelection =
  | { kind: "line"; line: Line; transactionCount: number }
  | {
      kind: "new";
      groupId: Id;
      savings?: NonNullable<ReturnType<typeof savingsLinePrefill>>;
    }
  | null;

export type PlanScreenProps = {
  month: MonthKey;
  current: MonthKey;
  /** Today (Europe/Paris), for the month switcher's text. */
  today: IsoDate;
  min: MonthKey;
  max: MonthKey;
  rules: MonthStartRule[];
  /** Closed months, for the month heading's `task_alt` and the month list. */
  closedMonths: readonly MonthKey[];
  /** The shown closed month's _Modifié après clôture_, null when none. */
  lateChange?: Cents | null;
  view: PlanView;
  board: PlanBoard;
  input: MonthInput;
  panel?: string;
  source?: string;
  newKind?: LineKind;
  subscriptions: SubscriptionsBundle | null;
  showNotStarted: boolean;
  archivedView: boolean;
  groups: Group[];
  archivedGroups: Group[];
  lines: Line[];
  archivedLines: Line[];
  overrides: LineOverride[];
  accounts: AccountWithBalance[];
  /** Every account, archived ones too: a line follows its account's month. */
  calendarAccounts: Account[];
  pots: PotWithBalance[];
  /** Every live row on an instalment line (their progress). */
  instalmentTransactions?: Transaction[];
  defaultAccountId: Id | null;
  /** The setup step to resume, while setup isn't finished. */
  setupStep: SetupStep | null;
  selection: PlanSelection;
  /** A line's live operations (a row's menu asks before deleting). */
  countOperations: (lineId: Id) => number;
};

/** The two panes share the page from large, below that the editor replaces the list. */
const LARGE = "(min-width: 75rem)";
const isLarge = () =>
  typeof window !== "undefined" && window.matchMedia(LARGE).matches;

/** The line's create body, for undoing a delete (same id, same place). */
function recreateBody(line: Line) {
  const { createdAt: _c, updatedAt: _u, archivedAt: _a, ...fields } = line;
  return fields;
}

const rowDomId = (id: string) => `ligne-${id}`;

export function PlanScreen(props: PlanScreenProps) {
  const compact = useCompact();
  const {
    month,
    current,
    view,
    board,
    panel,
    groups,
    lines,
    selection,
    archivedView,
    setupStep,
  } = props;
  const router = useRouter();
  const snackbar = useSnackbar();
  const writer = useStoreWriter();
  const { run } = writer;
  const [, startTransition] = useTransition();
  const dirty = useRef(false);
  const rowRefs = useRef(new Map<string, HTMLElement>());
  /** The same actions as the editor, via right-click or the context-menu key. */
  const contextMenus = useRef(new Map<string, MenuHandle>());
  const detailRef = useRef<HTMLElement>(null);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [marked, setMarked] = useState<Id | null>(null);
  const [active, setActive] = useState<Id | null>(null);
  const [focusDetail, setFocusDetail] = useState<Id | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<PlanPocket | null>(null);
  const [resetting, reset] = useState(false);
  const onPreview = useCallback((value: PlanPocket | null) => {
    if (!value) reset(true);
    setPreview(value);
  }, []);
  useEffect(() => {
    if (!resetting) return;
    const finish = setTimeout(
      () => reset(false),
      clockValue("--budget-plan") + 50,
    );
    return () => clearTimeout(finish);
  }, [resetting]);
  const [saved, setSaved] = useState<Id | null>(null);
  const listRef = useRef<HTMLElement>(null);
  const scroll = useRef(0);
  const [groupEditor, setGroupEditor] = useState<{
    group: Group | null;
    /** The group's id; a new group's is chosen when the editor opens, so a retry reuses it. */
    id: Id;
    look: GroupLook;
  } | null>(null);
  const [archiveAsk, setArchiveAsk] = useState<{
    group: Group;
    lines: number;
  } | null>(null);
  const [deleteAsk, setDeleteAsk] = useState<{
    line: Line;
    count: number;
  } | null>(null);

  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(
      () => setSaved(null),
      clockValue("--budget-plan") * 2,
    );
    return () => clearTimeout(timer);
  }, [saved]);

  const href = useCallback(
    (extra: Record<string, string | undefined> = {}) => {
      const query = new URLSearchParams();
      if (month !== current) query.set("month", month);
      if (props.showNotStarted) query.set("all", "1");
      for (const [key, value] of Object.entries(extra)) {
        if (value === undefined) query.delete(key);
        else query.set(key, value);
      }
      const search = query.toString();
      return search ? `/plan?${search}` : "/plan";
    },
    [month, current, props.showNotStarted],
  );

  // A write changes the store's state, which renders again: nothing to refresh.
  const go = (to: string) =>
    startTransition(() => {
      router.push(to, { scroll: false });
    });

  /** In-app navigation; with unsaved changes it asks first (patterns § Leaving unsaved changes). */
  const navigate = (to: string, opts: { replace?: boolean } = {}) => {
    if (dirty.current) {
      setPendingHref(to);
      return false;
    }
    if (opts.replace) router.replace(to, { scroll: false });
    else router.push(to, { scroll: false });
    return true;
  };

  const fail = (error: unknown) => {
    snackbar.show(apiErrorMessage(error));
  };

  // ---- instalments and set-asides (plan.md § Instalment purchase, § Set-aside) ----

  const instalmentTransactions = props.instalmentTransactions;
  const instalments = useMemo(
    () =>
      instalmentViews([...lines, ...props.archivedLines], {
        current,
        rules: props.rules,
        overrides: props.overrides,
        accounts: props.calendarAccounts,
        transactions: instalmentTransactions ?? [],
      }),
    [
      lines,
      props.archivedLines,
      current,
      props.rules,
      props.overrides,
      props.calendarAccounts,
      instalmentTransactions,
    ],
  );
  const setAsideCtx = {
    current,
    groups,
    accounts: props.accounts,
    pots: props.pots,
    defaultAccountId: props.defaultAccountId,
  };
  // ---- the list's rows, in reading order (expanded and one-row groups) ----

  const selectedId = selection?.kind === "line" ? selection.line.id : null;
  const rowIds = board.sections.flatMap((section) =>
    section.clusters.flatMap((cluster) =>
      cluster.foldable && !expanded.has(clusterId(section, cluster))
        ? []
        : cluster.rows.map((row) => row.line.id),
    ),
  );
  const activeId =
    (active && rowIds.includes(active) ? active : null) ??
    (selectedId && rowIds.includes(selectedId) ? selectedId : null) ??
    rowIds[0] ??
    null;

  const focusRow = (id: string | null) => {
    if (id) rowRefs.current.get(id)?.focus();
  };

  /** Click or Enter: the line in the detail pane (a page below large). */
  const openRow = (id: Id, focusEditor: boolean) => {
    setActive(id);
    if (id === selectedId) {
      // Already in the pane: focus its first field.
      if (focusEditor) {
        detailRef.current
          ?.querySelector<HTMLElement>("form input, form select")
          ?.focus();
      }
      return;
    }
    if (
      navigate(
        href({
          line: id,
          source: panel === "subscriptions" ? panel : undefined,
        }),
      ) &&
      focusEditor
    )
      setFocusDetail(id);
  };

  // R32: the list is a listbox with roving focus; ↑/↓ preview from large.
  const onRowKeyDown = (id: Id) => (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openRow(id, true);
      return;
    }
    const next = nextRowId(rowIds, id, event.key);
    if (next === null) return;
    event.preventDefault();
    setActive(next as Id);
    focusRow(next);
    if (isLarge() && next !== selectedId) {
      navigate(href({ line: next }), { replace: true });
    }
  };

  // ---- groups ----

  const allGroups = [...groups, ...props.archivedGroups];
  const linesOf = (groupId: string) => [
    ...lines.filter((l) => l.groupId === groupId),
    ...props.archivedLines.filter((l) => l.groupId === groupId),
  ];

  /** Throws on failure: the dialog shows the message with _Réessayer_ (R13). */
  const saveGroup = async (look: GroupLook) => {
    if (!groupEditor) return;
    await saveGroupLook(writer, {
      groupId: groupEditor.group?.id ?? null,
      id: groupEditor.id,
      look,
    });
    setGroupEditor(null);
  };

  // A group moves among its band's groups only (plan.md, `group-moves`).
  const bandOf = new Map<string, LineKind>(
    view.bands.flatMap((b) => b.groups.map((g) => [g.group.id, b.kind])),
  );
  const bandNeighbour = (group: Group, by: -1 | 1) =>
    bandNeighbourOf(groups, bandOf, group, by);

  const moveGroup = async (group: Group, by: -1 | 1) => {
    const patches = groupMovePatches(groups, bandOf, group, by);
    if (patches.length === 0) return;
    try {
      for (const { id, sortOrder } of patches) {
        await run({ type: "group.patch", id, body: { sortOrder } });
      }
    } catch (error) {
      fail(error);
    }
  };

  const archiveGroup = async (group: Group) => {
    try {
      await run({ type: "group.archive", id: group.id });
    } catch (error) {
      fail(error);
    }
  };

  const deleteGroup = async (group: Group) => {
    if (linesOf(group.id).length > 0) {
      snackbar.show("Déplace ou supprime ses lignes d’abord.");
      return;
    }
    try {
      await run({ type: "group.delete", id: group.id });
      snackbar.show("Groupe supprimé", {
        label: "Annuler",
        onAction: () => {
          run({
            type: "group.create",
            body: {
              id: group.id,
              name: group.name,
              icon: group.icon,
              color: group.color,
              sortOrder: group.sortOrder,
            },
          }).catch(fail);
        },
      });
    } catch (error) {
      fail(error);
    }
  };

  const editGroup = (group: Group) =>
    setGroupEditor({
      group,
      id: group.id,
      look: {
        name: group.name,
        icon: group.icon as IconName,
        color: group.color,
      },
    });

  /** _Monter_ / _Descendre_ inside the group's band, left out at its edges. */
  const groupMoves = (group: Group): MenuItem[] => [
    ...(bandNeighbour(group, -1)
      ? [
          {
            label: "Monter",
            icon: "expand_less",
            onSelect: () => void moveGroup(group, -1),
          } satisfies MenuItem,
        ]
      : []),
    ...(bandNeighbour(group, 1)
      ? [
          {
            label: "Descendre",
            icon: "expand_more",
            onSelect: () => void moveGroup(group, 1),
          } satisfies MenuItem,
        ]
      : []),
  ];

  const archiveGroupItem = (group: Group): MenuItem => {
    const activeLines = lines.filter((l) => l.groupId === group.id).length;
    return {
      label: "Archiver le groupe",
      icon: "archive",
      onSelect: () =>
        activeLines > 0
          ? setArchiveAsk({ group, lines: activeLines })
          : void archiveGroup(group),
    };
  };

  const groupMenu = (group: Group): MenuItem[] => [
    {
      label: "Modifier le groupe",
      icon: "edit",
      onSelect: () => editGroup(group),
    },
    {
      label: "Ajouter une ligne",
      icon: "add",
      onSelect: () => navigate(href({ line: "new", group: group.id })),
    },
    ...groupMoves(group),
    archiveGroupItem(group),
    {
      label: "Supprimer",
      icon: "delete",
      destructive: true,
      onSelect: () => void deleteGroup(group),
    },
  ];

  const newGroup = () =>
    setGroupEditor({
      group: null,
      id: newId(),
      look: {
        name: "",
        icon: "cottage",
        color: nextGroupColor(allGroups.map((g) => g.color)),
      },
    });

  // ---- lines ----

  const moveLine = async (line: Line, by: -1 | 1) => {
    const siblings = lines
      .filter((l) => l.groupId === line.groupId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const i = siblings.findIndex((l) => l.id === line.id);
    const j = i + by;
    const other = siblings[j];
    if (i < 0 || !other) return;
    siblings[i] = other;
    siblings[j] = line;
    try {
      for (const [index, l] of siblings.entries()) {
        if (l.sortOrder !== index) {
          await run({
            type: "line.patch",
            id: l.id,
            body: { sortOrder: index },
          });
        }
      }
    } catch (error) {
      fail(error);
    }
  };

  /**
   * Where the selection goes once `line` leaves the list: the next row (or
   * the previous at the end) from large; the list itself below (patterns §
   * List-detail, Rules).
   */
  const afterRemoval = (line: Line) => {
    const next = isLarge() ? neighbourAfterRemoval(rowIds, line.id) : null;
    return href({ line: next ?? undefined });
  };

  const archiveLine = async (line: Line) => {
    try {
      await run({ type: "line.archive", id: line.id });
      dirty.current = false;
      go(afterRemoval(line));
      snackbar.show("Ligne archivée", {
        label: "Annuler",
        onAction: () => {
          run({ type: "line.unarchive", id: line.id }).then(() => {
            go(isLarge() ? href({ line: line.id }) : href());
          }, fail);
        },
      });
    } catch (error) {
      fail(error);
    }
  };

  /**
   * Deletes the line. Without history it offers undo; after the
   * confirmation dialog (history) it doesn't: never confirm then also offer
   * undo (patterns § Dialog rules), and undo couldn't put the operations back
   * on the line anyway.
   */
  const deleteLine = async (line: Line, withUndo: boolean) => {
    const saved = props.overrides.filter((o) => o.lineId === line.id);
    try {
      await run({ type: "line.delete", id: line.id });
      dirty.current = false;
      go(afterRemoval(line));
      if (!withUndo) return;
      snackbar.show("Ligne supprimée", {
        label: "Annuler",
        onAction: () => {
          (async () => {
            await run({ type: "line.create", body: recreateBody(line) });
            for (const o of saved) {
              await run({
                type: "lineOverride.put",
                lineId: line.id,
                month: o.month,
                body: { amount: o.amount },
              });
            }
          })().then(() => {
            go(isLarge() ? href({ line: line.id }) : href());
          }, fail);
        },
      });
    } catch (error) {
      fail(error);
    }
  };

  /** The group a line is the only row of this month (P4), or null. */
  const oneLineGroupOf = (line: Line): Group | null => {
    const shown = view.groups.find((g) => g.group.id === line.groupId);
    return shown && shown.rows.length === 1 && !shown.group.archivedAt
      ? shown.group
      : null;
  };

  /**
   * The editor's `more_vert` menu (plan.md § Line editor): _Archiver la
   * ligne_, then for a one-line group a _Groupe_ section with the group's
   * actions (P4), then _Supprimer la ligne_ after a divider. A one-line
   * group's row opens it on right-click.
   */
  const lineMenu = (line: Line, count: number | null): MenuSection[] => {
    const alone = oneLineGroupOf(line);
    const sections: MenuSection[] = [{ items: lineItems(line, count, !alone) }];
    if (alone) {
      sections.push({
        title: "Groupe",
        items: [
          {
            label: "Modifier le groupe",
            icon: "edit",
            onSelect: () => editGroup(alone),
          },
          ...groupMoves(alone),
          archiveGroupItem(alone),
        ],
      });
    }
    return sections;
  };

  /** With operations, the dialog; without, deleted with undo (plan.md § Archive and delete). */
  const askDelete = async (line: Line, known: number | null) => {
    try {
      const count = known ?? props.countOperations(line.id as Id);
      if (count > 0) setDeleteAsk({ line, count });
      else await deleteLine(line, true);
    } catch (error) {
      fail(error);
    }
  };

  const lineItems = (
    line: Line,
    /** The line's operations, null when not known yet (a row's menu). */
    count: number | null,
    movable: boolean,
  ): MenuItem[] => [
    ...(movable
      ? [
          {
            label: "Monter",
            icon: "expand_less",
            onSelect: () => void moveLine(line, -1),
          } satisfies MenuItem,
          {
            label: "Descendre",
            icon: "expand_more",
            onSelect: () => void moveLine(line, 1),
          } satisfies MenuItem,
        ]
      : []),
    {
      label: "Archiver la ligne",
      icon: "archive",
      onSelect: () => void archiveLine(line),
    },
    {
      label: "Supprimer la ligne",
      icon: "delete",
      destructive: true,
      onSelect: () => void askDelete(line, count),
    },
  ];

  const onSaved = (line: Line) => {
    dirty.current = false;
    setMarked(line.id);
    setSaved(line.id);
    setActive(line.id);
    const stay =
      isLarge() && selection?.kind === "line" && panel !== "provision";
    if (stay) {
      // The pane stays open. Its refreshed editor must not reclaim focus
      // from the saved option, even when Enter opened the original editor.
      setFocusDetail(null);
      rowRefs.current.get(line.id)?.focus({ preventScroll: true });
    }
    go(
      stay
        ? href({ line: line.id, source: props.source })
        : href({
            panel: props.source === "subscriptions" ? props.source : undefined,
          }),
    );
  };

  const onDirtyChange = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);

  const closeDetail = (id: Id | null) => {
    dirty.current = false;
    setMarked(id);
    if (id) setActive(id);
    router.push(
      href({
        panel: props.source === "subscriptions" ? props.source : undefined,
      }),
      { scroll: false },
    );
  };

  const empty = lines.length === 0;
  const setupHref = setupStep ? `/setup/${setupStep}` : null;
  const hasDetail =
    selection !== null ||
    panel === "split" ||
    panel === "provision" ||
    panel === "groups" ||
    panel === "subscriptions";
  const detailKey = [
    month,
    panel,
    selectedId,
    selection?.kind,
    props.newKind,
    selection?.kind === "new" ? selection.groupId : "",
    selection?.kind === "new" ? selection.savings?.potId : "",
  ].join("-");
  const previous = useRef({ key: detailKey, month, hasDetail, selectedId });
  const play = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { key: detailKey, month, hasDetail, selectedId };
    if (before.key === detailKey) return;
    const wide = isLarge(),
      switched = before.month !== month;
    if (switched) {
      scroll.current = 0;
      window.scrollTo(0, 0);
    }
    if (!wide) {
      window.scrollTo(0, hasDetail ? 0 : scroll.current);
      const returning = before.selectedId ?? marked;
      if (!hasDetail && !switched && returning)
        rowRefs.current.get(returning)?.focus({ preventScroll: true });
      if (
        hasDetail &&
        selection?.kind === "line" &&
        focusDetail !== selectedId
      ) {
        detailRef.current
          ?.querySelector<HTMLElement>("h2[tabindex]")
          ?.focus({ preventScroll: true });
      }
    }
    const target =
      switched || (!wide && !hasDetail) ? listRef.current : detailRef.current;
    if (!target) return;
    target.scrollTop = 0;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    const shift = switched
      ? before.month < month
        ? 30
        : -30
      : wide
        ? 0
        : hasDetail
          ? 30
          : -30;
    play.current = target.animate(
      [
        { opacity: 0, translate: `${shift}px` },
        { opacity: 1, translate: "0px" },
      ],
      {
        duration: clockValue(
          shift ? "--duration-spatial-fast" : "--duration-exit",
        ),
        easing: "cubic-bezier(.2,0,0,1)",
      },
    );
    const stop = () => play.current?.cancel();
    reduced.addEventListener("change", stop);
    return () => {
      stop();
      reduced.removeEventListener("change", stop);
    };
  }, [
    detailKey,
    hasDetail,
    month,
    marked,
    selectedId,
    selection?.kind,
    focusDetail,
  ]);

  useEffect(() => {
    if (hasDetail || isLarge()) return;
    const keep = () => {
      scroll.current = window.scrollY;
    };
    window.addEventListener("scroll", keep, { passive: true });
    return () => window.removeEventListener("scroll", keep);
  }, [hasDetail]);

  const newLine = (kind: LineKind) => {
    const group =
      groups.find((g) => startingKind(g).kind === kind) ?? groups[0];
    if (group) navigate(href({ line: "new", kind, group: group.id }));
    else newGroup();
  };
  const adds: MenuItem[] = [
    { label: "Revenu", icon: "payments", onSelect: () => newLine("income") },
    {
      label: "Dépense à date fixe",
      icon: "event_repeat",
      onSelect: () => newLine("bill"),
    },
    {
      label: "Dépense au fil du mois",
      icon: "shopping_cart",
      onSelect: () => newLine("spending"),
    },
    { label: "Épargne", icon: "savings", onSelect: () => newLine("savings") },
    {
      label: "Achat en plusieurs fois",
      icon: "splitscreen",
      onSelect: () => navigate(href({ panel: "split" })),
    },
    {
      label: "Provision pour une facture",
      icon: "request_quote",
      onSelect: () => navigate(href({ panel: "provision" })),
    },
  ];
  const places: MenuItem[] = [
    {
      label: "Groupes",
      icon: "tune",
      onSelect: () => navigate(href({ panel: "groups" })),
    },
  ];
  const onMonth = (m: MonthKey) => {
    if (navigate(href({ month: m === current ? undefined : m })))
      window.scrollTo(0, 0);
  };
  const onCover = (row: PlanBar) =>
    navigate(href({ line: row.line.id, panel: "cover" }));

  if (archivedView) {
    return (
      <ArchivedLines
        groups={allGroups}
        lines={props.archivedLines}
        onUnarchive={async (line) => {
          const group = allGroups.find((g) => g.id === line.groupId);
          try {
            if (group?.archivedAt) {
              await run({ type: "group.unarchive", id: group.id });
            }
            await run({ type: "line.unarchive", id: line.id });
          } catch (error) {
            fail(error);
          }
        }}
      />
    );
  }

  const renderRow = (row: PlanBar, group: Group) => {
    const { line } = row,
      id = line.id;
    const sections = lineMenu(line, null);
    return (
      <BudgetBar
        key={id}
        group={group}
        name={line.name}
        hint={row.hint}
        amount={row.amount}
        ratio={row.ratio}
        outline={row.outline}
        id={rowDomId(id)}
        role="option"
        aria-selected={selectedId === id}
        spoken={row.spoken}
        data-saved={saved === id || undefined}
        ref={(node) => {
          if (node) rowRefs.current.set(id, node);
          else rowRefs.current.delete(id);
        }}
        tabIndex={activeId === id ? 0 : -1}
        onClick={() => openRow(id, false)}
        onKeyDown={onRowKeyDown(id)}
        onContextMenu={
          line.archivedAt
            ? undefined
            : contextMenuHandler(
                { sections },
                (event: MouseEvent<HTMLElement>) =>
                  contextMenus.current.get(id)?.openAt(event),
              )
        }
      />
    );
  };
  const horizon = (
    <PlanMonths
      key={month}
      month={month}
      board={board}
      empty={empty}
      onMonth={onMonth}
      onOpen={(id) => openRow(id, false)}
      onSubscriptions={() => navigate(href({ panel: "subscriptions" }))}
      onArchives={() => navigate(href({ archived: "1" }))}
      compact={compact}
    />
  );
  const animate = Boolean(preview || resetting || saved || ownChangeNow());
  const list = (
    <div
      data-future={month > current || undefined}
      data-plan-animate={animate || undefined}
    >
      <BudgetPocket
        opening={view.summary.opening}
        rules={props.rules}
        board={board}
        preview={hasDetail && !board.closed && isLarge() ? preview : null}
        current={current}
        month={month}
        onMonth={onMonth}
        onCover={onCover}
        animate={animate}
      />
      {empty && setupHref ? (
        <Button className="mt-4" variant="tonal" href={setupHref}>
          Reprendre les premiers pas
        </Button>
      ) : null}
      {board.sections.map((section) => (
        <BudgetSection
          key={section.kind}
          section={section}
          expanded={expanded}
          toggle={toggle}
          renderRow={renderRow}
          onAdd={() => newLine(section.kind)}
        />
      ))}
      {/* Keep popovers outside the listboxes, whose only children are options. */}
      {lines.map((line) =>
        rowIds.includes(line.id) ? (
          <Menu
            key={line.id}
            contextOnly
            label={`Plus d’actions pour ${line.name}`}
            ref={(handle) => {
              if (handle) contextMenus.current.set(line.id, handle);
              else contextMenus.current.delete(line.id);
            }}
            sections={lineMenu(line, null)}
          />
        ) : null,
      )}
      {view.notStarted && !props.showNotStarted ? (
        <Button variant="text" href={href({ all: "1" })} className="mt-6">
          {notStartedText(
            view.notStarted.count,
            monthWords(view.notStarted.month, current),
          )}
        </Button>
      ) : null}
      {props.showNotStarted
        ? lines
            .filter((line) => line.startMonth > month)
            .map((line) => (
              <button
                type="button"
                className="plan-link"
                key={line.id}
                onClick={() => openRow(line.id, false)}
              >
                {line.name} · {monthWords(line.startMonth, current)}
              </button>
            ))
        : null}
      {!empty || props.archivedLines.length ? (
        <div className="large:hidden">{horizon}</div>
      ) : null}
    </div>
  );

  let detail: React.ReactNode = null;
  const previewProps = {
    input: props.input,
    today: props.today,
    onPreview,
    onDirtyChange,
  };
  const editorCommon = {
    ...previewProps,
    groups,
    accounts: props.accounts,
    pots: props.pots,
    rules: props.rules,
    month,
    current,
    onSaved,
  };
  if (panel === "groups" || panel === "subscriptions") {
    detail = (
      <>
        <div className="flex min-h-14 items-center">
          <IconButton
            className="large:hidden"
            label="Retour au plan"
            icon="arrow_back"
            onClick={() => closeDetail(null)}
          />
          <h2 className="flex-1 text-headline-small">
            {panel === "groups" ? "Groupes" : "Abonnements"}
          </h2>
          <IconButton
            className="max-large:hidden"
            label="Fermer"
            icon="close"
            onClick={() => closeDetail(null)}
          />
        </div>
        {panel === "groups" ? (
          <>
            <Button
              className="my-3"
              icon="add"
              variant="tonal"
              onClick={newGroup}
            >
              Nouveau groupe
            </Button>
            <ul className="divide-y divide-divider">
              {groups.map((group) => (
                <li key={group.id} className="flex min-h-14 items-center gap-3">
                  <GroupAvatar
                    color={group.color}
                    icon={group.icon}
                    size="dense"
                  />
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    {group.name}
                  </span>
                  <Menu
                    label={`Plus d’actions pour ${group.name}`}
                    items={groupMenu(group)}
                  />
                </li>
              ))}
            </ul>
          </>
        ) : props.subscriptions ? (
          <SubscriptionList
            bundle={props.subscriptions}
            overrides={props.overrides}
            today={props.today}
            onOpen={(id) => openRow(id, false)}
          />
        ) : null}
      </>
    );
  } else if (panel === "split") {
    detail = (
      <InstalmentDialog
        key={month}
        open
        {...previewProps}
        current={current}
        groups={groups}
        accounts={props.accounts}
        defaultAccountId={props.defaultAccountId}
        onClose={() => closeDetail(null)}
        onSaved={onSaved}
      />
    );
  } else if (panel === "provision") {
    detail = (
      <SetAsideDialog
        key={detailKey}
        {...previewProps}
        initial={
          selection?.kind === "line"
            ? setAsideFromBill(selection.line, setAsideCtx)
            : emptySetAsideForm(setAsideCtx)
        }
        ctx={setAsideCtx}
        onClose={() => closeDetail(null)}
        onSaved={(made) => onSaved(made.bill)}
      />
    );
  } else if (selection?.kind === "line") {
    const { line, transactionCount } = selection;
    const progress = instalments.get(line.id);
    const lineGroup = groups.find((g) => g.id === line.groupId);
    // plan.md § Set-aside: a non-monthly bill not yet paid from a pot, with
    // an occurrence left.
    const canSetAside = offersSetAside(line, current);
    // P10: the row it was opened from, so the sentence names its amount.
    const shownRow = view.groups
      .flatMap((g) => g.rows)
      .find((r) => r.line.id === line.id && r.occurs && !r.notDue);
    detail = (
      <LineEditor
        key={`${detailKey}-${line.updatedAt}-${shownRow?.override}`}
        prefillAmount={
          panel === "cover" &&
          shownRow &&
          board.cover.some((r) => r.line.id === line.id)
            ? Math.max(
                0,
                shownRow.amount - shownRow.carried + board.pocket.margin,
              )
            : undefined
        }
        {...editorCommon}
        lineId={line.id}
        initial={lineFormFromLine(line)}
        title={line.name}
        amountFirst
        monthAmount={
          shownRow
            ? {
                month,
                planned: shownRow.amount - shownRow.carried,
                carried: shownRow.carried,
                override: shownRow.override,
              }
            : undefined
        }
        autoFocus={focusDetail === line.id}
        menu={line.archivedAt ? undefined : lineMenu(line, transactionCount)}
        onClose={() => closeDetail(line.id)}
        // From large, Escape goes back to the row and keeps the selection.
        onEscape={() => {
          if (isLarge()) focusRow(line.id);
          else closeDetail(line.id);
        }}
      >
        {props.closedMonths.includes(month) ? (
          // plan.md § States: editing still changes the months to come.
          <p className="mt-4 text-body-medium text-on-surface-variant">
            {monthClosedMessage(month)}
          </p>
        ) : null}
        {progress && lineGroup ? (
          <InstalmentProgress
            view={progress.full}
            color={lineGroup.color}
            className="mt-6"
          />
        ) : null}
        {canSetAside ? (
          <Button
            variant="text"
            icon="savings"
            className="mt-4 self-start"
            onClick={() =>
              navigate(href({ panel: "provision", line: line.id }))
            }
          >
            Mettre de côté chaque mois
          </Button>
        ) : null}
        {(line.frequency !== "monthly" && line.frequency !== "weekly") ||
        line.instalmentCount ||
        props.overrides.some((o) => o.lineId === line.id) ? (
          <OverridesSection
            line={line}
            overrides={props.overrides}
            month={month}
            current={current}
            closedMonths={props.closedMonths}
            today={props.today}
            rules={props.rules}
          />
        ) : null}
      </LineEditor>
    );
  } else if (selection?.kind === "new") {
    const group = groups.find((g) => g.id === selection.groupId) ?? groups[0];
    if (group) {
      detail = (
        <LineEditor
          key={detailKey}
          {...editorCommon}
          initial={{
            ...emptyLineForm({
              groupId: group.id,
              ...(props.newKind
                ? { kind: props.newKind }
                : startingKind(group)),
              startMonth: [month, current].sort()[1] ?? current,
              defaultAccountId: props.defaultAccountId,
            }),
            ...selection.savings,
          }}
          title={
            {
              income: "Nouveau revenu",
              bill: "Nouvelle dépense à date fixe",
              spending: "Nouvelle dépense au fil du mois",
              savings: "Nouvelle épargne",
            }[props.newKind ?? startingKind(group).kind]
          }
          autoFocus
          onClose={() => closeDetail(null)}
        />
      );
    }
  }

  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8 large:max-w-260">
      {hasDetail ? <h1 className="sr-only large:hidden">Plan</h1> : null}
      <div className={cx("contents", hasDetail && "max-large:hidden")}>
        <HomeHeader
          showMonthNote
          actions={
            <Menu
              text="Ligne"
              compactLabel
              label="Ajouter une ligne au plan"
              icon="add"
              className="me-2 gap-1! ps-2! pe-3! medium:me-0"
              items={adds}
              sections={[{ items: places }]}
            />
          }
          nav={{
            month,
            current,
            today: props.today,
            rules: props.rules,
            min: props.min,
            marginFor: empty
              ? undefined
              : (key) =>
                  board.months.find((point) => point.month === key)?.margin ??
                  planPocket(inputOfMonth(props.input, key)).margin,
            max: props.max,
            closed: props.closedMonths.includes(month),
            closedMonths: props.closedMonths,
            lateChange: props.lateChange ?? null,
            hrefFor: (m) => {
              const query = new URLSearchParams();
              if (m !== current) query.set("month", m);
              const search = query.toString();
              return search ? `/plan?${search}` : "/plan";
            },
          }}
        />
      </div>

      <div className="large:grid large:grid-cols-[minmax(0,26.875rem)_minmax(0,1fr)] large:items-start large:gap-16">
        <section
          ref={listRef}
          aria-label="Liste"
          className={cx("min-w-0 pb-8", hasDetail && "max-large:hidden")}
        >
          {list}
        </section>
        <section
          ref={detailRef}
          aria-label="Détail"
          data-plan-detail={hasDetail ? "" : undefined}
          data-full-screen-form={hasDetail ? "" : undefined}
          className={cx(
            "min-w-0 large:sticky large:top-6 large:-mx-2 large:max-h-[max(12rem,100dvh-9rem)] large:overflow-y-auto large:px-2 large:pb-6 large:[scrollbar-width:none]",
            !hasDetail && "max-large:hidden",
          )}
        >
          {detail ? <LiveAmounts>{detail}</LiveAmounts> : horizon}
        </section>
      </div>
      <GroupEditorDialog
        open={groupEditor !== null}
        isNew={groupEditor?.group === null}
        initial={
          groupEditor?.look ?? { name: "", icon: "cottage", color: "ardoise" }
        }
        onClose={() => setGroupEditor(null)}
        onSave={saveGroup}
      />

      <Dialog
        open={archiveAsk !== null}
        alert
        onClose={() => setArchiveAsk(null)}
        title={
          archiveAsk
            ? archiveGroupTitle(archiveAsk.group.name, archiveAsk.lines)
            : ""
        }
        actions={
          <>
            <Button
              variant="text"
              autoFocus
              onClick={() => setArchiveAsk(null)}
            >
              Annuler
            </Button>
            <Button
              variant="text"
              onClick={() => {
                const group = archiveAsk?.group;
                setArchiveAsk(null);
                if (group) void archiveGroup(group);
              }}
            >
              Archiver
            </Button>
          </>
        }
      />

      <Dialog
        open={deleteAsk !== null}
        alert
        onClose={() => setDeleteAsk(null)}
        title={deleteAsk ? deleteLineTitle(deleteAsk.line.name) : ""}
        actions={
          <>
            <Button
              variant="text"
              autoFocus
              onClick={() => {
                const line = deleteAsk?.line;
                setDeleteAsk(null);
                if (line) void archiveLine(line);
              }}
            >
              Archiver
            </Button>
            <Button
              variant="text"
              destructive
              onClick={() => {
                const line = deleteAsk?.line;
                setDeleteAsk(null);
                if (line) void deleteLine(line, false);
              }}
            >
              Supprimer
            </Button>
            <Button variant="text" onClick={() => setDeleteAsk(null)}>
              Annuler
            </Button>
          </>
        }
      >
        {deleteAsk ? deleteLineBody(deleteAsk.count) : null}
      </Dialog>

      <DiscardDialog
        open={pendingHref !== null}
        onContinue={() => setPendingHref(null)}
        onDiscard={() => {
          const to = pendingHref;
          setPendingHref(null);
          dirty.current = false;
          if (to) router.push(to, { scroll: false });
        }}
      />
    </div>
  );
}

/** _Lignes archivées_ (`?archived=1`): each with _Désarchiver_. */
function ArchivedLines({
  groups,
  lines,
  onUnarchive,
}: {
  groups: Group[];
  lines: Line[];
  onUnarchive: (line: Line) => Promise<void>;
}) {
  const [busy, setBusy] = useState<Id | null>(null);
  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8">
      <TopAppBar
        title="Lignes archivées"
        navigation={
          <IconButton icon="arrow_back" label="Retour" href="/plan" />
        }
      />
      {lines.length === 0 ? (
        <EmptyState variant="section" title="Aucune ligne archivée." />
      ) : (
        <ul className="flex flex-col">
          {lines.map((line) => {
            const group = groups.find((g) => g.id === line.groupId);
            return (
              <li
                key={line.id}
                className="flex min-h-14 items-center gap-3 px-4 py-2"
              >
                {group ? (
                  <GroupAvatar
                    color={group.color}
                    icon={group.icon}
                    size="dense"
                  />
                ) : null}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-body-large text-on-surface-variant max-[24.375rem]:whitespace-normal">
                    {line.name}
                  </span>
                  <span className="text-body-medium text-on-surface-variant">
                    Archivée
                  </span>
                </span>
                <Button
                  variant="text"
                  loading={busy === line.id}
                  aria-label={`Désarchiver ${line.name}`}
                  onClick={async () => {
                    setBusy(line.id);
                    await onUnarchive(line);
                    setBusy(null);
                  }}
                >
                  Désarchiver
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
