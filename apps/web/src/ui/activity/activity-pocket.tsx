"use client";
import {
  ACTIVITY_COPY,
  type ActivityDuplicate,
  type ActivityFilter,
  type ActivitySegment,
  duplicateRowMeta,
  formatMoney,
  type Group,
  type Tag,
  type Transaction,
} from "@pocket/shared";
import {
  type MouseEvent,
  type Ref,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { DiscoveryMouth } from "@/ui/discover/discovery-mouth";
import { groupVars, iconOf, levelFill, percent } from "@/ui/objects/look";
import { PocketClose } from "@/ui/objects/pocket-close";
import { Pocket } from "@/ui/objects/pocket-pager";
import { ObjectSheet } from "@/ui/objects/sheet";
import { TotalFigure } from "@/ui/objects/total-figure";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { BarFill } from "@/ui/system/bar-fill";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { Reveal } from "@/ui/system/reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { settled, webSpring } from "@/ui/system/web-motion";
import type { ActivityData } from "./activity-local";
import { relativeDay } from "./days";
import type { ActivityQuery } from "./query";
import { rowView } from "./rows";

const full = (n: number) => formatMoney(n, { centsMode: "always" });
const vars = (group: Group | null) =>
  group ? groupVars(group.color) : undefined;
/** A part's icon: its line's own, else its group's (lineIcon; FY-07). */
const glyph = (part: { icon: string }) => iconOf(part.icon);
type Props = {
  data: ActivityData;
  query: ActivityQuery;
  filter: (key?: ActivityFilter) => void;
};
// IDs are private. Remember the decision in memory only, even when storage is available.
const keptPairs = new Set<string>();
// Undo can outlive the mounted list. Notify whichever month is visible now.
const listeners = new Set<() => void>();
function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}
function keepPair(key: string, both: boolean) {
  if (both) keptPairs.add(key);
  else keptPairs.delete(key);
  for (const notify of listeners) notify();
}
function Comparison({
  pair,
  data,
  remove,
  open: openOperation,
  dismiss,
}: {
  pair: ActivityDuplicate;
  data: ActivityData;
  remove: (tx: Transaction) => void;
  open: (tx: Transaction) => void;
  dismiss: () => void;
}) {
  const [open, setOpen] = useState(false);
  const { first, second } = pair;
  const copy = ACTIVITY_COPY.duplicate;
  const title = copy.title;
  return (
    <>
      <div className="obj-slip mx-2 flex items-center justify-between gap-2">
        <div className="min-w-0 wrap-anywhere">
          <p className="font-semibold">{title}</p>
          <p className="text-object-detail text-pencil">
            {rowView(first, data).primary}, {formatMoney(first.amount)}{" "}
            {relativeDay(first.date, data.today)}
          </p>
        </div>
        <Button variant="tonal" size="object" onClick={() => setOpen(true)}>
          {copy.see}
        </Button>
      </div>
      <ObjectSheet open={open} title={title} onClose={() => setOpen(false)}>
        {[first, second].map((tx) => (
          <button
            key={tx.id}
            type="button"
            className="flex w-full flex-wrap items-center justify-between gap-x-3 py-2 text-start"
            onClick={() => {
              setOpen(false);
              openOperation(tx);
            }}
          >
            <span className="min-w-0 flex-1 wrap-anywhere">
              {rowView(tx, data).primary}
              <span className="block text-body-medium text-pencil">
                {duplicateRowMeta(
                  tx,
                  tx === first ? pair.firstDevice : pair.secondDevice,
                  data.accounts.find((a) => a.id === tx.accountId)?.name,
                )}
              </span>
            </span>
            <b className="num-ink">{full(tx.amount)}</b>
          </button>
        ))}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            onClick={() => {
              setOpen(false);
              remove(second);
            }}
          >
            {copy.removeSecond}
          </Button>
          <Button
            variant="text"
            onClick={() => {
              setOpen(false);
              dismiss();
            }}
          >
            {copy.keepBoth}
          </Button>
        </div>
      </ObjectSheet>
    </>
  );
}

/** Where a part of the pocket's bar sits, which sets the cut of its sides. */
export type BarCut = {
  /** Its start: the bar's rounded end, or cut at the slant after a part. */
  start: "end" | "slant" | "straight";
  /** Its end: the bar's rounded end, the slant, or straight (_Hors plan_ first). */
  end: "end" | "slant" | "straight";
};

