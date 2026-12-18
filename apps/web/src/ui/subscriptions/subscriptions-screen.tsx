"use client";
import {
  formatDayMonth,
  formatMoney,
  formatMonth,
  type Id,
  longDay,
  matchingBills,
  monthName,
  monthOf,
  type Renewal,
  type Renewals,
  renewalChoices,
  renewals,
  trial,
} from "@pocket/shared";
import { useEffect, useState } from "react";
import { useBundle, useToday } from "@/local/react";
import { rawCents, rawFromCents } from "@/ui/add/amount";
import {
  ForecastHeader,
  ForecastPocket,
  pageWidth,
  Reveal,
  useFutureSave,
} from "@/ui/ahead/forecast";
import { AmountEntry } from "@/ui/objects/amount-entry";
import { groupVars, iconOf, percent } from "@/ui/objects/look";
import { ObjectSheet } from "@/ui/objects/sheet";
import { SheetKeypad, useSheetAmount } from "@/ui/objects/sheet-keypad";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { SegmentedButtons } from "@/ui/system/segmented-buttons";
import { SubscriptionsSkeleton } from "./subscriptions-skeleton";

export function SubscriptionList() {
  const today = useToday();
  const view = useBundle((state) => renewals(state, today), [today]);
  return view ? <SubscriptionsScreen view={view} /> : <SubscriptionsSkeleton />;
}

