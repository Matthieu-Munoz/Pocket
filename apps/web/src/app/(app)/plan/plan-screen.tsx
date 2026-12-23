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
import "@/ui/plan/plan.css";
import { accountActivity } from "@/ui/accounts/comptes-links";
import { HomeHeader } from "@/ui/bars/month-header";
import { LIST_DETAIL, MONTH_COLUMN } from "@/ui/objects/page-column";
import { ArchivedLines } from "@/ui/plan/archived-lines";
import { endedLines } from "@/ui/plan/ended-lines";
import { instalmentViews } from "@/ui/plan/instalment-meta";
import { neighbourAfterRemoval, nextRowId } from "@/ui/plan/list-nav";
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
import { isLarge, usePlanActions } from "@/ui/plan/use-plan-actions";
import { ASKS_ITSELF } from "@/ui/pocket/leave-guard-logic";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { Button } from "@/ui/system/button";
import { LiveAmounts } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import {
  contextMenuHandler,
  Menu,
  type MenuHandle,
  type MenuItem,
} from "@/ui/system/menu";
import { clockValue } from "@/ui/system/motion-clock";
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
  newKind?: LineKind;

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
  const dirty = useRef(false);
  const rowRefs = useRef(new Map<string, HTMLElement>());
  /** The same actions as the editor, via right-click or the context-menu key. */
  const contextMenus = useRef(new Map<string, MenuHandle>());
  /** _Suppr_ on a row: where the focus goes once the row has left. */
  const afterDelete = useRef<{ gone: Id; next: string | null } | null>(null);
  const detailRef = useRef<HTMLElement>(null);
  /** What waits for the open draft to be given up. */
  const [pending, setPending] = useState<(() => void) | null>(null);
  /** Counts the drafts given up in place: the editor starts again. */
  const [dropped, setDropped] = useState(0);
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

  // R32: the list is a listbox with roving focus; ↑/↓ preview from large.
  const onRowKeyDown = (line: Line) => (event: KeyboardEvent<HTMLElement>) => {
    const { id } = line;
    if (event.key === "Delete" && !line.archivedAt) {
      event.preventDefault();
      afterDelete.current = {
        gone: id,
        next: neighbourAfterRemoval(rowIds, id),
      };
      void actions.askDelete(line, null);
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
  });
  const { allGroups, newGroup, lineMenu, groupMenu } = actions;

  const drawnRows = rowIds.join();
  useEffect(() => {
    const removed = afterDelete.current;
    if (!removed || drawnRows.split(",").includes(removed.gone)) return;
    afterDelete.current = null;
    // Kept after all, its row left for another reason (another month).
    if (lines.some((l) => l.id === removed.gone)) return;
    if (!removed.next) return;
    setActive(removed.next as Id);
    rowRefs.current.get(removed.next)?.focus();
  }, [drawnRows, lines]);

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
  const setupHref = setupStep ? `/setup/${setupStep}` : null;
  const hasDetail =
    selection !== null ||
    panel === "split" ||
    panel === "provision" ||
    panel === "groups";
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
      leaving={pending !== null}
      onStay={() => setPending(null)}
      onLeave={() => {
        setPending(null);
        dirty.current = false;
        pending?.();
      }}
    />
  );

  if (archivedView) {
    return (
      <>
        <ArchivedLines
          groups={allGroups}
          archivedGroups={props.archivedGroups}
          lines={props.archivedLines}
          ended={endedLines(lines, current, props.today, {
            rules: props.rules,
            accounts: props.calendarAccounts,
          })}
          current={current}
          hrefFor={(line) => `/plan?line=${line.id}`}
          onUnarchive={actions.unarchiveLine}
          onUnarchiveGroup={actions.unarchiveGroup}
          menuFor={(line) => [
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
              onSelect: () => void actions.askDelete(line, null),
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
      onOpen={(id, when) =>
        navigate(href({ line: id, month: when === current ? undefined : when }))
      }
      archivesHref={href({ archived: "1" })}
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
          onGroupMenu={(group, event) =>
            contextMenus.current.get(group.id)?.openAt(event)
          }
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
      {[...foldable.values()].map((group) => (
        <Menu
          key={group.id}
          contextOnly
          label={`Plus d’actions pour ${group.name}`}
          ref={(handle) => {
            if (handle) contextMenus.current.set(group.id, handle);
            else contextMenus.current.delete(group.id);
          }}
          items={groupMenu(group)}
        />
      ))}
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
            ))
        : null}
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
    detailKey: `${detailKey}-${dropped}`,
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
      if (isLarge()) focusRow(id);
      else closeDetail(id);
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
            hrefFor: (m) => {
              const query = new URLSearchParams();
              if (m !== current) query.set("month", m);
              const search = query.toString();
              return search ? `/plan?${search}` : "/plan";
            },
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
      {dialogs}
    </div>
  );
}