/**
 * The parts of the pocket's bar (D16.1): the lines largest first, then
 * _Hors plan_, the rest, closing the bar. Each part's cut follows from its
 * neighbours: every line ends on the slant (a parallel gap between two
 * lines), _Hors plan_'s outlined tile is straight.
 */
export function barParts(segments: readonly ActivitySegment[]) {
  const shown = segments.filter((s) => s.share > 0);
  const lines = shown
    .filter((s) => s.key !== "unplanned")
    .sort((a, b) => b.amount - a.amount);
  return cutParts([...lines, ...shown.filter((s) => s.key === "unplanned")]);
}

function cutParts(parts: readonly ActivitySegment[]) {
  return parts.map((part, i) => {
    const before = parts[i - 1];
    const after = parts[i + 1];
    const outlined = part.key === "unplanned";
    const cut: BarCut = {
      start: !before
        ? "end"
        : outlined || before.key === "unplanned"
          ? "straight"
          : "slant",
      // A line ends on the slant even before _Hors plan_ (the lock: every
      // line part slanted, the outlined tile straight).
      end: !after ? "end" : outlined ? "straight" : "slant",
    };
    return { part, outlined, cut };
  });
}

type BarPart = ReturnType<typeof barParts>[number];
const keyOf = ({ part }: BarPart) => part.key;

/**
 * What the bar draws while its lengths move: its parts in the order they
 * stood in, a new one after the part it follows, one that is gone still in
 * its place. So none jumps; the order is `parts`' once they have settled.
 */
function movingParts(parts: BarPart[], was: readonly BarPart[]) {
  const now = new Map(parts.map((p) => [keyOf(p), p]));
  const shown = was.map((old) => now.get(keyOf(old)) ?? old);
  parts.forEach((p, i) => {
    if (was.some((old) => keyOf(old) === keyOf(p))) return;
    const before = parts[i - 1];
    const at = before
      ? shown.findIndex((s) => keyOf(s) === keyOf(before)) + 1
      : 0;
    shown.splice(at, 0, p);
  });
  const cuts = new Map(
    cutParts(shown.map((s) => s.part).filter((s) => now.has(s.key))).map(
      (p) => [keyOf(p), p],
    ),
  );
  return shown.map((s) => cuts.get(keyOf(s)) ?? s);
}

// The slant is the lock's 4px; a parallel 3px gap between two slanted
// sides means their boxes overlap by 1px.
const SLANT = "4px";
function clipOf({ start, end }: BarCut): string | undefined {
  if (start !== "slant" && end !== "slant") return undefined;
  const top = start === "slant" ? SLANT : "0";
  const bottom = end === "slant" ? `calc(100% - ${SLANT})` : "100%";
  return `polygon(${top} 0, 100% 0, ${bottom} 100%, 0 100%)`;
}