export function SubscriptionsScreen({ view: v }: { view: Renewals }) {
  const [selected, select] = useState<number | null>(null);
  const [ids, tryIds] = useState<Id[]>([]);
  const [after, setAfter] = useState(false);
  const [open, expand] = useState<Id | null>(null);
  const [sheet, edit] = useState<"new" | Id | null>(null);
  const { save, busy, error } = useFutureSave();
  const chart = trial(v, ids, after, selected);
  const { tried, soon, later, due } = chart;
  const first = tried[0];
  const one = tried.length === 1;
  const max = Math.max(1, ...v.rows.map((r) => r.barCost));
  const changed = v.rows.find((r) => r.corrected);
  const reset = () => {
    tryIds([]);
    setAfter(false);
    select(null);
  };
  useEffect(() => {
    if (!first) return;
    function cancel(e: KeyboardEvent) {
      if (e.key === "Escape" && selected === null && !sheet) {
        tryIds([]);
        setAfter(false);
      }
    }
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [first, selected, sheet]);
  const tray = first ? (
    <div
      data-plan-detail=""
      className="fixed inset-x-0 bottom-0 z-(--z-dock) max-h-[60dvh] overflow-auto rounded-t-large bg-slip p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-tray medium:static medium:rounded-large medium:shadow-level1"
    >
      {tried.every((r) => r.next) ? (
        <SegmentedButtons
          plain
          label="Quand"
          value={after ? "after" : "now"}
          options={[
            { value: "now", label: "Dès maintenant" },
            {
              value: "after",
              label:
                one && first.next
                  ? `Après le ${formatDayMonth(first.next.date)}`
                  : "Après le prochain",
            },
          ]}
          onChange={(x) => setAfter(x === "after")}
        />
      ) : null}
      <p className="my-3 text-body-medium">
        {after
          ? formatMoney(tried.reduce((a, r) => a + (r.next?.amount ?? 0), 0)) +
            " restent à payer. "
          : ""}
        Pense à résilier de ton côté.
      </p>
      {error}
      <div className="flex flex-wrap gap-2">
        <Button
          loading={busy}
          onClick={() =>
            save(chart.stop, () => {
              reset();
              expand(null);
            })
          }
        >
          Arrêter {one ? first.line.name : `ces ${tried.length}`}
        </Button>
        <Button variant="text" onClick={reset}>
          {one ? "Le garder" : "Tout garder"}
        </Button>
      </div>
    </div>
  ) : null;
  function section(title: string, rows: Renewal[], total?: number) {
    return rows.length ? (
      <section className="mb-7">
        <div className="mb-3 flex flex-wrap items-baseline justify-between">
          <h2 className="plan-heading">{title}</h2>
          {total !== undefined ? (
            <strong className="num-pencil">{formatMoney(total)}</strong>
          ) : null}
        </div>
        {rows.map((r) => {
          const { line: l } = r;
          const active = open === l.id;
          const testing = ids.includes(l.id);
          const yearly = l.frequency === "yearly";
          return (
            <div
              key={l.id}
              className={cx("mb-2 rounded-small", active && "bg-slip")}
            >
              <button
                type="button"
                className={cx(
                  "obj-bar flex min-h-12 w-full flex-wrap items-center gap-x-2 px-3 py-1 text-start",
                  testing && "outline-1 outline-pencil",
                )}
                style={groupVars("lilas")}
                data-track={!testing || undefined}
                aria-expanded={active}
                onClick={() => expand(active ? null : l.id)}
              >
                {!testing ? (
                  <span
                    className="obj-level opacity-80"
                    style={{ inlineSize: percent(r.barCost / max) }}
                  />
                ) : null}
                <Icon name={iconOf(r.icon)} size={20} />
                <span className="flex min-w-0 flex-1 basis-22 flex-wrap items-baseline gap-x-2">
                  <strong>{l.name}</strong>
                  <time
                    className="text-body-medium text-pencil"
                    dateTime={r.next?.date}
                  >
                    {r.date}
                  </time>
                </span>
                <span className={cx("ms-auto", testing && "line-through")}>
                  <strong className="num-pencil">
                    {formatMoney(r.next?.amount ?? l.amount)}
                  </strong>
                  <small>{r.frequency}</small>
                  {testing ? (
                    <span className="sr-only">mis de côté</span>
                  ) : null}
                </span>
              </button>
              <Reveal open={active}>
                <p>
                  <strong className="text-amount-title">
                    {formatMoney(
                      yearly ? Math.round(l.amount / 12) : r.perYear,
                    )}
                  </strong>{" "}
                  {yearly ? "par mois en moyenne" : "par an"}
                </p>
                {r.since ? (
                  <p>
                    {formatMoney(r.paid)} payés depuis{" "}
                    {formatMonth(monthOf(r.since), "long")}
                  </p>
                ) : null}
                {r.previous ? (
                  <p>Ancien prix · {formatMoney(r.previous)}</p>
                ) : null}
                {yearly && !r.final ? (
                  <label className="flex min-h-12 flex-wrap items-center justify-between">
                    Me prévenir
                    <select
                      className="min-h-12 max-w-full"
                      value={l.renewalReminder ?? ""}
                      disabled={busy}
                      onChange={(e) =>
                        save({
                          kind: "remind",
                          id: l.id,
                          value:
                            renewalChoices.find(
                              (c) => c.value === e.target.value,
                            )?.value ?? null,
                        })
                      }
                    >
                      {renewalChoices.map((c) => (
                        <option key={c.label} value={c.value ?? ""}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-1">
                  {r.final ? (
                    <Button
                      variant="tonal"
                      size="object"
                      onClick={() => save({ kind: "resume", id: l.id })}
                    >
                      Le garder
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant="tonal"
                        size="object"
                        aria-pressed={testing}
                        onClick={() => {
                          tryIds(
                            testing
                              ? ids.filter((x) => x !== l.id)
                              : [...ids, l.id],
                          );
                          select(null);
                          setAfter(false);
                          expand(null);
                        }}
                      >
                        {testing ? "Le garder" : "Tester sans"}
                      </Button>
                      <Button
                        variant="text"
                        size="object"
                        onClick={() => edit(l.id)}
                      >
                        Autre prix
                      </Button>
                    </>
                  )}
                  <Button
                    variant="text"
                    size="object"
                    href={`/plan?line=${l.id}&source=subscriptions`}
                  >
                    Modifier
                  </Button>
                </div>
              </Reveal>
            </div>
          );
        })}
      </section>
    ) : null;
  }
  const stopped = v.stopped.length ? (
    <section className="order-last mt-5">
      <h2 className="plan-heading">Arrêtés</h2>
      {v.stopped.map((r) => (
        <div
          className="mt-3 flex items-center justify-between gap-2"
          key={r.line.id}
        >
          <div>
            <strong>{r.line.name}</strong>
            <p className="text-body-medium">{formatMoney(r.perYear)} par an</p>
          </div>
          <Button
            variant="text"
            onClick={() => save({ kind: "resume", id: r.line.id })}
          >
            Reprendre
          </Button>
        </div>
      ))}
    </section>
  ) : null;
  return (
    <div className={cx(pageWidth, first && "max-medium:pb-[62dvh]")}>
      <ForecastHeader
        title="Abonnements"
        action="Nouveau"
        onClick={
          v.rows.length || v.stopped.length ? () => edit("new") : undefined
        }
      />
      {!first && error}
      <div className="grid items-start gap-y-7 expanded:grid-cols-2 expanded:gap-x-[6%]">
        <div className="contents expanded:flex expanded:min-w-0 expanded:flex-col expanded:gap-4">
          {v.rows.length ? (
            <ForecastPocket
              chart={chart}
              index={selected}
              onRead={select}
              animate={!!first}
              slips={
                changed?.corrected ? (
                  <div className="obj-slip mx-2 flex flex-wrap items-center justify-between">
                    <div>
                      <strong>
                        {changed.line.name} a{" "}
                        {changed.corrected.amount > changed.line.amount
                          ? "augmenté"
                          : "baissé"}
                      </strong>
                      <p>
                        {formatMoney(changed.corrected.amount)} le{" "}
                        {longDay(changed.corrected.date)}
                      </p>
                    </div>
                    <Button
                      size="object"
                      variant="tonal"
                      onClick={() =>
                        changed.corrected &&
                        save({
                          kind: "price",
                          id: changed.line.id,
                          from: changed.line.amount,
                          amount: changed.corrected.amount,
                        })
                      }
                    >
                      Mettre à jour
                    </Button>
                  </div>
                ) : null
              }
            />
          ) : (
            <div>
              <p className="mb-4">
                Aucun abonnement{v.stopped.length ? " en cours" : ""}.
              </p>
              {!v.stopped.length ? (
                <Button onClick={() => edit("new")}>
                  Ajouter un abonnement
                </Button>
              ) : null}
            </div>
          )}
          {tray}
          {stopped}
        </div>
        <div>
          {section(`D’ici au ${longDay(v.end)}`, soon, due)}
          {section("Plus tard", later)}
        </div>
      </div>
      {sheet ? (
        <SubscriptionForm view={v} target={sheet} close={() => edit(null)} />
      ) : null}
    </div>
  );
}

function SubscriptionForm({
  view,
  target,
  close,
}: {
  view: Renewals;
  target: Id | "new";
  close: () => void;
}) {
  const row = view.rows.find((r) => r.line.id === target && !r.final);
  const [from] = useState(row?.line.amount ?? 0);
  const { raw, onRaw, onKey } = useSheetAmount(
    row ? rawFromCents(row.line.amount) : "",
  );
  const amount = rawCents(raw) ?? 0;
  const [name, setName] = useState("");
  const [yearly, annual] = useState(false);
  const [month, setMonth] = useState(Number(view.today.slice(5, 7)));
  const [day, setDay] = useState(15);
  const { save, busy, error } = useFutureSave();
  const matches = matchingBills(view, name);
  const delta = row
    ? (amount - row.line.amount) * (row.perYear / row.line.amount)
    : 0;
  return (
    <ObjectSheet
      open
      title={
        target === "new"
          ? "Nouvel abonnement"
          : `Autre prix · ${row?.line.name ?? ""}`
      }
      onClose={close}
    >
      <div className="grid gap-3 tabular">
        <AmountEntry raw={raw} onRaw={onRaw} />
        {row ? (
          <>
            <p aria-live="polite">
              {!amount
                ? ""
                : delta
                  ? (row.next
                      ? `Dès le ${formatDayMonth(row.next.date)}, `
                      : "") +
                    formatMoney(Math.abs(delta)) +
                    " de " +
                    (delta > 0 ? "plus" : "moins") +
                    " par an"
                  : "Le prix actuel"}
            </p>
            <Button
              loading={busy}
              disabled={!amount || !delta}
              onClick={() =>
                save({ kind: "price", id: row.line.id, from, amount }, close)
              }
            >
              Changer le prix
            </Button>
          </>
        ) : target === "new" ? (
          <>
            <label className="flex items-center border-y border-divider">
              Nom
              <input
                className="min-h-12 min-w-0 flex-1 px-4"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            {matches.map((l) => (
              <div key={l.id}>
                <p>
                  Déjà dans ton plan · {l.name}, {formatMoney(l.amount)} le{" "}
                  {l.dueDay}
                </p>
                <Button
                  variant="tonal"
                  disabled={busy}
                  onClick={() => save({ kind: "attach", id: l.id }, close)}
                >
                  L’ajouter ici
                </Button>
              </div>
            ))}
            <SegmentedButtons
              plain
              label="Fréquence"
              value={yearly ? "year" : "month"}
              onChange={(x) => annual(x === "year")}
              options={[
                { value: "month", label: "Tous les mois" },
                { value: "year", label: "Tous les ans" },
              ]}
            />
            <div className="flex items-center justify-between">
              <label>
                Le{" "}
                <select
                  className="min-h-12 px-4"
                  value={day}
                  onChange={(e) => setDay(Number(e.target.value))}
                >
                  {Array.from({ length: 31 }, (_, i) => (
                    <option key={String(i + 1)}>{i + 1}</option>
                  ))}
                </select>
              </label>
              {yearly ? (
                <select
                  aria-label="Mois"
                  className="min-h-12"
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                >
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={String(i + 1)} value={i + 1}>
                      {monthName(i + 1, "long")}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
            <Button
              loading={busy}
              disabled={!amount || !name.trim()}
              onClick={() =>
                save(
                  {
                    kind: "new",
                    name,
                    day,
                    amount,
                    annualMonth: yearly ? month : null,
                  },
                  close,
                )
              }
            >
              {matches.length ? "Créer un autre abonnement" : "Ajouter au plan"}
            </Button>
          </>
        ) : (
          <p>Abonnement indisponible.</p>
        )}
        {error}
        <SheetKeypad onKey={onKey} />
      </div>
    </ObjectSheet>
  );
}
