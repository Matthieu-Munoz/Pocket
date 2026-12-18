"use client";
import {
  type ActivityDuplicate,
  type ActivityFilter,
  type ActivitySegment,
  formatMoney,
  type Group,
  type Transaction,
} from "@pocket/shared";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { groupVars, iconOf, percent } from "@/ui/objects/look";
import { Pocket } from "@/ui/objects/pocket-pager";
import { ObjectSheet } from "@/ui/objects/sheet";
import { TotalFigure } from "@/ui/objects/total-figure";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { useSnackbar } from "@/ui/system/snackbar";
import type { ActivityData } from "./activity-local";
import { relativeDay } from "./days";
import { addedText } from "./detail";
import type { ActivityQuery } from "./query";
import { rowView } from "./rows";
import "@/ui/plan/plan.css";

const full = (n: number) => formatMoney(n, { centsMode: "always" });
const vars = (group: Group | null) =>
  group ? groupVars(group.color) : undefined;
const glyph = (group: Group | null) =>
  group ? iconOf(group.icon) : "more_horiz";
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
  dismiss,
}: {
  pair: ActivityDuplicate;
  data: ActivityData;
  remove: (tx: Transaction) => void;
  dismiss: () => void;
}) {
  const [open, setOpen] = useState(false);
  const { first, second } = pair;
  const title = "Noté deux fois ?";
  return (
    <>
      <div className="obj-slip mx-2 flex items-center justify-between gap-2">
        <div className="min-w-0 wrap-anywhere">
          <p className="font-semibold">{title}</p>
          <p className="text-[0.875rem]/[1.1875rem] text-pencil">
            {rowView(first, data).primary}, {formatMoney(first.amount)}{" "}
            {relativeDay(first.date, data.today)}
          </p>
        </div>
        <Button variant="tonal" size="object" onClick={() => setOpen(true)}>
          Voir
        </Button>
      </div>
      <ObjectSheet open={open} title={title} onClose={() => setOpen(false)}>
        {[first, second].map((tx) => (
          <div
            key={tx.id}
            className="flex flex-wrap items-center justify-between gap-x-3 py-2"
          >
            <div className="min-w-0 flex-1 wrap-anywhere">
              {rowView(tx, data).primary}
              <p className="text-body-medium text-pencil">
                {addedText(tx)},{" "}
                {tx === first ? pair.firstDevice : pair.secondDevice}
              </p>
            </div>
            <b className="num-ink">{full(tx.amount)}</b>
          </div>
        ))}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            onClick={() => {
              setOpen(false);
              remove(second);
            }}
          >
            Supprimer le deuxième
          </Button>
          <Button
            variant="text"
            onClick={() => {
              setOpen(false);
              dismiss();
            }}
          >
            Garder les deux
          </Button>
        </div>
      </ObjectSheet>
    </>
  );
}