export function SegmentBar({
  data,
  query,
  filter,
  animate,
  selected,
}: Props & { animate: boolean; selected?: Ref<HTMLButtonElement> }) {
  const { segments } = data.pocket;
  const parts = barParts(segments);
  // While its lengths move, a new part opens from nothing, one that is gone
  // closes where it was, and two that trade places stay where they stood.
  const row = useRef<HTMLDivElement>(null);
  const [was, setWas] = useState(parts);
  const shown = animate ? movingParts(parts, was) : parts;
  const order = parts.map(keyOf).join();
  const drawn = shown.map(keyOf).join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: `shown` follows from these two.
  useLayoutEffect(() => {
    // Drawn at nothing first, or it has no length to open from.
    void row.current?.offsetWidth;
    setWas(shown);
  }, [segments, animate]);
  // Settled: what has closed goes, and a part in another place fades in there.
  const sorted = useRef<string[] | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `parts` and `shown` follow from their keys and lengths.
  useEffect(() => {
    if (order === drawn || !row.current) return;
    let live = true;
    void Promise.all([...row.current.children].map(settled)).then(() => {
      if (!live) return;
      const left = shown.filter((s) =>
        parts.some((p) => keyOf(p) === keyOf(s)),
      );
      sorted.current = parts.flatMap((p, i) =>
        keyOf(p) === keyOf(left[i] ?? p) ? [] : [keyOf(p)],
      );
      setWas(parts);
    });
    return () => {
      live = false;
    };
  }, [order, drawn, segments, was]);
  useLayoutEffect(() => {
    const keys = sorted.current;
    sorted.current = null;
    if (keys)
      drawn.split(",").forEach((key, i) => {
        if (keys.includes(key))
          row.current?.children[i]?.animate(
            [{ opacity: 0 }, {}],
            webSpring("effects-default"),
          );
      });
  }, [drawn]);
  // Nothing spent yet: the bar's slot holds its empty track (FV-04).
  if (!parts.length)
    return (
      <div
        aria-hidden
        data-empty-track
        className="mt-2.75 h-11 rounded-small bg-current/24"
      />
    );
  return (
    // biome-ignore lint/a11y/useSemanticElements: group of filtering buttons
    <div
      ref={row}
      role="group"
      aria-label="Par ligne"
      className="mt-2.75 flex overflow-x-auto [scrollbar-width:none]"
    >
      {shown.map(({ part, outlined, cut }) => {
        const { name, key, share, amount, group, icon } = part;
        const gone = !parts.some((p) => keyOf(p) === key);
        const shut =
          gone || (animate && !was.some((old) => keyOf(old) === key));
        return (
          // The length moves here, the dimming on the button in it.
          <span
            key={key}
            inert={gone}
            aria-hidden={gone || undefined}
            data-cut={`${cut.start} ${cut.end}`}
            style={{
              width: shut ? 0 : percent(share),
              minWidth: shut ? 0 : undefined,
              clipPath: clipOf(cut),
            }}
            className={cx(
              "flex h-11",
              shut
                ? undefined
                : cut.start === "slant"
                  ? "-ms-px"
                  : cut.start === "straight" && "ms-0.75",
              // Hors plan always holds its "…" with 6px each side.
              outlined ? "min-w-8" : "min-w-3",
              animate && "m-bar-plan",
            )}
          >
            <button
              type="button"
              ref={!gone && query.focus === key ? selected : undefined}
              style={vars(group)}
              aria-pressed={query.focus === key}
              aria-label={`${name}, ${full(amount)}, ${share < 0.005 ? "moins de 1" : Math.round(share * 100)} %`}
              onClick={() => filter(key)}
              className={cx(
                "@container grid h-11 min-w-0 flex-1 place-items-center overflow-hidden transition-opacity duration-(--duration-effects-default) ease-effects-default focus-visible:-outline-offset-2",
                cut.start === "end" && "rounded-s-small",
                cut.end === "end" && "rounded-e-small",
                outlined
                  ? // The lock's outlined tile: its 1.5px line follows its own shape.
                    "rounded-[0.125rem] bg-current/24 inset-ring-(length:--spacing-stroke-object) inset-ring-current/50"
                  : group
                    ? "bg-(--fill) text-(--on-fill)"
                    : "bg-current/24",
                query.focus && query.focus !== key && "opacity-30",
              )}
            >
              {/* One rule: its icon when it holds it with 6px each side. */}
              <Icon
                name={glyph({ icon })}
                className="@max-segment-icon:hidden!"
                size={20}
              />
            </button>
          </span>
        );
      })}
    </div>
  );
}

