"use client";

import {
  type Account,
  type AccountWithBalance,
  type Cents,
  flowStep,
  type Group,
  type Id,
  type IsoDate,
  inputOfMonth,
  type Line,
  type LineOverride,
  type LineType,
  lineIcon,
  type MonthInput,
  type MonthKey,
  type MonthStartRule,
  monthWords,
  type PlanBar,
  type PlanBoard,
  type PlanPocket,
  type PotWithBalance,
  planPocket,
  type SetupStep,
  startingKind,
  type Transaction,
  typeFields,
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
import { flushSync } from "react-dom";
import { useShownMark } from "@/ui/system/use-shown-mark";
import "@/ui/plan/plan.css";
import { accountActivity } from "@/ui/accounts/comptes-links";
import { HomeHeader } from "@/ui/bars/month-header";
import { DiscoveryMouth } from "@/ui/discover/discovery-mouth";
import { visitedPlan } from "@/ui/discover/tried";
import { LIST_DETAIL, MONTH_COLUMN } from "@/ui/objects/page-column";
import { ArchivedLines } from "@/ui/plan/archived-lines";
import { endedLines } from "@/ui/plan/ended-lines";
import { instalmentViews } from "@/ui/plan/instalment-meta";
import { warmDialogs } from "@/ui/plan/late-dialog";
import {
  focusAfterRow,
  neighbourAfterRemoval,
  nextRowId,
} from "@/ui/plan/list-nav";
import { OwnReveal } from "@/ui/plan/own-reveal";
import {
  BudgetBar,
  BudgetSection,
  clusterId,
  plainClick,
} from "@/ui/plan/plan-bars";
import { notStartedText } from "@/ui/plan/plan-copy";
import { type PlanSelection, planDetail } from "@/ui/plan/plan-detail";
import { PlanDialogs } from "@/ui/plan/plan-dialogs";
import { PlanMonths } from "@/ui/plan/plan-months";
import { BudgetPocket } from "@/ui/plan/plan-pocket";
import type { PlanView } from "@/ui/plan/plan-view";
import { RowMoves } from "@/ui/plan/row-moves";
import {
  type AfterDelete,
  isLarge,
  usePlanActions,
} from "@/ui/plan/use-plan-actions";
import { usePlanMotion } from "@/ui/plan/use-plan-motion";
import { addressOf } from "@/ui/pocket/address";
import { ASKS_ITSELF } from "@/ui/pocket/leave-guard-logic";
import { Button } from "@/ui/system/button";
import { LiveAmounts } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import {
  contextMenuHandler,
  Menu,
  type MenuHandle,
  type MenuItem,
  type MenuSection,
} from "@/ui/system/menu";
import { clockValue } from "@/ui/system/motion-clock";
import { cameBack } from "@/ui/system/screen-arrival-logic";
import { sharedAxis } from "@/ui/system/shared-axis";
import { useCompact } from "@/ui/system/use-compact";

export type { PlanSelection } from "@/ui/plan/plan-detail";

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
  newKind?: LineType;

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
  const [, startTransition] = useTransition();
  // The discovery slip waits for the second visit, setup done.
  const visited = setupStep === null;
  useEffect(() => (visited ? visitedPlan() : undefined), [visited]);
  const dirty = useRef(false);
  const rowRefs = useRef(new Map<string, HTMLElement>());
  /**
   * The same actions as the editor, via right-click or the context-menu key:
   * one menu for every row, so it still closes when its row has left.
   */
  const rowMenu = useRef<MenuHandle>(null);
  const [menuOf, setMenuOf] = useState<
    { kind: "line" | "group"; id: Id } | undefined
  >();
  const lastMenu = useRef<{ label: string; sections: MenuSection[] }>({
    label: "",
    sections: [],
  });
  const openRowMenu = (
    of: { kind: "line" | "group"; id: Id },
    event: MouseEvent<HTMLElement>,
  ) => {
    warmDialogs();
    flushSync(() => setMenuOf(of));
    rowMenu.current?.openAt(event);
  };
  /** A deleted row's: where the focus goes once it has left. */
  const afterDelete = useRef<AfterDelete | null>(null);
  const detailRef = useRef<HTMLElement>(null);
  /** What waits for the open draft to be given up. */
  const [pending, setPending] = useState<(() => void) | null>(null);
  /** Counts the drafts given up in place: the editor starts again. */
  const [dropped, setDropped] = useState(0);
  const [marked, setMarked] = useState<Id | null>(null);
  const [active, setActive] = useState<Id | null>(null);
  const [focusDetail, setFocusDetail] = useState<Id | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  /** The open draft's figures, and the month they are of. */
  const [draft, setDraft] = useState<{
    month: MonthKey;
    pocket: PlanPocket;
  } | null>(null);
  const onPreview = useCallback(
    (pocket: PlanPocket | null) => setDraft(pocket && { month, pocket }),
    [month],
  );
  // Left (hidden, `cacheComponents`), no draft is open here any more: an
  // _Annuler_ pressed on the next page doesn't ask about it. Shown again, the
  // editor says whether it still has one.
  useEffect(
    () => () => {
      dirty.current = false;
    },
    [],
  );
  const [saved, setSaved] = useState<Id | null>(null);
  const listRef = useRef<HTMLElement>(null);
  const archivesRef = useRef<HTMLDivElement>(null);
  const scroll = useRef(0);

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
      const params = {
        month: month === current ? undefined : month,
        all: props.showNotStarted ? "1" : undefined,
        ...extra,
      };
      return addressOf("/plan", Object.entries(params));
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
      setPending(() => () => router.push(to, { scroll: false }));
      return false;
    }
    if (opts.replace) router.replace(to, { scroll: false });
    else router.push(to, { scroll: false });
    return true;
  };

  /** The same question for an action that stays on the page. */
  const leaving = (work: () => void) => {
    if (!dirty.current) return work();
    setPending(() => () => {
      setDropped((n) => n + 1);
      work();
    });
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

  /**
   * What _Voir_ opens: the first spending line whose amount can differ for
   * one month, where its editor asks (_[Mois] seulement_).
   */
  const changeable = board.sections
    .filter((section) => section.kind === "spending")
    .flatMap((section) => section.clusters.flatMap((c) => c.rows))
    .map((row) => row.line)
    .find((l) => l.frequency === "monthly" || l.frequency === "weekly");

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
          source: props.source,
        }),
      ) &&
      focusEditor
    )
      setFocusDetail(id);
  };

  /** The row that takes a deleted one's place in the list. */
  const focusNear = (line: Line) => {
    const next = neighbourAfterRemoval(rowIds, line.id);
    return () => {
      if (!next) return;
      setActive(next as Id);
      rowRefs.current.get(next)?.focus();
    };
  };

  // R32: the list is a listbox with roving focus; ↑/↓ preview from large.
  const onRowKeyDown = (line: Line) => (event: KeyboardEvent<HTMLElement>) => {
    const { id } = line;
    if (event.key === "Delete" && !line.archivedAt) {
      event.preventDefault();
      void actions.askDelete(line, null, focusNear(line));
      return;
    }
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

  // ---- groups and lines: their writes and menus ----

  const actions = usePlanActions({
    view,
    board,
    input: props.input,
    month,
    current,
    today: props.today,
    accounts: props.accounts,
    pots: props.pots,
    selected: selection?.kind === "line" ? selection.line : null,
    leaving,
    groups,
    archivedGroups: props.archivedGroups,
    lines,
    archivedLines: props.archivedLines,
    overrides: props.overrides,
    countOperations: props.countOperations,
    rowIds,
    href,
    navigate,
    go,
    dirty,
    afterDelete,
    focusNear,
  });
  const { allGroups, newGroup, lineMenu, groupMenu } = actions;

  const { archivedLines } = props;
  useEffect(() => {
    const removed = afterDelete.current;
    if (
      !removed ||
      [...lines, ...archivedLines].some((l) => l.id === removed.gone)
    )
      return;
    afterDelete.current = null;
    removed.focus();
  }, [lines, archivedLines]);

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
        : props.source === "subscriptions"
          ? "/subscriptions"
          : href(),
    );
  };

  const onDirtyChange = useCallback((value: boolean) => {
    dirty.current = value;
    // Saved, started again or gone: its question has nothing left to ask.
    if (!value) setPending(null);
  }, []);

  const closeDetail = (id: Id | null) => {
    dirty.current = false;
    setMarked(id);
    if (id) setActive(id);
    router.push(props.source === "subscriptions" ? "/subscriptions" : href(), {
      scroll: false,
    });
  };

  const empty = lines.length === 0;
  const setupHref = setupStep ? `/setup/${flowStep(setupStep)}` : null;
  const hasDetail =
    selection !== null ||
    panel === "split" ||
    panel === "provision" ||
    panel === "groups";
  const mark = useShownMark(detailRef, "data-plan-detail", Boolean(hasDetail));
  useEffect(() => {
    if (hasDetail) warmDialogs();
  }, [hasDetail]);
  const detailKey = [
    month,
    panel,
    selectedId,
    selection?.kind,
    props.newKind,
    selection?.kind === "new" ? selection.groupId : "",
    selection?.kind === "new" ? selection.savings?.potId : "",
    selection?.kind === "new" ? selection.from?.id : "",
  ].join("-");
  const previous = useRef({
    key: detailKey,
    month,
    hasDetail,
    selectedId,
    archivedView,
  });
  /** Shown again (`cacheComponents`), the screen moves as any arrives. */
  const arriving = useRef(true);
  const stops = useRef<(() => void)[]>([]);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = {
      key: detailKey,
      month,
      hasDetail,
      selectedId,
      archivedView,
    };
    const arrived = arriving.current;
    arriving.current = false;
    if (before.key === detailKey && before.archivedView === archivedView)
      return;
    const wide = isLarge(),
      switched = before.month !== month;
    if (switched) {
      scroll.current = 0;
      window.scrollTo(0, 0);
    }
    if (!wide) {
      window.scrollTo(0, hasDetail || archivedView ? 0 : scroll.current);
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
    // The archives take the list's place at every width.
    else if (before.archivedView !== archivedView && !cameBack())
      window.scrollTo(0, 0);
    if (detailRef.current) detailRef.current.scrollTop = 0;
    if (arrived) return;
    // How deep each one lies: the list, the archives, a line's detail.
    const depth = (at: { archivedView: boolean; hasDetail: boolean }) =>
      at.archivedView ? 1 : at.hasDetail ? 2 : 0;
    const deeper = Math.sign(
      depth({ archivedView, hasDetail }) - depth(before),
    ) as 1 | -1 | 0;
    const later = !switched ? 0 : before.month < month ? 1 : -1;
    const play = (el: HTMLElement | null, from: 1 | -1 | 0) => {
      if (el) stops.current.push(sharedAxis(el, from));
    };
    for (const stop of stops.current.splice(0)) stop();
    if (archivedView) play(archivesRef.current, wide ? 0 : deeper);
    else if (wide) {
      // Two panes: the list goes by month, the other one changes in place.
      if (switched || before.archivedView) play(listRef.current, later);
      play(detailRef.current, 0);
    } else
      play(
        hasDetail ? detailRef.current : listRef.current,
        deeper || later || 1,
      );
  }, [
    detailKey,
    archivedView,
    hasDetail,
    month,
    marked,
    selectedId,
    selection?.kind,
    focusDetail,
  ]);
  // Left, nothing here goes on, and nothing plays again when it shows.
  useLayoutEffect(
    () => () => {
      for (const stop of stops.current.splice(0)) stop();
      arriving.current = true;
      setSaved(null);
    },
    [],
  );

  useEffect(() => {
    if (hasDetail || isLarge()) return;
    const keep = () => {
      scroll.current = window.scrollY;
    };
    window.addEventListener("scroll", keep, { passive: true });
    return () => window.removeEventListener("scroll", keep);
  }, [hasDetail]);

  const newLine = (kind: LineType) => {
    const stored = typeFields(kind).kind;
    const group =
      groups.find((g) => startingKind(g).kind === stored) ?? groups[0];
    if (group) navigate(href({ line: "new", kind, group: group.id }));
    // No group at all: made first, then the line goes in it.
    else newGroup((id) => go(href({ line: "new", kind, group: id })));
  };
  const adds: MenuItem[] = [
    { label: "Revenu", icon: "payments", onSelect: () => newLine("income") },
    {
      label: "Dépense à date fixe",
      icon: "event_repeat",
      onSelect: () => newLine("bill"),
    },
    {
      label: "Dépense sans date fixe",
      icon: "shopping_bag",
      onSelect: () => newLine("undated"),
    },
    {
      label: "Dépense au fil du mois",
      icon: "shopping_cart",
      onSelect: () => newLine("spending"),
    },
    { label: "Épargne", icon: "savings", onSelect: () => newLine("savings") },
    {
      label: "Achat en plusieurs fois",
      icon: "call_split",
      onSelect: () => navigate(href({ panel: "split" })),
    },
    {
      label: "Provision pour une facture",
      icon: "umbrella",
      onSelect: () => navigate(href({ panel: "provision" })),
    },
  ];
  const places: MenuItem[] = [
    {
      label: "Groupes",
      icon: "category",
      onSelect: () => navigate(href({ panel: "groups" })),
    },
  ];
  const onMonth = (m: MonthKey) => {
    if (navigate(href({ month: m === current ? undefined : m })))
      window.scrollTo(0, 0);
  };
  const onCover = (row: PlanBar) =>
    navigate(href({ line: row.line.id, panel: "cover" }));

  const dialogs = (
    <PlanDialogs
      actions={actions}
      input={props.input}
      current={current}
      today={props.today}
      places={{
        accounts: props.accounts,
        defaultAccountId: props.defaultAccountId,
        current,
        groups,
        today: props.today,
        rules: props.rules,
      }}
      where={[detailKey, archivedView].join()}
      leaving={pending !== null}
      onStay={() => setPending(null)}
      onLeave={() => {
        setPending(null);
        dirty.current = false;
        pending?.();
      }}
    />
  );

  const preview =
    draft?.month === month && hasDetail && !board.closed && isLarge()
      ? draft.pocket
      : null;
  const animate = usePlanMotion({
    scope: month,
    figures: JSON.stringify([board.pocket, board.closed]),
    draft: preview && JSON.stringify(preview),
  });

  /** _N lignes commencent en …_ pressed: it leaves, so the focus goes to the first. */
  const notStartedRef = useRef<HTMLDivElement>(null);
  const listed = useRef(props.showNotStarted);
  useEffect(() => {
    const opened = props.showNotStarted && !listed.current;
    listed.current = props.showNotStarted;
    if (opened && !cameBack())
      notStartedRef.current?.querySelector("a")?.focus({ preventScroll: true });
  }, [props.showNotStarted]);

  if (archivedView) {
    return (
      <>
        <ArchivedLines
          ref={archivesRef}
          groups={allGroups}
          archivedGroups={props.archivedGroups}
          lines={props.archivedLines}
          ended={endedLines(lines, current, props.today, {
            rules: props.rules,
            accounts: props.calendarAccounts,
          })}
          current={current}
          hrefFor={(line) => `/plan#line=${line.id}`}
          onUnarchive={actions.unarchiveLine}
          onUnarchiveGroup={actions.unarchiveGroup}
          menuFor={(line, row) => [
            {
              label: "Voir les opérations",
              icon: "receipt_long",
              // No month shows an archived line: all of them.
              href: accountActivity({ kind: "line", id: line.id }),
            },
            {
              label: "Supprimer",
              icon: "delete",
              destructive: true,
              onSelect: () =>
                void actions.askDelete(
                  line,
                  null,
                  focusAfterRow(row()?.querySelector("[aria-haspopup=menu]")),
                ),
            },
          ]}
        />
        {dialogs}
      </>
    );
  }

  /** Folded groups, whose own row stands for theirs: their menu opens there. */
  const foldable = new Map(
    board.sections.flatMap((section) =>
      section.clusters.flatMap((cluster) =>
        cluster.foldable ? [[cluster.group.id, cluster.group] as const] : [],
      ),
    ),
  );
  const rowHref = (id: Id) => href({ line: id, source: props.source });

  const renderRow = (row: PlanBar, group: Group) => {
    const { line } = row,
      id = line.id;
    const sections = lineMenu(line, null);
    return (
      <BudgetBar
        key={id}
        group={group}
        icon={lineIcon(line, group, props.pots)}
        name={line.name}
        hint={row.hint}
        amount={row.amount}
        ratio={row.ratio}
        outline={row.outline}
        scope={month}
        href={rowHref(id)}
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
        aria-keyshortcuts={line.archivedAt ? undefined : "Delete"}
        onKeyDown={onRowKeyDown(line)}
        onContextMenu={
          line.archivedAt
            ? undefined
            : contextMenuHandler(
                { sections },
                (event: MouseEvent<HTMLElement>) =>
                  openRowMenu({ kind: "line", id }, event),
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
      onOpen={(id, when) =>
        navigate(href({ line: id, month: when === current ? undefined : when }))
      }
      archivesHref={href({ archived: "1" })}
      compact={compact}
    />
  );
  const menuLine =
    menuOf?.kind === "line" ? lines.find((l) => l.id === menuOf.id) : undefined;
  const menuGroup =
    menuOf?.kind === "group" ? foldable.get(menuOf.id) : undefined;
  // Its row gone, the menu closes on what it said.
  if (menuLine)
    lastMenu.current = {
      label: `Plus d’actions pour ${menuLine.name}`,
      sections: lineMenu(menuLine, null),
    };
  else if (menuGroup)
    lastMenu.current = {
      label: `Plus d’actions pour ${menuGroup.name}`,
      sections: groupMenu(menuGroup),
    };
  const list = (
    <div
      data-plan-list=""
      data-future={month > current || undefined}
      data-plan-animate={animate || undefined}
    >
      <BudgetPocket
        opening={view.summary.opening}
        rules={props.rules}
        board={board}
        preview={preview}
        current={current}
        month={month}
        onMonth={onMonth}
        onCover={onCover}
        animate={animate}
        discovery={
          changeable ? (
            <DiscoveryMouth
              screen="plan"
              today={props.today}
              // Open in the pane already: its first field.
              onOpen={() =>
                openRow(changeable.id, changeable.id === selectedId)
              }
            />
          ) : null
        }
      />
      {empty && setupHref ? (
        <Button className="mt-4" variant="tonal" href={setupHref}>
          Reprendre les premiers pas
        </Button>
      ) : null}
      <RowMoves rows='.plan-group, [role="option"]:not([inert] *)'>
        {board.sections.map((section) => (
          <BudgetSection
            key={section.kind}
            section={section}
            scope={month}
            expanded={expanded}
            toggle={toggle}
            renderRow={renderRow}
            onGroupMenu={(group, event) =>
              openRowMenu({ kind: "group", id: group.id }, event)
            }
            onAdd={() => newLine(section.kind)}
          />
        ))}
      </RowMoves>
      {/* Keep popovers outside the listboxes, whose only children are options. */}
      <Menu
        contextOnly
        ref={rowMenu}
        label={lastMenu.current.label}
        sections={lastMenu.current.sections}
      />
      <OwnReveal
        show={Boolean(view.notStarted) && !props.showNotStarted}
        scope={month}
        by={String(props.showNotStarted)}
      >
        {view.notStarted ? (
          <Button variant="text" href={href({ all: "1" })} className="mt-6">
            {notStartedText(
              view.notStarted.count,
              monthWords(view.notStarted.month, current),
            )}
          </Button>
        ) : null}
      </OwnReveal>
      <OwnReveal
        show={props.showNotStarted}
        scope={month}
        by={String(props.showNotStarted)}
      >
        <div ref={notStartedRef}>
          {lines
            .filter((line) => line.startMonth > month)
            .map((line) => (
              <a
                href={href({ line: line.id, source: props.source })}
                {...ASKS_ITSELF}
                className="plan-link"
                key={line.id}
                onClick={(event) => {
                  if (!plainClick(event)) return;
                  event.preventDefault();
                  openRow(line.id, false);
                }}
              >
                {line.name} · {monthWords(line.startMonth, current)}
              </a>
            ))}
        </div>
      </OwnReveal>
      {!empty || props.archivedLines.length ? (
        <div className="large:hidden">{horizon}</div>
      ) : null}
    </div>
  );

  const detail = planDetail({
    month,
    current,
    today: props.today,
    panel,
    newKind: props.newKind,
    selection,
    detailKey,
    dropped,
    leaving,
    onAmount: actions.onAmount,
    ask: (leave) => setPending(() => leave),
    view,
    board,
    input: props.input,
    rules: props.rules,
    closedMonths: props.closedMonths,
    groups,
    accounts: props.accounts,
    pots: props.pots,
    overrides: props.overrides,
    defaultAccountId: props.defaultAccountId,
    instalments,
    setAsideCtx,
    focusDetail,
    onPreview,
    onDirtyChange,
    onSaved,
    closeDetail,
    onEscape: (id) => {
      // The pane is gone with the focus in it: the row takes it back.
      if (isLarge()) focusRow(id);
      closeDetail(id);
    },
    onSetAside: (id) => navigate(href({ panel: "provision", line: id })),
    newGroup,
    editGroup: actions.editGroup,
    creations: actions.creations,
    groupMenu,
    lineMenu,
  });

  return (
    <div className={MONTH_COLUMN}>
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
              // On the column's end (FX-04). WT1: under compact-small the lock's
              // spacing, tightened and 8px past the column, so _Septembre_ and
              // its check stay whole on a 360 phone.
              className="me-1 gap-0.5! ps-1.5! pe-1.5! compact-small:me-3 compact-small:gap-1! compact-small:ps-2! compact-small:pe-3! medium:me-0"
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
            hrefFor: (m) => (m === current ? "/plan" : `/plan?month=${m}`),
          }}
        />
      </div>

      <div className={LIST_DETAIL}>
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
          {...mark}
          data-full-screen-form={hasDetail ? "" : undefined}
          className={cx(
            "min-w-0 large:sticky large:top-6 large:-mx-2 large:max-h-[max(12rem,100dvh-9rem)] large:overflow-y-auto large:px-2 large:pb-6 large:[scrollbar-width:none]",
            !hasDetail && "max-large:hidden",
          )}
        >
          {detail ? <LiveAmounts>{detail}</LiveAmounts> : horizon}
        </section>
      </div>
      {dialogs}
    </div>
  );
}
