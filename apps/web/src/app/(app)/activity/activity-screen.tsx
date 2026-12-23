"use client";
import {
  type ActivityFilter,
  type Id,
  monthName,
  parseMonthKey,
  type Transaction,
} from "@pocket/shared";
import {
  type KeyboardEvent,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { apiErrorMessage } from "@/lib/api";
import type { ActivityData } from "@/ui/activity/activity-local";
import {
  Breakdown,
  SearchIdeas,
  SpendingPocket,
} from "@/ui/activity/activity-pocket";
import { DayHeader, MonthHeader } from "@/ui/activity/day-header";
import { groupDays, groupMonths, newestFirst } from "@/ui/activity/days";
import { EditorSkeleton } from "@/ui/activity/editor-skeleton";
import {
  type ActivityQuery,
  activityHref,
  EMPTY_QUERY,
  filterCount,
  isLineMonth,
  noResults,
  withoutFilters,
} from "@/ui/activity/query";
import { rowView } from "@/ui/activity/rows";
import { TransactionRow } from "@/ui/activity/transaction-row";
import { HomeHeader } from "@/ui/bars/month-header";
import { MONTH_COLUMN } from "@/ui/objects/page-column";
import { neighbourAfterRemoval, nextRowId } from "@/ui/plan/list-nav";
import { EmptyState } from "@/ui/pocket/empty-state";
import { useConfirmLeave } from "@/ui/pocket/leave-guard";
import { useOwnApi } from "@/ui/pocket/own-change";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { BAR_ICON_END } from "@/ui/system/header-end";
import { IconButton } from "@/ui/system/icon-button";
import { RowFades } from "@/ui/system/row-fades";
import { cameBack } from "@/ui/system/screen-arrival-logic";
import { SearchField } from "@/ui/system/search-field";
import { sharedAxis } from "@/ui/system/shared-axis";
import { useSnackbar } from "@/ui/system/snackbar";

// Render and prefetch through the same import. A separate next/dynamic
// wrapper has its own chunk, which a direct import does not fetch offline.
const loadEditor = () =>
  import("@/ui/activity/editor").then(({ Editor }) => ({ default: Editor }));
const Editor = lazy(loadEditor);

export type ActivityScreenProps = {
  query: ActivityQuery;
  data: ActivityData;
};
const isLarge = () => matchMedia("(min-width: 75rem)").matches;
const SEARCH_DELAY = 250;
const PAGE = 50;
/** What comes and goes in the list: its rows, a day's heading, a whole part. */
const ROWS = '[data-row] [role="option"], [data-row-part]';

export function ActivityScreen({ query, data }: ActivityScreenProps) {
  // These are also available after connection loss. Keep their bundle out
  // of the render path while the list paints.
  useEffect(() => {
    void loadEditor().catch(() => {});
  }, []);
  const snackbar = useSnackbar();
  const api = useOwnApi();
  const confirmLeave = useConfirmLeave();
  const [, startTransition] = useTransition();
  const [latest, setLatest] = useOptimistic(query);
  const selected = data.selected;
  const selectedId = selected?.id;
  const [searchOpen, setSearchOpen] = useState(false);
  const [typed, setTyped] = useState(query.q);
  const [active, setActive] = useState<string | null>(null);
  const [marked, setMarked] = useState<string | null>(null);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const rowRefs = useRef(new Map<string, HTMLElement>());
  const detail = useRef<HTMLElement>(null);
  const columns = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef<string | null>(null);
  const neighbour = useRef<string | null>(null);
  const mobileScroll = useRef<number | null>(null);
  const focusEditor = useRef(false);
  const searching = searchOpen || !!query.q;
  const ideas = searching && !typed.trim() && !data.searching;
  // Where this screen last sent itself: a replaced entry keeps its key, so
  // it can't tell that from a browser Back.
  const sent = useRef<string | null>(null);
  const go = useCallback(
    (q: ActivityQuery, replace = false) => {
      const href = activityHref(q);
      sent.current = href;
      startTransition(() => {
        setLatest(q);
        // Next keeps useSearchParams in sync with native history. A query
        // change within this list needs no server round trip, even offline.
        if (replace) window.history.replaceState(null, "", href);
        else window.history.pushState(null, "", href);
      });
    },
    [setLatest],
  );

  // The full result supplies the total. Only mount another block of rows
  // when the end comes into view. Preserve that depth on edit, delete and Back.
  const scope = JSON.stringify({ ...query, tx: null });
  const [limit, setLimit] = useState({ scope, count: PAGE });
  const count = scope === limit.scope ? limit.count : PAGE;
  const all = data.pocket.rows;
  const more = data.searching && all.length > count;
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting))
        setLimit({ scope, count: count + PAGE });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [more, count, scope]);
  const rows = [...all].sort(newestFirst);
  const sections = data.searching
    ? groupMonths(rows, data.today, data, data.pendingTransfers, count)
    : [
        {
          month: data.month,
          title: null,
          days: groupDays(rows, data.today, data.pendingTransfers),
        },
      ];
  const rowIds = sections.flatMap((m) =>
    m.days.flatMap((d) =>
      d.transactions.filter((t) => !removed.has(t.id)).map((t) => t.id),
    ),
  );
  const activeId =
    active && rowIds.includes(active as Id)
      ? active
      : selectedId && rowIds.includes(selectedId)
        ? selectedId
        : rowIds[0];

  // The row _Annuler_ brings back takes the focus, which would go with the
  // notice; not if the person has put it somewhere else since.
  const restored = useRef<{ id: string; from: Element | null } | null>(null);
  useEffect(() => {
    if (!marked) return;
    const timer = setTimeout(() => {
      setMarked(null);
      // Restored where this list doesn't show it.
      restored.current = null;
    }, 1200);
    return () => clearTimeout(timer);
  }, [marked]);

  const focusSearch = useCallback(
    () =>
      header.current
        ?.querySelectorAll<HTMLElement>(
          'input[type=search],button[aria-label="Rechercher une opération"]',
        )
        .forEach((el) => {
          if (el.checkVisibility()) el.focus({ preventScroll: true });
        }),
    [],
  );
  const applied = useRef(query.q);
  useEffect(() => {
    if (latest.q !== applied.current) {
      applied.current = latest.q;
      setTyped(latest.q);
    }
  }, [latest.q]);
  const clear = (exit = false) => {
    applied.current = "";
    setTyped("");
    setSearchOpen(!exit && !isLarge());
    go({ ...EMPTY_QUERY, month: latest.month }, true);
    window.scrollTo(0, 0);
    requestAnimationFrame(focusSearch);
  };
  useEffect(() => {
    const q = typed.trim();
    if (q === applied.current || latest.tx) return;
    const timer = setTimeout(() => {
      applied.current = q;
      go({ ...EMPTY_QUERY, month: latest.month, q }, true);
      window.scrollTo(0, 0);
    }, SEARCH_DELAY);
    return () => clearTimeout(timer);
  }, [typed, latest.month, latest.tx, go]);

  const filter = (key?: ActivityFilter) =>
    confirmLeave(() => {
      if (!key && !query.focus) {
        clear(true);
        return;
      }
      const focus = !key || key === latest.focus ? undefined : key;
      // A line's month (a figure's link) left: the month, as it is.
      if (!focus && isLineMonth(latest))
        go({ ...EMPTY_QUERY, month: latest.month });
      else go({ ...latest, focus, tx: null });
      window.scrollTo(0, 0);
    });
  // The editor can finish loading after the selection has changed.
  const focusArticle = useCallback(() => {
    if (!focusEditor.current) return;
    const article = detail.current?.querySelector("article");
    if (article) {
      article.focus({ preventScroll: true });
      focusEditor.current = false;
    }
  }, []);
  const openRow = (id: Id, focus: boolean, replace = false) =>
    confirmLeave(() => {
      // A click before the search delay expires selects a visible result.
      // Keep that result set until the editor is explicitly closed.
      if (typed.trim() !== latest.q) setTyped(latest.q);
      if (!isLarge() && !selectedId) mobileScroll.current = window.scrollY;
      setActive(id);
      focusEditor.current = focus || !isLarge();
      if (id !== selectedId) go({ ...latest, tx: id }, replace);
      else focusArticle();
    });
  const back = (repeat = false) => {
    if (selectedId && !repeat) {
      setMarked(selectedId);
      setActive(selectedId);
      restoreFocus.current = selectedId;
    }
    if (repeat) {
      setSearchOpen(false);
      mobileScroll.current = 0;
      window.scrollTo(0, 0);
    }
    go(repeat ? EMPTY_QUERY : { ...latest, tx: null }, true);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: remember the prior neighbours on selection only, before edits change the result set
  useLayoutEffect(() => {
    if (!selectedId) {
      focusEditor.current = false;
      if (mobileScroll.current !== null) {
        window.scrollTo(0, mobileScroll.current);
        mobileScroll.current = null;
      }
      if (restoreFocus.current) {
        // An edit can move this operation out of the selected month or search.
        const row =
          rowRefs.current.get(restoreFocus.current) ??
          (neighbour.current && rowRefs.current.get(neighbour.current));
        if (row) row.focus({ preventScroll: true });
        else focusSearch();
        restoreFocus.current = null;
      }
    } else {
      neighbour.current = neighbourAfterRemoval(rowIds, selectedId);
      if (!isLarge()) window.scrollTo(0, 0);
      if (detail.current) detail.current.scrollTop = 0;
    }
  }, [selectedId, focusSearch]);

  // Another month slides in on its side of time, a detail from the end on a
  // phone and in place beside the list. Back to the list, nothing arrives.
  const was = useRef({ month: data.month, selectedId });
  useLayoutEffect(() => {
    const before = was.current;
    was.current = { month: data.month, selectedId };
    const { pathname, search } = window.location;
    const back = sent.current !== pathname + search && cameBack();
    sent.current = null;
    if (before.month !== data.month) {
      if (columns.current)
        sharedAxis(columns.current, before.month < data.month ? 1 : -1, back);
    } else if (before.selectedId !== selectedId && detail.current) {
      if (isLarge()) sharedAxis(detail.current, 0, back);
      else if (selectedId) sharedAxis(detail.current, 1, back);
    }
  }, [data.month, selectedId]);

  // The list a deleted operation's page left to, until the person goes
  // anywhere else: only there may a refused write bring the page back.
  // One for each delete under way: another's says nothing of this one's.
  const leftTo = useRef(new Set<{ href: string }>());
  const shown = activityHref(query);
  useLayoutEffect(() => {
    for (const left of leftTo.current)
      if (left.href !== shown) leftTo.current.delete(left);
  }, [shown]);
  // Another screen (Next hides this one and keeps it).
  useLayoutEffect(() => () => leftTo.current.clear(), []);

  useLayoutEffect(() => {
    const row = restored.current && rowRefs.current.get(restored.current.id);
    if (!row) return;
    const at = document.activeElement;
    if (!at || at === document.body || at === restored.current?.from)
      row.focus({ preventScroll: true });
    restored.current = null;
  });

  const deleting = useRef(new Set<string>());
  const remove = async (tx: Transaction) => {
    if (deleting.current.has(tx.id)) return;
    deleting.current.add(tx.id);
    const next = neighbourAfterRemoval(rowIds, tx.id);
    setRemoved((prev) => new Set(prev).add(tx.id));
    // On a phone its page leaves with the write, so the list shows its row go.
    const paged = selectedId === tx.id && !isLarge();
    const leave = () => {
      restoreFocus.current = next ?? "search";
      go({ ...latest, tx: null }, true);
    };
    const left = { href: activityHref({ ...latest, tx: null }) };
    if (paged) {
      leave();
      leftTo.current.add(left);
    }
    try {
      await api.transactionsDelete({ params: { id: tx.id } });
      setActive(next);
      if (selectedId === tx.id && !paged) leave();
      if (next) rowRefs.current.get(next)?.focus({ preventScroll: true });
      else focusSearch();
      snackbar.show(
        tx.type === "expense" ? "Dépense supprimée" : "Opération supprimée",
        {
          label: "Annuler",
          onAction: async () => {
            restored.current = { id: tx.id, from: document.activeElement };
            try {
              await api.transactionsRestore({ params: { id: tx.id } });
              setMarked(tx.id);
              setActive(tx.id);
            } catch (error) {
              restored.current = null;
              snackbar.show(apiErrorMessage(error));
            }
          },
        },
      );
    } catch (error) {
      const { pathname, search } = window.location;
      if (leftTo.current.has(left) && left.href === pathname + search) {
        // As when its row was pressed: Retour finds the list where it is.
        // Refused before the list was drawn, that place is still kept.
        mobileScroll.current ??= window.scrollY;
        focusEditor.current = true;
        go(latest, true);
      }
      snackbar.show(apiErrorMessage(error));
    } finally {
      leftTo.current.delete(left);
      deleting.current.delete(tx.id);
      setRemoved((prev) => {
        const next = new Set(prev);
        next.delete(tx.id);
        return next;
      });
    }
  };
  const onKey = (tx: Transaction) => (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (selectedId) confirmLeave(() => back());
      else if (query.focus || data.searching) filter();
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openRow(tx.id, true);
      return;
    }
    if (event.key === "Delete") {
      event.preventDefault();
      confirmLeave(() => void remove(tx));
      return;
    }
    const next = nextRowId(rowIds, tx.id, event.key);
    if (next === null) return;
    event.preventDefault();
    rowRefs.current.get(next)?.focus();
    if (isLarge() && next !== selectedId) openRow(next as Id, false, true);
  };
  const searchField = (compact = false) => (
    <SearchField
      label="Rechercher une opération"
      placeholder={compact ? "Léa, 42, novembre…" : undefined}
      className="min-w-0"
      hideSupporting
      size={compact ? "standard" : "header"}
      value={typed}
      onChange={(v) => {
        if (selectedId)
          confirmLeave(() => {
            go({ ...latest, tx: null }, true);
            setTyped(v);
          });
        else setTyped(v);
      }}
      onClear={() => confirmLeave(() => clear())}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          confirmLeave(() => (selectedId ? back() : clear(true)));
        }
      }}
    />
  );
  const desktopSearch = (
    <div className="hidden large:block large:w-[min(27vw,22rem)] large:me-2">
      {searchField()}
    </div>
  );
  // Back from a compact detail should land where the user left, even
  // when the browser performed the traversal instead of the Retour button.
  const priorSelection = useRef(selectedId);
  useEffect(() => {
    const before = priorSelection.current;
    priorSelection.current = selectedId;
    if (before && !selectedId && document.activeElement === document.body)
      rowRefs.current.get(before)?.focus({ preventScroll: true });
  }, [selectedId]);
  const empty = !all.length;
  // A line's month keeps its pocket with nothing spent: the line's 0 and
  // what's left (WT2).
  const lineMonth = isLineMonth(query);
  const future = data.month > data.current;
  const none = noResults(query);
  const mobileFull = !!selected || searching;
  const screen = (
    <div
      data-activity-full={mobileFull ? "" : undefined}
      className={MONTH_COLUMN}
    >
      <div
        ref={header}
        className={cx("contents", selected && "max-large:hidden")}
      >
        <div className={cx("contents", searching && "max-large:hidden")}>
          <HomeHeader
            search={desktopSearch}
            searching={!!query.q}
            swaps={!selected}
            showMonthNote={!future}
            actions={
              <span className={cx(BAR_ICON_END, "large:hidden")}>
                <IconButton
                  icon="search"
                  label="Rechercher une opération"
                  onClick={() => {
                    if (data.searching || query.focus)
                      go({ ...EMPTY_QUERY, month: latest.month }, true);
                    setSearchOpen(true);
                    window.scrollTo(0, 0);
                    requestAnimationFrame(focusSearch);
                  }}
                />
              </span>
            }
            nav={{
              month: data.month,
              current: data.current,
              today: data.today,
              rules: data.rules,
              min: data.min,
              max: data.max,
              closed: data.closedMonths.includes(data.month),
              closedMonths: data.closedMonths,
              spending: data.spending,
              lateChange: data.lateChange,
              hrefFor: (m) =>
                activityHref({
                  ...EMPTY_QUERY,
                  month: m === data.current ? null : m,
                }),
            }}
          />
        </div>
        {searching ? (
          <div
            data-row-part=""
            className="sticky top-0 z-(--z-sticky) -mx-4 flex min-h-month-header-compact items-center gap-1 bg-surface pe-4 large:hidden max-narrow:pe-1"
          >
            <IconButton
              icon="arrow_back"
              label="Fermer la recherche"
              onClick={() => clear(true)}
            />
            {searchField(true)}
          </div>
        ) : null}
      </div>
      <div
        ref={columns}
        className="large:grid large:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] large:items-start large:gap-x-16"
      >
        <section
          aria-label="Liste"
          className={cx(
            "min-w-0 pb-12",
            selected && "max-large:hidden",
            searching &&
              "max-large:[--activity-sticky:var(--spacing-month-header-compact)]",
          )}
        >
          {ideas ? (
            <div data-row-part="">
              <SearchIdeas
                data={data}
                choose={(word) => {
                  setTyped(word);
                  focusSearch();
                }}
              />
            </div>
          ) : null}
          {!ideas &&
          (!empty || lineMonth || !(data.searching || query.focus)) ? (
            <div data-row-part="">
              <SpendingPocket
                data={data}
                query={query}
                filter={filter}
                remove={(tx) => confirmLeave(() => void remove(tx))}
              />
            </div>
          ) : null}
          {!ideas && empty && !lineMonth ? (
            // The sentence is announced as it comes (patterns § No results).
            <div role="status" data-row-part="">
              <EmptyState
                variant="lock"
                title={
                  data.searching || query.focus
                    ? none.title
                    : "Rien ce mois-ci pour l’instant"
                }
                action={
                  data.searching || query.focus ? (
                    <Button
                      variant="tonal"
                      onClick={() => {
                        if (query.focus) filter();
                        else
                          confirmLeave(() => {
                            if (query.q && filterCount(query) > 0) {
                              go(withoutFilters(latest), true);
                              focusSearch();
                            } else clear(true);
                          });
                      }}
                    >
                      {query.focus ? "Tout afficher" : none.action}
                    </Button>
                  ) : future ? (
                    <Button variant="tonal" href={`/plan?month=${data.month}`}>
                      Voir le plan de{" "}
                      {monthName(parseMonthKey(data.month)[1], "long")}
                    </Button>
                  ) : (
                    <Button variant="tonal" href="/add">
                      Ajouter une dépense
                    </Button>
                  )
                }
              />
            </div>
          ) : null}
          {!ideas && !empty ? (
            <div>
              {sections.map((m) => (
                <div key={m.month}>
                  {m.days.map((day, index) => {
                    const id = `jour-${m.month}-${day.key}`;
                    return (
                      <section key={id} aria-labelledby={id}>
                        <div
                          data-row-part=""
                          className="sticky top-month-header-compact z-(--z-raised) mt-3 bg-surface medium:top-[var(--activity-sticky,0px)]"
                        >
                          {index === 0 && m.title ? (
                            <MonthHeader title={m.title} query={query.q} />
                          ) : null}
                          <DayHeader id={id} day={day} />
                        </div>
                        <div role="listbox" aria-labelledby={id}>
                          {day.transactions.map((tx) => (
                            <div
                              key={tx.id}
                              role="none"
                              data-row={tx.id}
                              inert={removed.has(tx.id)}
                            >
                              <TransactionRow
                                id={`operation-${tx.id}`}
                                ref={(el) => {
                                  if (el) rowRefs.current.set(tx.id, el);
                                  else rowRefs.current.delete(tx.id);
                                }}
                                view={rowView(tx, data, data.pocket.closedAt)}
                                query={query.q}
                                selected={selectedId === tx.id}
                                marked={tx.id === marked}
                                tabIndex={activeId === tx.id ? 0 : -1}
                                onClick={() => openRow(tx.id, false)}
                                onFocus={() => setActive(tx.id)}
                                onKeyDown={onKey(tx)}
                                onDelete={() => remove(tx)}
                              />
                            </div>
                          ))}
                        </div>
                      </section>
                    );
                  })}
                </div>
              ))}
              {more ? (
                <div
                  ref={sentinel}
                  aria-busy
                  className="h-touch-target rounded-small bg-surface-container-high"
                />
              ) : null}
            </div>
          ) : null}
        </section>
        <section
          aria-label="Détail"
          ref={detail}
          className={cx(
            "min-w-0 large:sticky large:top-4 large:max-h-[calc(100dvh-1rem)] large:overflow-y-auto large:px-2",
            !selected && "max-large:hidden",
            !selected && empty && "hidden",
          )}
        >
          {selected ? (
            <Suspense fallback={<EditorSkeleton />}>
              <Editor
                key={selected.id}
                data={data}
                tx={selected}
                onReady={focusArticle}
                onClose={() => confirmLeave(() => back())}
                onSaved={back}
                onDelete={() => void remove(selected)}
              />
            </Suspense>
          ) : !empty ? (
            <Breakdown data={data} query={query} filter={filter} />
          ) : null}
        </section>
      </div>
    </div>
  );
  // Rows of the same month: a filter, a search or a sync fades them, the
  // person's own change opens or closes its own.
  return (
    <RowFades scope={data.month} query={scope} rows={ROWS} own>
      {screen}
    </RowFades>
  );
}