export function SpendingPocket({
  data,
  query,
  filter,
  remove,
  open,
}: Props & {
  remove: (tx: Transaction) => void;
  /** Opens an operation's page. */
  open: (tx: Transaction) => void;
}) {
  const { label, total, hint, flows, duplicates } = data.pocket;
  const snackbar = useSnackbar();
  const pair = useSyncExternalStore(
    subscribe,
    () => duplicates.find((p) => !keptPairs.has(p.key)),
    () => duplicates[0],
  );
  const scope = JSON.stringify({ ...query, tx: null });
  const last = useRef({ scope, month: data.month });
  const animating = useRef(false);
  const oldData = useRef(data);
  // What the bar draws: a sync that changes none of it cuts nothing.
  const bar = JSON.stringify(data.pocket.segments);
  const oldBar = useRef(bar);
  const moving = useRef(false);
  // A filter counts and resizes; another month is still, and slides in whole.
  const animate =
    last.current.month === data.month &&
    (last.current.scope !== scope ||
      (oldData.current === data && animating.current));
  // The bar also follows the person's own write (M4); a sync's lengths, and
  // another month's, are there at once.
  const moves =
    animate ||
    (last.current.month === data.month &&
      (oldBar.current === bar ? moving.current : ownChangeNow()));
  useEffect(() => {
    last.current = { scope, month: data.month };
    oldData.current = data;
    animating.current = animate;
    oldBar.current = bar;
    moving.current = moves;
  }, [scope, data, animate, bar, moves]);
  const selected = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLParagraphElement>(null);
  function showAll() {
    // The close button will disappear. A deep link can name a line
    // without spending in this month, so there may be no segment.
    (selected.current ?? title.current)?.focus({ preventScroll: true });
    filter();
  }
  const legacy = [
    ...data.lines.filter((l) => query.lines.includes(l.id)),
    ...data.accounts.filter((a) => query.accounts.includes(a.id)),
    ...data.pots.filter((p) => query.pots.includes(p.id)),
    ...data.tags.filter((t) => query.tags.includes(t.id)),
  ].map((item) => item.name);
  if (query.unplanned) legacy.push("Hors plan");
  if (query.afterClose) legacy.push("Ajoutée après clôture");
  const focused = query.focus !== undefined;
  const close = focused || (data.searching && !query.q);
  const flow = flows.some((f) => f.key === query.focus);
  const pager = !data.searching && !focused;
  const ahead = !data.searching && data.month > data.current;
  const content = (
    <div className="@container relative min-h-43.75 px-pocket-inset pt-3 pb-3.5">
      <p
        ref={title}
        tabIndex={-1}
        className={cx(
          "flex flex-wrap items-baseline gap-x-2 text-object-name wrap-anywhere",
          close && "pe-9 @max-object-sm:pe-0",
        )}
      >
        <span className={close ? "@max-object-sm:pe-9" : undefined}>
          {legacy.length && !focused ? `${legacy.join(", ")} · ` : ""}
          {label}
        </span>
        {hint && !flow ? (
          <span className="obj-note font-normal @max-object-sm:basis-full">
            {hint}
          </span>
        ) : null}
      </p>
      <Reveal fade show={close}>
        <PocketClose label="Tout afficher" onClick={showAll} />
      </Reveal>
      {ahead ? (
        // A month to come is in pencil, as its title (FV-04).
        <div className="obj-note">
          <TotalFigure amount={total} animate={animate} />
        </div>
      ) : (
        <TotalFigure amount={total} animate={animate} tone="ink" />
      )}
      <Reveal fade show swap={flow ? "flow" : "bar"}>
        {flow ? (
          <p className="obj-note">{hint}</p>
        ) : (
          <SegmentBar
            selected={selected}
            data={data}
            query={query}
            filter={filter}
            animate={moves}
          />
        )}
      </Reveal>
    </div>
  );
  const pages = [{ id: "spending", name: label, content }];
  if (pager)
    pages.push({
      id: "flows",
      name: "Entrées et sorties",
      content: (
        <div className="px-pocket-inset pt-3">
          <p className="mb-1 text-object-name">Entrées et sorties</p>
          {flows.length ? (
            flows.map(({ name, key, amount }) => (
              <button
                type="button"
                key={key}
                onClick={() => filter(key)}
                className="flex min-h-11 w-full flex-wrap items-center gap-x-2 text-start"
              >
                <Icon
                  name={
                    key === "income"
                      ? "payments"
                      : key === "bills"
                        ? "event_repeat"
                        : "swap_horiz"
                  }
                  size={20}
                />
                <span className="flex-1 basis-22">{name}</span>
                <b className="num-ink ms-auto font-semibold">
                  {key === "income" ? "+" : ""}
                  {formatMoney(amount)}
                </b>
                <Icon name="chevron_right" size={18} />
              </button>
            ))
          ) : (
            <p className="obj-note py-3">Aucune autre opération</p>
          )}
        </div>
      ),
    });
  return (
    <>
      <span role="status" className="sr-only">
        {label}, {full(total)} {hint}
      </span>
      <Pocket
        dynamic
        pages={pages}
        // A month to come keeps the filled pocket, never a dashed outline
        // (nothing drawn at its bottom; FV-04): its pencil says it.
        look={!data.searching && data.month < data.current ? "past" : "current"}
        slips={
          // Put away, it fades and its room closes; another month has its own.
          <>
            <Reveal key={data.month} show={pair !== undefined} swap={pair?.key}>
              {pair ? (
                <Comparison
                  key={pair.key}
                  pair={pair}
                  data={data}
                  remove={remove}
                  open={open}
                  dismiss={() => {
                    keepPair(pair.key, true);
                    snackbar.show("Les deux sont gardés", {
                      label: "Annuler",
                      onAction: () => keepPair(pair.key, false),
                    });
                  }}
                />
              ) : null}
            </Reveal>
            {/* The mouth holds one: what there is to do first. */}
            {pair ? null : (
              <DiscoveryMouth
                screen="activity"
                today={data.today}
                colours={
                  pager
                    ? data.pocket.segments.filter(
                        (s) => s.key !== "unplanned" && s.amount > 0,
                      ).length
                    : 0
                }
              />
            )}
          </>
        }
      />
    </>
  );
}