function SegmentBar({
  data,
  query,
  filter,
  animate,
}: Props & { animate: boolean }) {
  const { segments } = data.pocket;
  const parts = segments.filter((s) => s.share > 0);
  if (!parts.length) return null;
  return (
    // biome-ignore lint/a11y/useSemanticElements: group of filtering buttons
    <div
      role="group"
      aria-label="Par ligne"
      className="mt-2.75 flex gap-0.75 overflow-x-auto rounded-small [scrollbar-width:none]"
    >
      {parts.map(({ name, key, share, amount, group }) => (
        <button
          type="button"
          key={key}
          style={{
            width: percent(share),
            backgroundColor: group
              ? `var(--segment-${group.color})`
              : undefined,
            color: group ? `var(--on-segment-${group.color})` : undefined,
          }}
          aria-pressed={query.focus === key}
          aria-label={`${name}, ${full(amount)}, ${share < 0.005 ? "moins de 1" : Math.round(share * 100)} %`}
          onClick={() => filter(key)}
          className={cx(
            "@container grid h-11 min-w-6 place-items-center overflow-hidden focus-visible:-outline-offset-2 not-last:[clip-path:polygon(0_0,100%_0,calc(100%_-_4px)_100%,0_100%)]",
            !group && "border border-current/60 bg-current/20",
            query.focus && query.focus !== key && "opacity-30",
            animate &&
              "motion-safe:transition-[width,opacity] motion-safe:duration-(--budget-plan) motion-safe:ease-out",
          )}
        >
          {share > 0.09 ? (
            <Icon
              name={glyph(group)}
              className="@max-[1.5rem]:hidden!"
              size={20}
            />
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function SpendingPocket({
  data,
  query,
  filter,
  remove,
}: Props & { remove: (tx: Transaction) => void }) {
  const { label, total, hint, flows, duplicates } = data.pocket;
  const snackbar = useSnackbar();
  const pair = useSyncExternalStore(
    subscribe,
    () => duplicates.find((p) => !keptPairs.has(p.key)),
    () => duplicates[0],
  );
  const scope = JSON.stringify({ ...query, tx: null });
  const last = useRef(scope);
  const animating = useRef(false);
  const oldData = useRef(data);
  const animate =
    last.current !== scope || (oldData.current === data && animating.current);
  useEffect(() => {
    last.current = scope;
    oldData.current = data;
    animating.current = animate;
  }, [scope, data, animate]);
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
  const content = (
    <div className="relative min-h-43.75 px-pocket-inset pt-3 pb-3.5">
      <p
        className={cx(
          "flex flex-wrap items-baseline gap-x-2 text-[1rem]/[1.375rem] font-medium wrap-anywhere",
          close && "pe-9",
        )}
      >
        {legacy.length && !focused ? `${legacy.join(", ")} · ` : ""}
        {label}
        {hint && !flow ? (
          <span className="obj-note font-normal">{hint}</span>
        ) : null}
      </p>
      {close ? (
        <button
          type="button"
          className="absolute end-1 top-1 grid size-11 place-items-center rounded-full"
          aria-label="Tout afficher"
          onClick={() => filter()}
        >
          <Icon name="close" />
        </button>
      ) : null}
      <div className="[&_.plan-figure]:[font-variation-settings:var(--text-amount-figure--font-variation-settings)]">
        <TotalFigure amount={total} animate={animate} />
      </div>
      {flow ? (
        <p className="obj-note">{hint}</p>
      ) : (
        <SegmentBar
          data={data}
          query={query}
          filter={filter}
          animate={animate}
        />
      )}
    </div>
  );
  const pages = [{ id: "spending", name: label, content }];
  if (pager)
    pages.push({
      id: "flows",
      name: "Entrées et sorties",
      content: (
        <div className="px-pocket-inset pt-3">
          <p className="mb-1 text-[1rem]/[1.375rem] font-medium">
            Entrées et sorties
          </p>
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
        look={
          data.searching
            ? "current"
            : data.month < data.current
              ? "past"
              : data.month > data.current
                ? "future"
                : "current"
        }
        slips={
          pair ? (
            <Comparison
              key={pair.key}
              pair={pair}
              data={data}
              remove={remove}
              dismiss={() => {
                keepPair(pair.key, true);
                snackbar.show("Les deux sont gardés", {
                  label: "Annuler",
                  onAction: () => keepPair(pair.key, false),
                });
              }}
            />
          ) : null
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
        <h3 className="mt-4 mb-2 font-semibold">{title}</h3>
        <div className="grid gap-spending-bar-gap">
          {segments.map(({ key, name, amount, group }) => (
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
              <span
                className={cx("obj-level", !group && "bg-pencil-line/50!")}
                data-full={(amount > 0 && amount === max) || undefined}
                style={{ inlineSize: percent(max > 0 ? amount / max : 0) }}
              />
              <Icon name={glyph(group)} size={20} />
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
      <h2 className="text-title-large">Où va l’argent</h2>
      {section("Au fil du mois", data.pocket.segments)}
      {section("À date fixe", data.pocket.bills)}
      {!data.pocket.segments.length && !data.pocket.bills.length ? (
        <p className="mt-4 text-pencil">Aucune dépense à répartir.</p>
      ) : null}
    </div>
  );
}

export function SearchIdeas({
  data,
  choose,
}: {
  data: ActivityData;
  choose: (word: string) => void;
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
            <h2 className="mb-2 font-semibold">{title}</h2>
            <div
              className={cx(
                "grid gap-2",
                title !== "Étiquettes" && "min-[22rem]:grid-cols-2",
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
