"use client";
import {
  capitalize,
  formatDayMonth,
  formatMoney,
  formatMonth,
  lookout,
  type MonthKey,
  monthDetails,
  monthWord,
  type Outlook,
  type OutlookRow,
  ofMonth,
  outlook,
  projectionText,
  projectLimit,
  projectOptions,
  timelineLabel,
} from "@pocket/shared";
import { useCallback, useEffect, useState } from "react";
import { rawCents } from "@/ui/add/amount";
import { useMonthsBundle, useToday } from "@/ui/close/months-store";
import { AmountEntry } from "@/ui/objects/amount-entry";
import { groupVars, iconOf, percent } from "@/ui/objects/look";
import { ObjectSheet } from "@/ui/objects/sheet";
import { SheetKeypad, useSheetAmount } from "@/ui/objects/sheet-keypad";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { NoPlan } from "./ahead-page";
import {
  ForecastHeader,
  ForecastPocket,
  pageWidth,
  Reader,
  Reveal,
  useFutureSave,
} from "./forecast";

export function ComingContent() {
  const today = useToday();
  const view = useMonthsBundle((s) => outlook(s, today), [today]);
  const [sheet, show] = useState<"project" | "spread" | null>(null);
  return (
    <div className={pageWidth}>
      <ForecastHeader
        title="À venir"
        action="Projet"
        onClick={view?.kind === "plan" ? () => show("project") : undefined}
      />
      {!view ? (
        <div data-skeleton="" role="status">
          Chargement…
          {Array.from({ length: 12 }, (_, i) => (
            <div
              key={String(i)}
              className="mb-2 h-12 rounded-small bg-surface-container-high"
            />
          ))}
        </div>
      ) : view.kind === "empty" ? (
        <NoPlan />
      ) : (
        <>
          <Year view={view} spread={() => show("spread")} />
          {sheet && (
            <Project
              view={view}
              spread={sheet === "spread"}
              close={() => show(null)}
            />
          )}
        </>
      )}
    </div>
  );
}
function Year({ view, spread }: { view: Outlook; spread: () => void }) {
  const [index, select] = useState<number | null>(null);
  const [open, setOpen] = useState<MonthKey | null>(null);
  const [hash, setHash] = useState("");
  const projection = view.projections.find((p) => p.hash === hash);
  const [lineMonth, read] = useState(view.timeline.current);
  const { months, tight, short } = view;
  const max = Math.max(1, ...months.map((m) => m.margin));
  const changes = months.flatMap((m) => m.tickets);
  const reveal = useCallback((month: MonthKey) => {
    setOpen(month);
    const row = document.getElementById(`month-${month}`);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "center" });
  }, []);
  useEffect(() => {
    const follow = () => {
      setHash(location.hash);
      if (location.hash === "#lines")
        document.getElementById("lines")?.scrollIntoView();
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  // Refreshes of the local store must not reopen January or steal focus.
  useEffect(() => {
    if (projection?.id) reveal(view.from);
  }, [projection?.id, view.from, reveal]);
  return (
    <div className="grid items-start gap-y-7 expanded:grid-cols-2 expanded:gap-x-[6%]">
      <ForecastPocket
        chart={lookout(view, index)}
        index={index}
        onRead={(i) => {
          select(i);
          read(view.timeline.current + (i ?? 0));
        }}
        slips={
          short ? (
            <div className="obj-slip mx-2 flex items-center justify-between gap-2">
              <div>
                <strong>
                  {capitalize(monthWord(short.month))} est trop juste
                </strong>
                <p>Il manque {formatMoney(-short.margin)}</p>
              </div>
              <Button
                variant="tonal"
                size="object"
                onClick={() => (view.spread ? spread() : reveal(short.month))}
              >
                {view.spread ? "Préparer" : "Voir"}
              </Button>
            </div>
          ) : null
        }
      />
      <div className="contents expanded:col-start-2 expanded:row-start-1 expanded:row-span-2 expanded:flex expanded:min-w-0 expanded:flex-col expanded:gap-7">
        {changes.length > 0 ? (
          <section className="min-w-0">
            <h2 className="plan-heading mb-3">Ce qui change</h2>
            <div className="flex gap-2 overflow-x-auto p-1 expanded:grid expanded:grid-cols-2">
              {changes.map((t) => {
                const [day, word] = formatDayMonth(t.date).split(" ");
                return (
                  <button
                    type="button"
                    key={t.line.id + t.month}
                    className="obj-ticket flex shrink-0 flex-col text-start expanded:w-full"
                    style={groupVars(t.color)}
                    onClick={() => reveal(t.month)}
                  >
                    <span className="obj-stub flex w-full items-center gap-1 px-3">
                      <strong className="text-amount-ticket-date">{day}</strong>
                      {word}
                      <Icon
                        name={iconOf(t.icon)}
                        className="ms-auto"
                        size={20}
                      />
                    </span>
                    <span className="flex flex-1 flex-col p-3 text-object-label-loose">
                      <span className="flex-1">{t.line.name}</span>
                      <strong className="num-pencil text-amount-ticket">
                        {formatMoney(t.amount)}
                      </strong>
                      <small>{t.reason}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}
        <Timeline timeline={view.timeline} index={lineMonth} read={read} />
      </div>
      <section className="expanded:col-start-1 expanded:row-start-2">
        <div className="mb-3 flex flex-wrap items-baseline justify-between">
          <h2 className="plan-heading">Mois après mois</h2>
          {tight.margin >= 0 ? (
            <span className="text-body-medium text-pencil">
              le plus serré : {monthWord(tight.month)}
            </span>
          ) : null}
        </div>
        {months.map((m) => {
          const active = m.month === open;
          const projected = projection && projectionText(m, projection);
          return (
            <div
              key={m.month}
              className={cx("mb-2 rounded-small", active && "bg-slip")}
            >
              <button
                type="button"
                id={`month-${m.month}`}
                aria-expanded={active}
                onClick={() => setOpen(active ? null : m.month)}
                className={cx(
                  "obj-bar flex min-h-12 w-full flex-wrap items-center gap-x-2 bg-primary/8 px-3 py-1 text-start",
                  active && "outline-2 outline-primary",
                )}
              >
                {m.margin < 0 ? (
                  <span className="obj-hatch" data-whole />
                ) : (
                  <span
                    className="obj-level bg-primary/18"
                    style={{ inlineSize: percent(m.margin / max) }}
                  />
                )}
                <span className="font-semibold">
                  {capitalize(monthWord(m.month))}
                </span>
                <span className="min-w-0 flex-1 basis-14 text-object-detail">
                  {m.margin < 0
                    ? "Il manque"
                    : m.tickets.map((t) => t.description).join(", ")}
                </span>
                <strong className="num-pencil ms-auto">
                  {formatMoney(Math.abs(m.margin))}
                </strong>
              </button>
              <Reveal open={active}>
                {monthDetails(m).map((r) => (
                  <p
                    className="flex flex-wrap justify-between border-b border-divider py-2"
                    key={r.label}
                  >
                    {r.label}
                    <span className="num-pencil">{r.value}</span>
                  </p>
                ))}
                {projected && <p className="my-2 font-semibold">{projected}</p>}
                {m.notes.map((n) => (
                  <p key={n}>{n}</p>
                ))}
                <p className="my-3 text-body-medium">
                  À la fin du mois · <b>{formatMoney(m.aside)}</b> de côté,{" "}
                  <b>{formatMoney(m.debt)}</b> à rembourser.
                </p>
                <Button
                  variant="tonal"
                  size="object"
                  href={`/plan?month=${m.month}`}
                >
                  Ouvrir le plan {ofMonth(m.month)}
                </Button>
              </Reveal>
            </div>
          );
        })}
      </section>
    </div>
  );
}
function Timeline({
  timeline: t,
  index,
  read,
}: {
  timeline: Outlook["timeline"];
  index: number;
  read: (i: number) => void;
}) {
  const [expanded, toggle] = useState<string[]>([]);
  const month = t.months[index] ?? t.now;
  const label = timelineLabel(month, t.now);
  const rows = t.rows.flatMap((r) =>
    expanded.includes(r.id) ? [r, ...(r.children ?? [])] : [r],
  );
  function name(r: OutlookRow) {
    const content = (
      <>
        <Icon name={iconOf(r.icon)} size={18} />
        <span className="min-w-0">{r.name}</span>
      </>
    );
    return r.children ? (
      <button
        type="button"
        className="flex min-h-12 items-center gap-1 text-start"
        aria-expanded={expanded.includes(r.id)}
        onClick={() =>
          toggle(
            expanded.includes(r.id)
              ? expanded.filter((x) => x !== r.id)
              : [...expanded, r.id],
          )
        }
      >
        {content}
        <Icon
          name={expanded.includes(r.id) ? "expand_less" : "expand_more"}
          size={16}
        />
      </button>
    ) : (
      <span className="flex items-center gap-1">{content}</span>
    );
  }
  return (
    <section id="lines" className="order-last min-w-0 scroll-mt-20">
      <div className="mb-3 flex flex-wrap items-center justify-between">
        <h2 className="plan-heading">Ligne par ligne</h2>
        <b>{label}</b>
      </div>
      <div className="relative">
        {rows.map((r) => {
          const c = r.cells[index];
          const peak = Math.max(
            1,
            ...r.cells.flatMap((p) => [
              Math.abs(p.actual ?? 0),
              p.planned ?? 0,
            ]),
          );
          return (
            <div
              key={r.id}
              className="grid min-h-12 grid-cols-[30%_44%_26%] max-compact-small:grid-cols-2 items-center border-b border-divider text-object-detail"
              style={groupVars(r.color)}
            >
              {name(r)}
              <div
                className="flex h-8 items-end max-compact-small:col-start-2 max-compact-small:row-span-2"
                aria-hidden
              >
                {r.cells.map((p, i) => (
                  <span key={p.month} className="relative mx-px h-full flex-1">
                    {i >= t.current ? (
                      <span
                        className="absolute inset-x-0 bottom-0 bg-(--fill) opacity-40"
                        style={{ height: percent((p.planned ?? 0) / peak) }}
                      />
                    ) : null}
                    {i <= t.current ? (
                      <span
                        className="absolute inset-x-0 bottom-0 bg-(--fill)"
                        style={{
                          height: percent(Math.abs(p.actual ?? 0) / peak),
                        }}
                      />
                    ) : null}
                  </span>
                ))}
              </div>
              <span className="min-w-0 text-end font-semibold tabular max-compact-small:col-start-1 max-compact-small:pb-1 max-compact-small:text-start">
                {index <= t.current && c?.actual != null
                  ? formatMoney(c.actual)
                  : null}
                {index >= t.current &&
                c?.planned != null &&
                c.actual !== c.planned ? (
                  <span className="num-pencil block text-pencil max-narrow:whitespace-normal! max-narrow:wrap-break-word">
                    {index === t.current && c.actual != null ? "sur " : ""}
                    {formatMoney(c.planned)}
                  </span>
                ) : null}
                {c?.actual == null && (index < t.current || c?.planned == null)
                  ? "—"
                  : null}
              </span>
            </div>
          );
        })}
        <Reader
          label="Mois des lignes"
          months={t.months}
          index={index}
          value={label}
          onRead={read}
          clear={index === t.current ? undefined : () => read(t.current)}
          className="absolute! inset-y-0 start-[30%] w-[44%] max-compact-small:start-1/2 max-compact-small:w-1/2"
        >
          <span
            className="absolute inset-y-0 rounded-extra-small border border-primary motion-safe:transition-[left] motion-safe:duration-(--duration-standard-spatial-default)"
            style={{
              left: percent(index / t.months.length),
              width: percent(1 / t.months.length),
            }}
          />
        </Reader>
      </div>
      <div className="ms-[30%] flex w-[44%] max-compact-small:ms-1/2 max-compact-small:w-1/2 flex-wrap justify-between text-label-small text-pencil">
        {[t.months[0], t.months.at(-1)].map((m) =>
          m ? <span key={m}>{formatMonth(m, "short")}</span> : null,
        )}
      </div>
    </section>
  );
}
function Project({
  view,
  spread,
  close,
}: {
  view: Outlook;
  spread: boolean;
  close: () => void;
}) {
  const proposal = spread ? view.spread : null;
  const { raw, onRaw, onKey } = useSheetAmount("");
  const [name, setName] = useState("");
  const [target, setTarget] = useState<MonthKey | null>(null);
  const [account, setAccount] = useState(view.accounts[0]?.id);
  const { save, busy, error } = useFutureSave();
  const amount = proposal?.ticket.amount ?? rawCents(raw) ?? 0;
  const choices = projectOptions(view.months, amount);
  const option =
    proposal?.option ?? choices.find((o) => o.month === target) ?? choices[0];
  const i = choices.findIndex((o) => o.month === option?.month);
  const title = proposal?.ticket.line.name ?? name.trim();
  return (
    <ObjectSheet
      open
      onClose={close}
      title={spread ? `Préparer ${title}` : "Prévoir un projet"}
    >
      <div className="grid gap-3 tabular">
        {!spread ? <AmountEntry raw={raw} onRaw={onRaw} /> : null}
        {option ? (
          <div aria-live="polite">
            {!spread ? (
              <div className="flex items-center">
                <span className="me-auto">
                  {i === 0 ? "Au plus tôt" : "Pour"}
                  <b className="block text-title-large">
                    {formatMonth(option.month, "long")}
                  </b>
                </span>
                <IconButton
                  icon="chevron_left"
                  label="Mois précédent"
                  disabled={i <= 0}
                  onClick={() => setTarget(choices[i - 1]?.month ?? null)}
                />
                <IconButton
                  icon="chevron_right"
                  label="Mois suivant"
                  disabled={i >= choices.length - 1}
                  onClick={() => setTarget(choices[i + 1]?.month ?? null)}
                />
              </div>
            ) : null}
            <strong>{formatMoney(option.monthly)} par mois</strong>{" "}
            {spread && proposal
              ? `de ${monthWord(view.from)} à ${monthWord(proposal.ticket.month)}`
              : `dès ${monthWord(view.from)}`}
            .{" "}
            {spread
              ? `Au lieu de ${formatMoney(amount)} d’un coup.`
              : "Il te restera au moins " +
                formatMoney(option.minimum) +
                " de marge."}
            {spread
              ? option.margins.map((m) => (
                  <p className="flex justify-between py-2" key={m.month}>
                    Marge {ofMonth(m.month)}
                    <i className="num-pencil">{formatMoney(m.margin)}</i>
                  </p>
                ))
              : null}
          </div>
        ) : amount > 0 ? (
          <p role="status">
            Trop pour les douze prochains mois. Tes marges vont jusqu’à{" "}
            {formatMoney(projectLimit(view.months))}.
          </p>
        ) : spread ? (
          "Le plan a changé. Vérifie les montants."
        ) : (
          "Combien ça coûte ?"
        )}
        {!spread ? (
          <label>
            Nom{" "}
            <input
              className="min-h-12 w-2/3 px-3"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Canapé"
            />
          </label>
        ) : null}
        {view.accounts.length ? (
          <label>
            Compte d’épargne{" "}
            <select
              className="min-h-12 max-w-full"
              value={account}
              onChange={(e) =>
                setAccount(
                  view.accounts.find((a) => a.id === e.target.value)?.id ??
                    account,
                )
              }
            >
              {view.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <Button variant="tonal" href="/accounts">
            Ajouter un compte d’épargne
          </Button>
        )}
        {error}
        <Button
          loading={busy}
          disabled={!account || !title || !option || (spread && !proposal)}
          onClick={() =>
            account &&
            option &&
            save(
              {
                kind: "project",
                accountId: account,
                name: title,
                amount,
                month: option.month,
                billId: proposal?.ticket.line.id,
              },
              close,
            )
          }
        >
          {spread ? "Étaler" : "Ajouter au plan"}
        </Button>
        {spread ? (
          <Button variant="text" onClick={close}>
            Plus tard
          </Button>
        ) : (
          <SheetKeypad onKey={onKey} />
        )}
      </div>
    </ObjectSheet>
  );
}