export function Breakdown({ data, query, filter }: Props) {
  function section(title: string, segments: ActivitySegment[]) {
    const max = segments[0]?.amount ?? 0;
    if (!segments.length) return null;
    return (
      <>
        <h3 className="mt-4 mb-2 text-object-pane-subhead">{title}</h3>
        <div className="grid gap-spending-bar-gap">
          {segments.map(({ key, name, amount, group, icon }) => (
            <button
              type="button"
              key={key}
              style={vars(group)}
              className={cx(
                "obj-bar flex flex-wrap items-center gap-x-3 px-3 py-1 text-start",
                !group && "bg-surface-container-high",
              )}
              data-track={group ? true : undefined}
              aria-pressed={query.focus === key}
              onClick={() => filter(key)}
            >
              <BarFill
                // Another month's level is at rest: its page comes in whole.
                key={data.month}
                className={cx("obj-level", !group && "bg-pencil-line/50!")}
                {...levelFill(max > 0 ? amount / max : 0)}
              />
              <Icon name={glyph({ icon })} size={20} />
              <span className="min-w-0 flex-1 basis-24 font-medium wrap-anywhere">
                {name}
              </span>
              <span className="num-ink ms-auto font-semibold">
                {full(amount)}
              </span>
            </button>
          ))}
        </div>
      </>
    );
  }
  return (
    <div>
      <h2 className="text-headline-small">Où va l’argent</h2>
      {section("Au fil du mois", data.pocket.segments)}
      {section("À date fixe", data.pocket.bills)}
      {!data.pocket.segments.length && !data.pocket.bills.length ? (
        <p className="mt-4 text-pencil">{ACTIVITY_COPY.breakdownEmpty}</p>
      ) : null}
    </div>
  );
}

export function SearchIdeas({
  data,
  choose,
  onTagMenu,
}: {
  data: ActivityData;
  choose: (word: string) => void;
  /** A right click on a tag: its menu. */
  onTagMenu?: (tag: Tag, event: MouseEvent<HTMLElement>) => void;
}) {
  const lines = data.lines.filter(
    (l) => l.kind === "spending" && !l.archivedAt,
  );
  const accounts = data.accounts.filter(
    (a) => a.kind !== "loan" && !a.archivedAt,
  );
  return (
    <>
      {(
        [
          ["Étiquettes", data.tags],
          ["Lignes", lines],
          ["Comptes", accounts],
        ] as const
      ).map(([title, items]) =>
        items.length ? (
          <section key={title} className="mt-4">
            <h2 className="mb-2 text-object-pane-subhead">{title}</h2>
            <div
              className={cx(
                "grid gap-2",
                title !== "Étiquettes" && "slim:grid-cols-2",
              )}
            >
              {items.map((item) => {
                const group =
                  "groupId" in item
                    ? data.groups.find((g) => g.id === item.groupId)
                    : null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    style={vars(group ?? null)}
                    className={cx(
                      "flex min-h-touch-target items-center gap-2 rounded-small px-3 text-start font-medium wrap-anywhere",
                      group ? "bg-(--track)" : "border border-pencil-line",
                    )}
                    onClick={() => choose(item.name)}
                    onContextMenu={
                      title === "Étiquettes"
                        ? (event) => onTagMenu?.(item as Tag, event)
                        : undefined
                    }
                  >
                    <Icon
                      name={
                        group
                          ? glyph(group)
                          : title === "Étiquettes"
                            ? "sell"
                            : "account_balance_wallet"
                      }
                      size={20}
                    />
                    {item.name}
                  </button>
                );
              })}
            </div>
          </section>
        ) : null,
      )}
    </>
  );
}
