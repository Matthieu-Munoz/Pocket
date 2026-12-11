"use client";

import {
  type AccountWithBalance,
  type Cents,
  type Group,
  type Id,
  type IsoDate,
  type Line,
  type LineKind,
  type LineOverride,
  type MonthKey,
  type MonthStartRule,
  monthClosedMessage,
  monthWords,
  newId,
  type PotWithBalance,
  type SetAsideResponse,
  type SetupStep,
  type Transaction,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import {
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { PageMonthHeader } from "@/ui/bars/month-header";
import { createOrPatch } from "@/ui/plan/create-or-patch";
import { DiscardDialog } from "@/ui/plan/discard-dialog";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { GroupEditorDialog } from "@/ui/plan/group-editor";
import { GroupHeader } from "@/ui/plan/group-header";
import {
  type GroupLook,
  kindForGroup,
  nextGroupColor,
} from "@/ui/plan/group-style";
import { InstalmentDialog } from "@/ui/plan/instalment-dialog";
import { instalmentViews } from "@/ui/plan/instalment-meta";
import { InstalmentProgress } from "@/ui/plan/instalment-progress";
import { LineEditor } from "@/ui/plan/line-editor";
import { emptyLineForm, lineFormFromLine } from "@/ui/plan/line-form";
import { LineRow } from "@/ui/plan/line-row";
import {
  focusableRowIds,
  neighbourAfterRemoval,
  nextRowId,
} from "@/ui/plan/list-nav";
import { OverridesSection } from "@/ui/plan/overrides-section";
import { BandHeading, NoLineSelected } from "@/ui/plan/plan-band";
import {
  archiveGroupTitle,
  deleteLineBody,
  deleteLineTitle,
  notStartedText,
} from "@/ui/plan/plan-copy";
import { PlanSummaryFigures } from "@/ui/plan/plan-summary";
import type { PlanGroupView, PlanRow, PlanView } from "@/ui/plan/plan-view";
import { SetAsideDialog } from "@/ui/plan/set-aside-dialog";
import {
  emptySetAsideForm,
  offersSetAside,
  type SetAsideForm,
  setAsideFromBill,
} from "@/ui/plan/set-aside-form";
import { EmptyState } from "@/ui/pocket/empty-state";
import { useOnline } from "@/ui/pocket/use-online";
import { Button } from "@/ui/system/button";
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
import { useSnackbar } from "@/ui/system/snackbar";
import { TopAppBar } from "@/ui/system/top-app-bar";

export type PlanSelection =
  | { kind: "line"; line: Line; transactionCount: number }
  | { kind: "new"; groupId: Id }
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
  showNotStarted: boolean;
  archivedView: boolean;
  groups: Group[];
  archivedGroups: Group[];
  lines: Line[];
  archivedLines: Line[];
  overrides: LineOverride[];
  accounts: AccountWithBalance[];
  pots: PotWithBalance[];
  /** Every live row on an instalment line (their progress). */
  instalmentTransactions?: Transaction[];
  defaultAccountId: Id | null;
  /** The setup step to resume, while setup isn't finished. */
  setupStep: SetupStep | null;
  selection: PlanSelection;
};

/** List-detail from large (R9: the 480px list and a 400px+ editor beside the sidebar). */
const LARGE = "(min-width: 75rem)";
const isLarge = () =>
  typeof window !== "undefined" && window.matchMedia(LARGE).matches;
const COLLAPSED_KEY = "pocket.plan.collapsed";

/** The line's create body, for undoing a delete (same id, same place). */
function recreateBody(line: Line) {
  const { createdAt: _c, updatedAt: _u, archivedAt: _a, ...fields } = line;
  return fields;
}

const rowDomId = (id: string) => `ligne-${id}`;

export function PlanScreen(props: PlanScreenProps) {
  const {
    month,
    current,
    view,
    groups,
    lines,
    selection,
    archivedView,
    setupStep,
  } = props;
  const router = useRouter();
  const snackbar = useSnackbar();
  const online = useOnline();
  const [, startTransition] = useTransition();
  const dirty = useRef(false);
  const rowRefs = useRef(new Map<string, HTMLElement>());
  /** One-line groups' row menus, opened on right-click (P4). */
  const contextMenus = useRef(new Map<string, MenuHandle>());
  const detailRef = useRef<HTMLElement>(null);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [marked, setMarked] = useState<Id | null>(null);
  const [active, setActive] = useState<Id | null>(null);
  const [focusDetail, setFocusDetail] = useState<Id | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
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
  const [instalmentOpen, setInstalmentOpen] = useState(false);
  /** The set-aside dialog's starting form (from a bill: _Mettre de côté chaque mois_). */
  const [setAside, setSetAside] = useState<SetAsideForm | null>(null);
  const [deleteAsk, setDeleteAsk] = useState<{
    line: Line;
    count: number;
  } | null>(null);

  // Collapsed groups are remembered per device; all expanded the first time.
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? "[]");
      if (Array.isArray(stored)) setCollapsed(new Set(stored.map(String)));
    } catch {}
  }, []);
  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...next]));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    if (!marked) return;
    const timer = setTimeout(() => setMarked(null), 1200);
    return () => clearTimeout(timer);
  }, [marked]);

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

  const refresh = () => startTransition(() => router.refresh());
  const go = (to: string) =>
    startTransition(() => {
      router.push(to, { scroll: false });
      router.refresh();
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
        transactions: instalmentTransactions ?? [],
      }),
    [
      lines,
      props.archivedLines,
      current,
      props.rules,
      props.overrides,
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
  const onInstalmentSaved = (line: Line) => {
    setInstalmentOpen(false);
    go(href({ line: line.id }));
  };
  // From a bill, the request archives the bill's own line in the same write
  // (`replacesLineId`; its history stays), so the bill isn't planned twice.
  const onSetAsideSaved = (made: SetAsideResponse) => {
    setSetAside(null);
    go(href({ line: made.bill.id }));
  };

  // ---- the list's rows, in reading order (expanded and one-row groups) ----

  const selectedId = selection?.kind === "line" ? selection.line.id : null;
  const rowIds = focusableRowIds(view.groups, collapsed) as Id[];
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
    if (navigate(href({ line: id })) && focusEditor) setFocusDetail(id);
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
    if (groupEditor.group) {
      await api.groupsPatch({
        params: { id: groupEditor.group.id },
        body: look,
      });
    } else {
      const id = groupEditor.id;
      await createOrPatch({
        id,
        list: async () => (await api.groupsList()).groups,
        create: () => api.groupsCreate({ body: { id, ...look } }),
        patch: () => api.groupsPatch({ params: { id }, body: look }),
      });
    }
    setGroupEditor(null);
    refresh();
  };

  // A group moves among its band's groups only (plan.md: a group can't be
  // dragged into another band); the other bands keep their order.
  const bandOf = new Map<string, LineKind>(
    view.bands.flatMap((b) => b.groups.map((g) => [g.group.id, b.kind])),
  );
  const orderedGroups = [...groups].sort((a, b) => a.sortOrder - b.sortOrder);
  /** The group `by` places away in its band, or null at the band's edge. */
  const bandNeighbour = (group: Group, by: -1 | 1): Group | null => {
    const band = bandOf.get(group.id);
    if (band === undefined) return null;
    const peers = orderedGroups.filter((g) => bandOf.get(g.id) === band);
    const k = peers.findIndex((g) => g.id === group.id);
    return k < 0 ? null : (peers[k + by] ?? null);
  };

  const moveGroup = async (group: Group, by: -1 | 1) => {
    const ordered = [...orderedGroups];
    const other = bandNeighbour(group, by);
    const i = ordered.findIndex((g) => g.id === group.id);
    const j = other ? ordered.findIndex((g) => g.id === other.id) : -1;
    if (i < 0 || j < 0 || !other) return;
    ordered[i] = other;
    ordered[j] = group;
    try {
      await Promise.all(
        ordered.map((g, index) =>
          g.sortOrder === index
            ? null
            : api.groupsPatch({
                params: { id: g.id },
                body: { sortOrder: index },
              }),
        ),
      );
      refresh();
    } catch (error) {
      fail(error);
    }
  };

  const archiveGroup = async (group: Group) => {
    try {
      await api.groupsArchive({ params: { id: group.id } });
      refresh();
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
      await api.groupsDelete({ params: { id: group.id } });
      refresh();
      snackbar.show("Groupe supprimé", {
        label: "Annuler",
        onAction: () => {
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
            .then(refresh, fail);
        },
      });
    } catch (error) {
      fail(error);
    }
  };

  /** Menus can't disable an item yet: offline, the write actions are left out (the banner says why). */
  const writable = (items: MenuItem[], writes: readonly string[]) =>
    online ? items : items.filter((i) => !writes.includes(i.label));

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

  const groupMenu = (group: Group): MenuItem[] =>
    writable(
      [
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
      ],
      [
        "Modifier le groupe",
        "Ajouter une ligne",
        "Monter",
        "Descendre",
        "Archiver le groupe",
        "Supprimer",
      ],
    );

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
      await Promise.all(
        siblings.map((l, index) =>
          l.sortOrder === index
            ? null
            : api.linesPatch({
                params: { id: l.id },
                body: { sortOrder: index },
              }),
        ),
      );
      refresh();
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
      await api.linesArchive({ params: { id: line.id } });
      dirty.current = false;
      go(afterRemoval(line));
      snackbar.show("Ligne archivée", {
        label: "Annuler",
        onAction: () => {
          api.linesUnarchive({ params: { id: line.id } }).then(() => {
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
      await api.linesDelete({ params: { id: line.id } });
      dirty.current = false;
      go(afterRemoval(line));
      if (!withUndo) return;
      snackbar.show("Ligne supprimée", {
        label: "Annuler",
        onAction: () => {
          api
            .linesCreate({ body: recreateBody(line) })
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
            .then(() => {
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
        items: writable(
          [
            {
              label: "Modifier le groupe",
              icon: "edit",
              onSelect: () => editGroup(alone),
            },
            ...groupMoves(alone),
            archiveGroupItem(alone),
          ],
          ["Modifier le groupe", "Monter", "Descendre", "Archiver le groupe"],
        ),
      });
    }
    return sections;
  };

  /**
   * A line's live operations, through the list (a row's menu has no count
   * from the server, unlike the editor's).
   */
  const countOperations = async (lineId: Id) => {
    let count = 0;
    let cursor: string | undefined;
    do {
      const page = await api.transactionsList({
        query: { lineId: [lineId], limit: 500, ...(cursor ? { cursor } : {}) },
      });
      count += page.transactions.length;
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    return count;
  };

  /** With operations, the dialog; without, deleted with undo (plan.md § Archive and delete). */
  const askDelete = async (line: Line, known: number | null) => {
    try {
      const count = known ?? (await countOperations(line.id as Id));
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
  ): MenuItem[] =>
    writable(
      [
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
      ],
      ["Monter", "Descendre", "Archiver la ligne", "Supprimer la ligne"],
    );

  const onSaved = (line: Line) => {
    dirty.current = false;
    setMarked(line.id);
    setActive(line.id);
    go(isLarge() ? href({ line: line.id }) : href());
  };

  const onDirtyChange = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);

  /** _Fermer_ (and Escape below large): back to the list, the row marked. */
  const closeDetail = (id: Id | null) => {
    dirty.current = false;
    if (id) {
      setMarked(id);
      setActive(id);
    }
    router.push(href(), { scroll: false });
  };

  // Below large the list comes back with the row you left focused.
  useEffect(() => {
    if (selection === null && marked && !isLarge()) {
      rowRefs.current.get(marked)?.focus({ preventScroll: true });
    }
  }, [selection, marked]);

  // ---- render ----

  const empty = groups.length === 0 && lines.length === 0;
  const setupHref = setupStep ? `/setup/${setupStep}` : null;
  const hasDetail = selection !== null;

  /** _Nouvelle ligne_: in the selected line's group, else the first one. */
  const newLine = () => {
    const groupId =
      (selection?.kind === "line" ? selection.line.groupId : undefined) ??
      groups[0]?.id;
    if (groupId) navigate(href({ line: "new", group: groupId }));
    else newGroup();
  };

  const pageMenu: MenuItem[] = writable(
    [
      {
        label: "Nouvelle ligne",
        icon: "add",
        onSelect: newLine,
      },
      {
        label: "Paiement en plusieurs fois",
        icon: "add",
        onSelect: () => setInstalmentOpen(true),
      },
      {
        label: "Provision",
        icon: "add",
        onSelect: () => setSetAside(emptySetAsideForm(setAsideCtx)),
      },
      { label: "Nouveau groupe", icon: "add", onSelect: newGroup },
      { label: "Lignes archivées", icon: "archive", href: "/plan?archived=1" },
    ],
    [
      "Nouvelle ligne",
      "Paiement en plusieurs fois",
      "Provision",
      "Nouveau groupe",
    ],
  );

  if (archivedView) {
    return (
      <ArchivedLines
        groups={allGroups}
        lines={props.archivedLines}
        onUnarchive={async (line) => {
          const group = allGroups.find((g) => g.id === line.groupId);
          try {
            if (group?.archivedAt) {
              await api.groupsUnarchive({ params: { id: group.id } });
            }
            await api.linesUnarchive({ params: { id: line.id } });
            refresh();
          } catch (error) {
            fail(error);
          }
        }}
      />
    );
  }

  const renderRow = (row: PlanRow, group: Group, oneLine: boolean) => {
    const id = row.line.id;
    return (
      <LineRow
        key={id}
        as="option"
        id={rowDomId(id)}
        ref={(el) => {
          if (el) rowRefs.current.set(id, el);
          else rowRefs.current.delete(id);
        }}
        row={row}
        group={group}
        month={month}
        current={current}
        instalment={instalments.get(id)}
        oneLineGroup={oneLine}
        selected={id === selectedId}
        marked={id === marked}
        tabIndex={id === activeId ? 0 : -1}
        onClick={() => openRow(id, false)}
        onKeyDown={onRowKeyDown(id)}
        onContextMenu={
          oneLine && !row.line.archivedAt
            ? contextMenuHandler(
                { sections: lineMenu(row.line, null) },
                (event: MouseEvent<HTMLElement>) =>
                  contextMenus.current.get(id)?.openAt(event),
              )
            : undefined
        }
      />
    );
  };

  /** The group's quiet _Ajouter une ligne_ (P6), its icon on the text above. */
  const addButton = (group: Group, hasRows: boolean) =>
    group.archivedAt ? null : (
      <Button
        variant="text"
        tone="muted"
        icon="add"
        writes
        aria-label={`Ajouter une ligne dans ${group.name}`}
        // The icon on the text above: the line names (16 + 32 + 12) or, with
        // no lines, the group name (16 + 24 + 8); the button's 12px padding
        // comes before its icon.
        className={cx("self-start", hasRows ? "ms-12" : "ms-9")}
        onClick={() => navigate(href({ line: "new", group: group.id }))}
      >
        Ajouter une ligne
      </Button>
    );

  /**
   * A group in its container (P6). One row (P4): the row stands for the
   * group, no header, no chevron; right-click opens the editor's menu.
   * Otherwise the header (h3) and its rows, which collapse.
   */
  const renderGroup = ({ group, rows, total }: PlanGroupView) => {
    const headingId = `groupe-${group.id}`;
    const container =
      "flex flex-col rounded-large bg-surface-container-low pb-1";
    const only = rows.length === 1 ? rows[0] : undefined;
    if (only) {
      return (
        <section key={group.id} aria-label={group.name} className={container}>
          <div role="listbox" aria-label={group.name} className="flex flex-col">
            {renderRow(only, group, true)}
          </div>
          {only.line.archivedAt ? null : (
            <Menu
              contextOnly
              label={`Plus d’actions pour ${group.name}`}
              ref={(handle) => {
                if (handle) contextMenus.current.set(only.line.id, handle);
                else contextMenus.current.delete(only.line.id);
              }}
              sections={lineMenu(only.line, null)}
            />
          )}
          {addButton(group, true)}
        </section>
      );
    }
    const expanded = !collapsed.has(group.id);
    return (
      <section key={group.id} aria-labelledby={headingId} className={container}>
        <GroupHeader
          id={headingId}
          group={group}
          lines={rows.length}
          total={total}
          expanded={expanded}
          onToggle={() => toggle(group.id)}
          menu={group.archivedAt ? undefined : groupMenu(group)}
        />
        {/* The rows' height animates (spring.standard.spatial.default);
            collapsed rows leave the focus order. */}
        <div
          className={cx(
            "grid motion-safe:transition-[grid-template-rows] motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default",
            expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
          )}
        >
          <div
            className="min-h-0 overflow-hidden"
            inert={!expanded}
            aria-hidden={!expanded || undefined}
          >
            {rows.length > 0 ? (
              <div
                role="listbox"
                aria-labelledby={headingId}
                className="flex flex-col"
              >
                {rows.map((row) => renderRow(row, group, false))}
              </div>
            ) : (
              // On the group name's edge (16 + 24 + 8).
              <p className="ps-12 pt-1 text-body-medium text-on-surface-variant">
                Aucune ligne dans ce groupe
              </p>
            )}
            {addButton(group, rows.length > 0)}
          </div>
        </div>
      </section>
    );
  };

  const list = (
    <div className="flex flex-col pb-16">
      {empty ? (
        // R7: one action. While setup is unfinished, resuming it is the way
        // to a plan; otherwise a line, which needs a group first.
        <EmptyState
          icon="edit_note"
          title="Ton plan est vide"
          action={
            setupHref ? (
              <Button variant="tonal" href={setupHref}>
                Reprendre les premiers pas
              </Button>
            ) : (
              <Button variant="tonal" icon="add" writes onClick={newGroup}>
                Ajouter une ligne
              </Button>
            )
          }
        />
      ) : (
        <>
          {/* The receipt, sized to its content, its figures on the list's
              amount column (P1). */}
          <PlanSummaryFigures
            summary={view.summary}
            month={month}
            current={current}
            className="ms-auto"
          />
          {/* Banded by kind (P2): each band's subtotal on the same column,
              its groups in containers, `space.6` above a band's name. */}
          {view.bands.map((band) => {
            const bandId = `bande-${band.kind}`;
            return (
              <section
                key={band.kind}
                aria-labelledby={bandId}
                className="mt-6 flex flex-col gap-3"
              >
                <BandHeading id={bandId} band={band} />
                {band.groups.map(renderGroup)}
              </section>
            );
          })}
        </>
      )}
      {view.notStarted && !props.showNotStarted ? (
        <Button variant="text" href={href({ all: "1" })} className="mt-6">
          {notStartedText(
            view.notStarted.count,
            monthWords(view.notStarted.month, current),
          )}
        </Button>
      ) : null}
    </div>
  );

  let detail: React.ReactNode = null;
  const editorCommon = {
    groups,
    accounts: props.accounts,
    pots: props.pots,
    rules: props.rules,
    month,
    current,
    onSaved,
    onDirtyChange,
  };
  if (selection?.kind === "line") {
    const { line, transactionCount } = selection;
    const progress = instalments.get(line.id);
    const lineGroup = groups.find((g) => g.id === line.groupId);
    // plan.md § Set-aside: a non-monthly bill not yet paid from a pot, with
    // an occurrence left.
    const canSetAside = online && offersSetAside(line, current);
    // P10: the row it was opened from, so the sentence names its amount.
    const shownRow = view.groups
      .flatMap((g) => g.rows)
      .find((r) => r.line.id === line.id && r.occurs && !r.notDue);
    detail = (
      <LineEditor
        key={`${line.id}-${line.updatedAt}`}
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
            onClick={() => setSetAside(setAsideFromBill(line, setAsideCtx))}
          >
            Mettre de côté chaque mois
          </Button>
        ) : null}
        <OverridesSection
          line={line}
          overrides={props.overrides}
          month={month}
          current={current}
          closedMonths={props.closedMonths}
          today={props.today}
          rules={props.rules}
        />
      </LineEditor>
    );
  } else if (selection?.kind === "new") {
    const group = groups.find((g) => g.id === selection.groupId) ?? groups[0];
    if (group) {
      detail = (
        <LineEditor
          key={`new-${group.id}`}
          {...editorCommon}
          initial={emptyLineForm({
            groupId: group.id,
            kind: kindForGroup(group),
            startMonth: [month, current].sort()[1] ?? current,
            defaultAccountId: props.defaultAccountId,
          })}
          title="Nouvelle ligne"
          autoFocus
          onClose={() => closeDetail(null)}
        />
      );
    }
  }

  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8 large:max-w-360">
      {hasDetail ? (
        // Below large the editor is the page: its title is an h2 under this one.
        <h1 className="sr-only large:hidden">Plan</h1>
      ) : null}
      {/* `contents`: the header's rows are children of the page's column,
          so the month strip stays stuck the whole way down. */}
      <div className={cx("contents", hasDetail && "max-large:hidden")}>
        <PageMonthHeader
          title="Plan"
          actions={<Menu items={pageMenu} />}
          nav={{
            month,
            current,
            today: props.today,
            rules: props.rules,
            min: props.min,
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

      <div className="mt-4 large:flex large:gap-8">
        <section
          aria-label="Liste"
          className={cx(
            "large:w-120 large:shrink-0",
            hasDetail && "max-large:hidden",
          )}
        >
          {list}
        </section>
        {/* Below large the line editor is the page, a full-screen form: Add
            beside the dock hides over it (ui/bars/dock). */}
        <section
          ref={detailRef}
          aria-label="Détail"
          data-full-screen-form={hasDetail ? "" : undefined}
          className={cx(
            "min-w-0 flex-1 large:min-w-100 large:border-s large:border-divider large:ps-8",
            !hasDetail && "max-large:hidden",
          )}
        >
          {detail ?? (empty ? null : <NoLineSelected onNew={newLine} />)}
        </section>
      </div>

      <InstalmentDialog
        open={instalmentOpen}
        current={current}
        groups={groups}
        accounts={props.accounts}
        defaultAccountId={props.defaultAccountId}
        onClose={() => setInstalmentOpen(false)}
        onSaved={onInstalmentSaved}
      />
      <SetAsideDialog
        initial={setAside}
        ctx={setAsideCtx}
        onClose={() => setSetAside(null)}
        onSaved={onSetAsideSaved}
      />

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
              writes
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
              writes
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
              writes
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
                  <span className="truncate text-body-large text-on-surface-variant">
                    {line.name}
                  </span>
                  <span className="text-body-medium text-on-surface-variant">
                    Archivée
                  </span>
                </span>
                <Button
                  variant="text"
                  writes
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
