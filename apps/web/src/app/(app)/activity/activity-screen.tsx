"use client";

import {
  CHECKIN_COPY,
  type Id,
  monthName,
  ownMonthAccounts,
  parseMonthKey,
  type Transaction,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { apiErrorMessage } from "@/lib/api";
import { useStoreSelect } from "@/local/react";
import { type ActivityData, listPage } from "@/ui/activity/activity-local";
import { DayHeader, MonthHeader } from "@/ui/activity/day-header";
import { type DayGroup, groupDays, groupMonths } from "@/ui/activity/days";
import { FilterBar } from "@/ui/activity/filter-bar";
import { LineHeader, type LineHeaderData } from "@/ui/activity/line-header";
import {
  type ActivityQuery,
  activityHref,
  EMPTY_QUERY,
  noResults,
  summaryText,
  withoutFilters,
} from "@/ui/activity/query";
import { RowAvatarView } from "@/ui/activity/row-avatar";
import { type ActivityWorld, rowView } from "@/ui/activity/rows";
import { countedRows, spentByGroup } from "@/ui/activity/spent";
import { TransactionDetail } from "@/ui/activity/transaction-detail";
import { TransactionRow } from "@/ui/activity/transaction-row";
import { PageMonthHeader } from "@/ui/bars/month-header";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { neighbourAfterRemoval, nextRowId } from "@/ui/plan/list-nav";
import { EmptyState } from "@/ui/pocket/empty-state";
import { MoneyText } from "@/ui/pocket/money-text";
import { useOwnApi } from "@/ui/pocket/own-change";
import { useOnline } from "@/ui/pocket/use-online";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { IconButton } from "@/ui/system/icon-button";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { SearchField } from "@/ui/system/search-field";
import { useSnackbar } from "@/ui/system/snackbar";
import { TOOLTIPS_END } from "@/ui/system/tooltip";

export type ActivityScreenProps = {
  query: ActivityQuery;
  data: ActivityData;
  /** Filtered by one spending line: its progress header (activity.md § Filtered by a line). */
  lineHeader?: LineHeaderData | null;
};

/** List-detail from large (R9). */
const LARGE = "(min-width: 75rem)";
const isLarge = () =>
  typeof window !== "undefined" && window.matchMedia(LARGE).matches;
/** Results update 250 ms after the last keystroke (patterns § What a query matches). */
const SEARCH_DELAY = 250;
/** Automatic entries already seen on this device (pocket-components § Transaction row, States). */
const SEEN_KEY = "pocket.activity.seen";
const rowDomId = (id: string) => `operation-${id}`;
/** `refocus` when the list is left empty: the search field takes the focus. */
const SEARCH_FOCUS = "search";
/** The CSS anchor a row's `more_vert` is placed against. */
const rowAnchor = (id: string) => `--operation-${id}`;

/**
 * What the pages after the first continue: the request, the first page
 * (ids and versions), where it ends and the summary over every result. An
 * add, an edit or a delete changes it; selecting a row doesn't.
 */
function pagesSignature(data: ActivityData): string {
  return JSON.stringify([
    data.request,
    data.counted,
    data.nextCursor,
    data.transactions.map((tx) => [tx.id, tx.updatedAt]),
    data.summary,
  ]);
}

/** Whether the live URL is `href` (Activity's list), whichever row it selects. */
function showsList(href: string): boolean {
  const key = (url: URL) => {
    url.searchParams.delete("tx");
    url.searchParams.sort();
    return `${url.pathname}?${url.searchParams}`;
  };
  const origin = window.location.origin;
  return key(new URL(window.location.href)) === key(new URL(href, origin));
}

type Section = { key: string; title: string | null; days: DayGroup[] };
/** No second page loaded: one array, so the memos that read it hold. */
const NO_ROWS: readonly Transaction[] = [];

export function ActivityScreen({
  query,
  data,
  lineHeader,
}: ActivityScreenProps) {
  const router = useRouter();
  // The records only: a sync status change renders nothing again (Y3).
  const storeState = useStoreSelect((s) => s.state);
  const api = useOwnApi();
  const snackbar = useSnackbar();
  const online = useOnline();
  const [, startTransition] = useTransition();
  /**
   * The query as last asked for: the URL's until a navigation lands, so a
   * second filter change (or the search) builds on the first one instead of
   * the stale prop (patterns § Pickers: multi-select applies live on web).
   */
  const [latest, setLatest] = useOptimistic(query);
  const headingId = useId();
  const searching = data.searching;
  const world: ActivityWorld = useMemo(
    () => ({
      today: data.today,
      rules: data.rules,
      lines: data.lines,
      groups: data.groups,
      accounts: data.accounts,
      pots: data.pots,
      defaultAccountId: data.defaultAccountId,
    }),
    [data],
  );
  const pending = data.pendingTransfers;

  // ---- pages after the first (search results, 50 at a time) ----
  const requestKey = JSON.stringify([data.request, data.counted]);
  const [more, setMore] = useState<{
    key: string;
    rows: Transaction[];
    cursor: string | null;
    /** `pagesSignature` of the server data these pages continue. */
    after: string;
  } | null>(null);
  const signature = pagesSignature(data);
  const [loadingMore, setLoadingMore] = useState(false);
  const extra = more?.key === requestKey ? more.rows : NO_ROWS;
  const cursor = more?.key === requestKey ? more.cursor : data.nextCursor;

  // ---- deletes in flight and undone ----
  /** Deleted here: the row fades and collapses until the list no longer has it. */
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [marked, setMarked] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [focusedRow, setFocusedRow] = useState<string | null>(null);
  /** Enter on a row: focus goes to the detail once it shows that row. */
  const [focusDetail, setFocusDetail] = useState<string | null>(null);
  const [lit, setLit] = useState<ReadonlySet<string>>(new Set());
  /** Lit once on this page: never again, even when storage can't keep it. */
  const litOnce = useRef(new Set<string>());
  /** A row (or the search) to focus once it shows: a deleted row's neighbour. */
  const [refocus, setRefocus] = useState<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLElement>());
  const listRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLElement>(null);

  const rows = useMemo(() => {
    const seen = new Set<string>();
    return [...data.transactions, ...extra].filter((tx) => {
      if (seen.has(tx.id)) return false;
      seen.add(tx.id);
      return true;
    });
  }, [data.transactions, extra]);
  const live = useMemo(
    () => rows.filter((tx) => !removed.has(tx.id)),
    [rows, removed],
  );

  const sections: Section[] = useMemo(
    () =>
      searching
        ? groupMonths(rows, data.today, data, pending).map((m) => ({
            key: m.month,
            title: m.title,
            days: m.days,
          }))
        : [
            {
              key: "month",
              title: null,
              days: groupDays(rows, data.today, pending),
            },
          ],
    [searching, rows, data, pending],
  );
  /** Headers count what is still there. */
  const liveDay = (day: DayGroup): DayGroup =>
    groupDays(
      day.transactions.filter((tx) => !removed.has(tx.id)),
      data.today,
      pending,
    )[0] ?? { ...day, spent: null, income: null, spoken: `${day.label}.` };

  const rowIds = sections.flatMap((s) =>
    s.days.flatMap((d) =>
      d.transactions.filter((tx) => !removed.has(tx.id)).map((tx) => tx.id),
    ),
  );
  const selectedId = data.selected?.id ?? null;
  const activeId =
    (active && rowIds.includes(active as Id) ? (active as Id) : null) ??
    (selectedId && rowIds.includes(selectedId) ? selectedId : null) ??
    rowIds[0] ??
    null;

  // The highlighter on automatic entries the first time they're seen here:
  // held 2 s, then fades (pocket-components § Transaction row, States).
  const automaticIds = rows
    .filter((tx) => tx.source === "automatic")
    .map((tx) => tx.id)
    .join(" ");
  useEffect(() => {
    if (automaticIds === "") return;
    let seen: string[] = [];
    try {
      const stored = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
      if (Array.isArray(stored)) seen = stored.map(String);
    } catch {}
    const fresh = automaticIds
      .split(" ")
      .filter((id) => !seen.includes(id) && !litOnce.current.has(id));
    if (fresh.length === 0) return;
    for (const id of fresh) litOnce.current.add(id);
    try {
      localStorage.setItem(
        SEEN_KEY,
        JSON.stringify([...seen, ...fresh].slice(-500)),
      );
    } catch {}
    setLit((prev) => new Set([...prev, ...fresh]));
  }, [automaticIds]);
  // The fade has its own effect, so nothing that re-renders the list drops it.
  useEffect(() => {
    if (lit.size === 0) return;
    const timer = setTimeout(() => setLit(new Set()), 2000);
    return () => clearTimeout(timer);
  }, [lit]);

  useEffect(() => {
    if (!marked) return;
    const timer = setTimeout(() => setMarked(null), 1200);
    return () => clearTimeout(timer);
  }, [marked]);

  // ---- navigation ----
  const go = useCallback(
    (next: ActivityQuery, opts: { replace?: boolean } = {}) => {
      const href = activityHref(next);
      startTransition(() => {
        setLatest(next);
        if (opts.replace) router.replace(href, { scroll: false });
        else router.push(href, { scroll: false });
      });
    },
    [router, setLatest],
  );

  // The search field: typed now, applied 250 ms after the last keystroke.
  const [typed, setTyped] = useState(query.q);
  const applied = useRef(query.q);
  useEffect(() => {
    // The URL changed elsewhere (Back, a chip, _Effacer_): follow it.
    if (latest.q !== applied.current) {
      applied.current = latest.q;
      setTyped(latest.q);
    }
  }, [latest.q]);
  useEffect(() => {
    const next = typed.trim();
    if (next === applied.current) return;
    const timer = setTimeout(() => {
      applied.current = next;
      go({ ...latest, q: next, tx: null }, { replace: true });
    }, SEARCH_DELAY);
    return () => clearTimeout(timer);
  }, [typed, latest, go]);

  const focusRow = (id: string | null) => {
    if (id) rowRefs.current.get(id)?.focus();
  };

  /** Click or Enter: the detail (the right pane from large, a page below). */
  const openRow = (id: string, focusDetail: boolean) => {
    setActive(id);
    if (focusDetail) setFocusDetail(id);
    if (id !== selectedId) go({ ...latest, tx: id as Id });
  };
  useEffect(() => {
    if (focusDetail === null || focusDetail !== selectedId) return;
    setFocusDetail(null);
    document.getElementById(headingId)?.closest("article")?.focus();
  }, [focusDetail, selectedId, headingId]);

  // ---- delete and undo (patterns § Deleting, § Undo) ----
  /** `asked`: the query when the row was deleted. */
  const restore = async (tx: Transaction, asked: ActivityQuery) => {
    try {
      await api.transactionsRestore({ params: { id: tx.id } });
      setRemoved((prev) => {
        const next = new Set(prev);
        next.delete(tx.id);
        return next;
      });
      setMarked(tx.id);
      // From large the restored operation is selected again, but only while
      // the live URL still shows the list it was deleted from: after a
      // filter change, or once on another screen, the URL stays as it is.
      if (isLarge() && showsList(activityHref({ ...asked, tx: null }))) {
        go({ ...asked, tx: tx.id as Id });
      }
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    }
  };

  const remove = async (tx: Transaction) => {
    const next = neighbourAfterRemoval(rowIds, tx.id);
    // The deleted row goes inert and its `more_vert` away: focus held by
    // either (or by its detail) moves to the next row, so the list keeps it
    // (R32; patterns § List-detail).
    const focused = document.activeElement;
    const keepFocus =
      !focused ||
      focused === document.body ||
      Boolean(listRef.current?.contains(focused)) ||
      (selectedId === tx.id && Boolean(detailRef.current?.contains(focused)));
    if (next && (keepFocus || activeId === tx.id)) setActive(next);
    if (keepFocus) setRefocus(next ?? SEARCH_FOCUS);
    setRemoved((prev) => new Set(prev).add(tx.id));
    try {
      await api.transactionsDelete({ params: { id: tx.id } });
    } catch (error) {
      setRemoved((prev) => {
        const back = new Set(prev);
        back.delete(tx.id);
        return back;
      });
      snackbar.show(apiErrorMessage(error));
      return;
    }
    // Deleting the selected one selects the next row from large, the list below.
    if (selectedId === tx.id) {
      go({ ...latest, tx: isLarge() ? ((next as Id | null) ?? null) : null });
    }
    snackbar.show(
      tx.type === "expense" ? "Dépense supprimée" : "Opération supprimée",
      { label: "Annuler", onAction: () => void restore(tx, latest) },
    );
  };

  const rowMenu = (tx: Transaction): MenuItem[] => [
    {
      label: "Supprimer",
      icon: "delete",
      destructive: true,
      onSelect: () => void remove(tx),
    },
  ];

  // Focus waits for its row to show (below large, the list comes back first).
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-checked as the list and the selection change
  useEffect(() => {
    if (refocus === null) return;
    const target =
      refocus === SEARCH_FOCUS
        ? // The searchbox role is implicit, and selectors don't see implicit roles.
          listRef.current?.querySelector<HTMLElement>('input[type="search"]')
        : rowRefs.current.get(refocus);
    if (!target?.checkVisibility()) return;
    setRefocus(null);
    target.focus();
  }, [refocus, removed, selectedId]);

  // R32: a listbox with roving focus; ↑/↓ preview from large; Delete deletes.
  const onRowKeyDown =
    (tx: Transaction) => (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openRow(tx.id, true);
        return;
      }
      if (event.key === "Delete") {
        event.preventDefault();
        void remove(tx);
        return;
      }
      const next = nextRowId(rowIds, tx.id, event.key);
      if (next === null) return;
      event.preventDefault();
      setActive(next);
      focusRow(next);
      if (isLarge() && next !== selectedId) {
        go({ ...latest, tx: next as Id }, { replace: true });
      }
    };

  // ---- more results as the list scrolls ----
  const sentinel = useRef<HTMLDivElement>(null);
  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const state = storeState;
      if (!state) return;
      const page = listPage(state, { ...data.request, cursor }, data.counted);
      setMore((prev) =>
        // A refresh landed meanwhile: its own reload replaces these pages.
        prev && prev.key === requestKey && prev.after !== signature
          ? prev
          : {
              key: requestKey,
              rows: [
                ...(prev?.key === requestKey ? prev.rows : []),
                ...page.transactions,
              ],
              cursor: page.nextCursor,
              after: signature,
            },
      );
    } catch (error) {
      snackbar.show(apiErrorMessage(error));
    } finally {
      setLoadingMore(false);
    }
  }, [
    cursor,
    loadingMore,
    data.request,
    data.counted,
    signature,
    requestKey,
    snackbar,
    storeState,
  ]);
  // The store changed under the loaded pages (an add, an edit, a
  // delete): load as many rows again after the new first page, so the list
  // and the summary count the same rows. The old pages stay shown until
  // then. Selecting a row (`?tx=`) changes none of it: no reload.
  const selectedStale =
    data.selected !== null &&
    (more?.rows.some(
      (tx) =>
        tx.id === data.selected?.id && tx.updatedAt !== data.selected.updatedAt,
    ) ??
      false);
  useEffect(() => {
    if (!more || more.key !== requestKey) return;
    if (more.after === signature && !selectedStale) return;
    const wanted = more.rows.length;
    let cancelled = false;
    void (async () => {
      const rows: Transaction[] = [];
      let next = data.nextCursor;
      while (next && rows.length < wanted) {
        const state = storeState;
        if (!state) return;
        const page = listPage(
          state,
          { ...data.request, cursor: next },
          data.counted,
        );
        if (cancelled) return;
        rows.push(...page.transactions);
        next = page.nextCursor;
      }
      if (!cancelled) {
        setMore({ key: requestKey, rows, cursor: next, after: signature });
      }
    })().catch(() => {
      // The next page loads again as the list scrolls.
      if (!cancelled) setMore(null);
    });
    return () => {
      cancelled = true;
    };
  }, [more, data, signature, selectedStale, requestKey, storeState]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !cursor) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) void loadMore();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [cursor, loadMore]);

  // ---- the list ----
  const selected = data.selected;
  const hasDetail = selected !== null;
  const empty = live.length === 0;
  const future = data.month > data.current;

  const renderDay = (day: DayGroup, sectionKey: string) => {
    const dayId = `jour-${sectionKey}-${day.key}`;
    return (
      <section key={day.key} aria-labelledby={dayId}>
        <DayHeader day={liveDay(day)} id={dayId} />
        {/* A listbox owns only options, and an option holds no control: each
            row's `more_vert` sits beside the listbox, anchored to its row.
            Hover is read from either, so the pointer can move onto it. */}
        <div
          className="relative"
          onPointerOver={(event) =>
            setHovered(
              (event.target as HTMLElement).closest<HTMLElement>("[data-row]")
                ?.dataset.row ?? null,
            )
          }
          onPointerLeave={() => setHovered(null)}
        >
          <div role="listbox" aria-labelledby={dayId} className="flex flex-col">
            {day.transactions.map((tx) => {
              const gone = removed.has(tx.id);
              return (
                <div
                  key={tx.id}
                  role="none"
                  data-row={tx.id}
                  inert={gone}
                  className={cx(
                    "grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-(--duration-exit) motion-safe:ease-exit",
                    gone ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
                    // Undo: the row expands back in place.
                    !gone &&
                      tx.id === marked &&
                      "starting:grid-rows-[0fr] starting:opacity-0",
                  )}
                >
                  <div className="min-h-0 overflow-hidden">
                    <TransactionRow
                      id={rowDomId(tx.id)}
                      ref={(el) => {
                        if (el) rowRefs.current.set(tx.id, el);
                        else rowRefs.current.delete(tx.id);
                      }}
                      view={rowView(tx, world)}
                      query={query.q}
                      selected={tx.id === selectedId}
                      marked={tx.id === marked}
                      highlighted={lit.has(tx.id)}
                      tabIndex={tx.id === activeId ? 0 : -1}
                      style={{ anchorName: rowAnchor(tx.id) } as CSSProperties}
                      onClick={() => openRow(tx.id, false)}
                      onKeyDown={onRowKeyDown(tx)}
                      onFocus={() => {
                        setActive(tx.id);
                        setFocusedRow(tx.id);
                      }}
                      onBlur={() =>
                        setFocusedRow((f) => (f === tx.id ? null : f))
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>
          {/* `more_vert` on hover and focus (patterns § Deleting): only the
              active row's (and the hovered one's) is rendered, so the list
              adds one tab stop, right after the active row. */}
          {day.transactions.map((tx) =>
            removed.has(tx.id) ||
            (tx.id !== activeId && tx.id !== hovered) ? null : (
              <div
                key={tx.id}
                data-row={tx.id}
                className={cx(
                  "absolute me-1 mt-1 pointer-coarse:opacity-100",
                  // At the row's end: the tooltip opens end-aligned.
                  TOOLTIPS_END,
                  tx.id === hovered || tx.id === focusedRow
                    ? "opacity-100"
                    : "opacity-0 focus-within:opacity-100",
                )}
                style={
                  {
                    positionAnchor: rowAnchor(tx.id),
                    top: "anchor(top)",
                    right: "anchor(right)",
                  } as CSSProperties
                }
              >
                <Menu
                  items={rowMenu(tx)}
                  label={`Plus d’actions pour ${rowView(tx, world).primary}`}
                />
              </div>
            ),
          )}
        </div>
      </section>
    );
  };

  let listBody: ReactNode;
  if (empty && !searching) {
    listBody = future ? (
      <EmptyState
        icon="receipt_long"
        title="Rien ce mois-ci pour l’instant"
        action={
          <Button variant="text" href={`/plan?month=${data.month}`}>
            {`Voir le plan de ${monthName(parseMonthKey(data.month)[1], "long")}`}
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon="receipt_long"
        title="Rien ce mois-ci pour l’instant"
        action={
          // Only in the current month (patterns § Empty states).
          data.month === data.current ? (
            <Button variant="tonal" icon="add" href="/add" disabled={!online}>
              Ajouter une dépense
            </Button>
          ) : undefined
        }
      />
    );
  } else if (empty && searching) {
    const none = noResults(query);
    listBody = (
      <EmptyState
        icon="search"
        title={none.title}
        action={
          <Button
            variant="text"
            onClick={() =>
              go(
                none.action === "Effacer les filtres"
                  ? withoutFilters(latest)
                  : { ...latest, q: "", tx: null },
              )
            }
          >
            {none.action}
          </Button>
        }
      />
    );
  } else {
    listBody = (
      <>
        {sections.map((section) =>
          section.title ? (
            <section key={section.key} aria-labelledby={`mois-${section.key}`}>
              <MonthHeader title={section.title} id={`mois-${section.key}`} />
              {section.days.map((day) => renderDay(day, section.key))}
            </section>
          ) : (
            section.days.map((day) => renderDay(day, section.key))
          ),
        )}
        {cursor ? (
          <div ref={sentinel} aria-busy={loadingMore || undefined}>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                aria-hidden
                className="flex h-touch-target items-center gap-3 px-4"
              >
                <div className="size-avatar-dense shrink-0 rounded-full bg-surface-container-high" />
                <div className="h-4 w-3/5 rounded-small bg-surface-container-high" />
                <div className="ms-auto h-4 w-16 rounded-small bg-surface-container-high" />
              </div>
            ))}
          </div>
        ) : null}
      </>
    );
  }

  // ---- the detail ----
  const backToList = () => {
    if (selected) {
      setMarked(selected.id);
      setActive(selected.id);
    }
    go({ ...latest, tx: null });
  };
  // Below large the list comes back with the row you left focused.
  useEffect(() => {
    if (selectedId === null && marked && !isLarge()) {
      rowRefs.current.get(marked)?.focus({ preventScroll: true });
    }
  }, [selectedId, marked]);

  const detailBar = selected ? (
    // A phone at 200 % has room for _Modifier_ without its icon.
    <div className="flex items-center gap-1 max-[18.75rem]:-mx-3 max-[18.75rem]:gap-0">
      <span className="large:hidden">
        <IconButton icon="arrow_back" label="Retour" onClick={backToList} />
      </span>
      <span className="flex-1" />
      <Button
        variant="text"
        icon="edit"
        href={`/add?edit=${selected.id}`}
        disabled={!online}
        className="max-[18.75rem]:[&_.icon]:hidden"
      >
        Modifier
      </Button>
      <Menu items={rowMenu(selected)} />
    </div>
  ) : null;

  const spent = spentByGroup(countedRows(live, pending), world);

  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8 large:max-w-360">
      {hasDetail ? (
        // Below large the detail is the page: its title is an h2 under this one.
        <h1 className="sr-only large:hidden">Activité</h1>
      ) : null}
      {/* `contents`: the header's rows are children of the page's column,
          so the month strip stays stuck the whole way down. */}
      <div className={cx("contents", hasDetail && "max-large:hidden")}>
        <PageMonthHeader
          title="Activité"
          // _Faire le point_, any day (weekly-check-in.md § Entry points).
          actions={
            <Button variant="text" href="/check-in">
              {CHECKIN_COPY.open}
            </Button>
          }
          nav={
            searching
              ? undefined
              : {
                  month: data.month,
                  current: data.current,
                  today: data.today,
                  rules: data.rules,
                  min: data.min,
                  max: data.max,
                  closed: data.closedMonths.includes(data.month),
                  closedMonths: data.closedMonths,
                  lateChange: data.lateChange,
                  started:
                    data.transactions.length > 0 &&
                    ownMonthAccounts(data.accounts) !== null,
                  hrefFor: (m) =>
                    activityHref({
                      ...EMPTY_QUERY,
                      month: m === data.current ? null : m,
                    }),
                }
          }
        />
      </div>

      <div className="large:flex large:gap-8">
        <section
          ref={listRef}
          aria-label="Liste"
          className={cx(
            "large:w-120 large:shrink-0",
            hasDetail && "max-large:hidden",
          )}
        >
          <SearchField
            label="Rechercher une opération"
            value={typed}
            onChange={setTyped}
            onClear={() => {
              setTyped("");
              applied.current = "";
              go({ ...latest, q: "", tx: null }, { replace: true });
            }}
          />
          <FilterBar
            query={latest}
            lines={data.lines}
            groups={data.groups}
            accounts={data.accounts}
            pots={data.pots}
            tags={data.tags}
            onChange={(next) => go(next)}
          />
          {lineHeader ? <LineHeader data={lineHeader} /> : null}
          {searching && data.summary ? (
            // Announced as filters change (activity.md § Accessibility).
            <p
              role="status"
              aria-live="polite"
              className="px-4 pt-2 text-body-medium text-on-surface-variant"
            >
              {data.summary.count > 0 ? summaryText(data.summary) : null}
            </p>
          ) : null}
          <div className="pb-16">{listBody}</div>
        </section>

        <section
          ref={detailRef}
          aria-label="Détail"
          className={cx(
            "min-w-0 flex-1 large:min-w-100 large:border-s large:border-divider large:ps-8",
            !hasDetail && "max-large:hidden",
          )}
        >
          {selected ? (
            <TransactionDetail
              key={selected.id}
              tx={selected}
              world={world}
              pending={pending}
              headingId={headingId}
              bar={detailBar}
              onEscape={() => {
                if (isLarge()) focusRow(selected.id);
                else backToList();
              }}
              className="outline-none large:pt-6"
            />
          ) : empty ? null : (
            <SpentByGroup spent={spent} />
          )}
        </section>
      </div>
    </div>
  );
}

/** Nothing selected: what the list spent, by group (patterns § List-detail on web). */
function SpentByGroup({ spent }: { spent: ReturnType<typeof spentByGroup> }) {
  return (
    <div className="flex flex-col gap-1 pt-6">
      <h2 className="flex items-baseline justify-between gap-4 px-1 pb-2 text-title-medium text-on-surface">
        Déjà dépensé
        <MoneyText cents={-spent.total} sign="spending" size="title" />
      </h2>
      <ul className="flex flex-col gap-1">
        {spent.groups.map(({ group, amount }) => (
          <li
            key={group?.id ?? "hors-plan"}
            className="flex min-h-10 items-center gap-3 px-1 text-body-large text-on-surface"
          >
            {group ? (
              <GroupAvatar color={group.color} icon={group.icon} size="chip" />
            ) : (
              <RowAvatarView avatar={{ kind: "unplanned" }} size="chip" />
            )}
            <span className="flex-1 truncate">
              {group?.name ?? "Hors plan"}
            </span>
            <MoneyText cents={-amount} sign="spending" />
          </li>
        ))}
      </ul>
    </div>
  );
}
