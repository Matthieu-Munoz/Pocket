"use client";

import {
  accountBreakdown,
  accountsBreakdown,
  breakdownRows,
  type DueItem,
  dueSkippedMessage,
  dueValidatedMessage,
  FIRST_MONTH_COPY,
  HOME_COPY,
  heroView,
  type Id,
  type Line,
  lineProgressView,
  type MonthKey,
  mayHaveLanded,
  unplannedView,
  upcomingView,
} from "@pocket/shared";
import Link from "next/link";
import { useEffect, useReducer, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { lineActivityHref, unplannedActivityHref } from "@/ui/activity/links";
import { RowAvatarView } from "@/ui/activity/row-avatar";
import { HomeHeader } from "@/ui/bars/month-header";
import { closeHeroLink } from "@/ui/close/close-view";
import { useRun } from "@/ui/plan/local-data";
import { OverrideDialog } from "@/ui/plan/overrides-section";
import { EmptyState } from "@/ui/pocket/empty-state";
import { ownChangeNow, useOwnApi } from "@/ui/pocket/own-change";
import { Button } from "@/ui/system/button";
import { CrossFade } from "@/ui/system/cross-fade";
import { Dialog } from "@/ui/system/dialog";
import { IconButton } from "@/ui/system/icon-button";
import type { MenuItem } from "@/ui/system/menu";
import { useSnackbar } from "@/ui/system/snackbar";
import { BreakdownRows } from "./breakdown";
import { type ForecastDetail, HeroCard } from "./hero-card";
import { HomeBanner } from "./home-banner";
import { HERO_MOVE, type HomeMonth } from "./home-data";
import { HomeLineRow, ROW_TARGET } from "./home-line-row";
import { HomePages } from "./home-pages";
import {
  heroContributorHref,
  heroVoice,
  heroVoiceStart,
  homeHref,
  planLineHref,
  upcomingItems,
  upcomingPot,
  validateCorrection,
} from "./home-view";
import { useMoveMoney } from "./move-dialog";
import { takeRestarted } from "./restarted";
import { restoreOverrides } from "./undo";
import { UpcomingRow } from "./upcoming-row";
import {
  type ValidateBody,
  ValidateDialog,
  type ValidateTarget,
} from "./validate-dialog";

/** Section titles: `titleMedium`, h2 (home.md § Accessibility). */
function SectionTitle({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} className="px-0 pb-2 text-title-medium text-on-surface">
      {children}
    </h2>
  );
}

/** _Hors plan_, the last row of _Dépenses au fil du mois_: it is spending, and it counts in the hero (audit M3). */
export function UnplannedRow({
  view,
  href,
}: {
  view: ReturnType<typeof unplannedView>;
  href: string;
}) {
  return (
    <li className="relative flex items-center gap-4 rounded-small px-4 py-3 max-[18.75rem]:flex-wrap max-[18.75rem]:gap-y-0">
      <Link href={href} aria-label={view.spoken} className={ROW_TARGET} />
      <RowAvatarView avatar={{ kind: "unplanned" }} size="row" />
      {/* A phone at 200 %: the amount under the words, on their edge. */}
      <span
        aria-hidden
        className="flex min-w-0 flex-1 flex-col max-[18.75rem]:basis-[calc(100%-3.5rem)]"
      >
        <span className="text-body-large text-on-surface">{view.label}</span>
        <span className="text-body-medium text-on-surface-variant">
          {view.meta}
        </span>
      </span>
      <span
        aria-hidden
        className="text-amount-body num-ink text-ink whitespace-nowrap max-[18.75rem]:ms-14"
      >
        <CrossFade text={view.amount} />
      </span>
    </li>
  );
}

/**
 * Home on the web (home.md § Web layout): the month header (bars spec) as the page
 * header, the hero card, _Dépenses au fil du mois_ closed by _Hors plan_ (audit
 * M3); _À venir ce mois-ci_ in the side pane from 1100px, under the main
 * column below.
 * Validate, skip and move money end with a snackbar offering _Annuler_.
 */
export function HomeScreen({ data }: { data: HomeMonth }) {
  const { summary, monthKind: kind, info, current, today } = data;
  const month = info.month;
  // Writes go to the browser's store; the bundle above re-reads it.
  const api = useOwnApi();
  const run = useRun();
  const snackbar = useSnackbar();
  const [validating, setValidating] = useState<ValidateTarget | null>(null);
  // Validated rows, by line and month: Next keeps this state across `?month=`,
  // so a line's row in another month must not read as validated.
  const [confirmed, setConfirmed] = useState<ReadonlySet<string>>(new Set());
  const dueKey = (item: DueItem) => `${item.lineId}-${item.month}`;

  const lineOf = (id: Id) => data.lines.find((l) => l.id === id);
  const groupOf = (groupId: Id | undefined) =>
    data.groups.find((g) => g.id === groupId);
  const provisions = new Set(data.provisions);
  // The lines' names: a negative current month names its biggest
  // contributor (`summary.lines` and `summary.unplanned` come with it, M1).
  const lineHref = (line: Line, of: MonthKey) =>
    lineActivityHref(line.id as Id, of);
  const { forecast, accountPages } = data;
  const hero =
    forecast?.hero ??
    heroView({
      ...summary,
      kind,
      pots: data.pots,
      lineNames: data.lines,
    });
  const named = hero.contributor?.target;
  const namedLine =
    named && named !== "unplanned" ? lineOf(named as Id) : undefined;
  const contributorHref = namedLine
    ? lineHref(namedLine, month)
    : named
      ? heroContributorHref(named, month)
      : null;
  // A planned purchase can leave the forecast unchanged and still reduce
  // today's available amount. Include the pace in the live announcement.
  const spoken =
    forecast && hero.summary
      ? `${hero.spoken} ${hero.summary.spoken}`
      : hero.spoken;
  const [voice, hear] = useReducer(heroVoice, heroVoiceStart(month, spoken));
  // Before each write: the store's new figures may land before the write's
  // promise settles. A refused write takes it back (`unchanged`).
  const changed = () => hear({ kind: "changed" });
  const unchanged = () => hear({ kind: "answered" });
  useEffect(() => {
    if (ownChangeNow()) hear({ kind: "changed" });
    hear({ kind: "shown", month, text: spoken });
  }, [month, spoken]);
  // Each server answer (a new `summary`), after `shown` above has seen it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: fires per answer
  useEffect(() => {
    hear({ kind: "answered" });
  }, [summary]);

  const move = useMoveMoney({
    month,
    kind,
    lines: data.lines.map((l) => ({
      id: l.id as Id,
      name: l.name,
      provision: provisions.has(l.id as Id),
    })),
    onChanged: changed,
    onUnchanged: unchanged,
  });
  const openMove = (key: string) => {
    const offer = data.moves[key];
    if (!offer) return;
    const target = offer.target ? lineOf(offer.target) : undefined;
    move.open({
      target: target ? { id: target.id as Id, name: target.name } : null,
      month: offer.month,
      kind: offer.target ? data.lineKinds[offer.target] : kind,
      over: offer.over,
      sources: offer.sources,
    });
  };

  const breakdown =
    forecast?.breakdown ??
    (kind === "pastOpen"
      ? breakdownRows(summary.figures, month, { kind, rules: data.rules })
      : null);
  const [detail, setDetail] = useState<
    ForecastDetail | "accounts" | { accountId: Id } | null
  >(null);
  const [override, setOverride] = useState<{
    line: Line;
    month: MonthKey;
  } | null>(null);
  // The forecast follows the budget month, even if a line below it has
  // already switched to its account's next month. Include any rollover in
  // the editor's comparison, as Plan does.
  const progress =
    override &&
    (summary.monthLines ?? summary.lines).find(
      (row) => row.lineId === override.line.id && row.month === override.month,
    );
  const account =
    detail && typeof detail === "object"
      ? accountPages?.pages.find((a) => a.id === detail.accountId)
      : null;
  const detailView = account
    ? accountBreakdown(account)
    : detail === "accounts" && accountPages
      ? accountsBreakdown(accountPages)
      : detail === "pace"
        ? forecast?.pace
        : detail === "figure" || detail === "adjust"
          ? forecast?.breakdown
          : null;
  const closeDetail = () => setDetail(null);
  const upcoming = kind === "closed" ? [] : upcomingItems(summary.due);
  const unplanned = unplannedView(summary.unplanned);

  // ---- validate and skip ----

  const validate = async (item: DueItem, body: ValidateBody) => {
    const line = lineOf(item.lineId as Id);
    changed();
    const validated = await api
      .dueValidate({
        body: {
          lineId: item.lineId,
          month: item.month,
          amount: body.amount,
          date: body.date as DueItem["dueDate"],
          accountId: body.accountId,
          // One id per _Valider_ form: a retry after a lost answer gets the
          // transaction the first call made, not a second one.
          transactionId: body.transactionId,
        },
      })
      .catch((error: unknown) => {
        if (!mayHaveLanded(error)) unchanged();
        throw error;
      });
    // A retry may find the first try's row: rewrite it with the form's
    // values if the user changed them in between (wave 3c decision).
    const correction = validateCorrection(validated.transaction, body);
    const { transaction } = correction
      ? await api.transactionsUpsert({
          params: { id: validated.transaction.id },
          body: correction,
        })
      : validated;
    setValidating(null);
    setConfirmed((s) => new Set(s).add(dueKey(item)));
    snackbar.show(dueValidatedMessage(line?.name ?? "", transaction.amount), {
      label: HOME_COPY.undo,
      onAction: () => {
        changed();
        void api.transactionsDelete({ params: { id: transaction.id } }).then(
          () => {
            setConfirmed((s) => {
              const next = new Set(s);
              next.delete(dueKey(item));
              return next;
            });
          },
          (error) => {
            unchanged();
            snackbar.show(apiErrorMessage(error));
          },
        );
      },
    });
  };

  const skip = async (item: DueItem) => {
    const line = lineOf(item.lineId as Id);
    changed();
    try {
      const { previous } = await api.dueSkip({
        body: { lineId: item.lineId, month: item.month },
      });
      snackbar.show(dueSkippedMessage(line?.name ?? ""), {
        label: HOME_COPY.undo,
        onAction: () => {
          changed();
          void restoreOverrides(api, [
            { lineId: item.lineId, month: item.month, amount: previous },
          ]).catch((error) => {
            unchanged();
            snackbar.show(apiErrorMessage(error));
          });
        },
      });
    } catch (error) {
      // The skip may have landed with its leader tab gone: the row leaves
      // with the store's next change, so the hero still speaks it then.
      if (!mayHaveLanded(error)) unchanged();
      snackbar.show(apiErrorMessage(error));
    }
  };

  // The restart confirmed on its step, said here with _Annuler_ (owner round
  // 4, design §1.5): undone, the month has its old figure back.
  const undoRestart = async () => {
    changed();
    try {
      await run({ type: "month.undoRestart" });
    } catch (error) {
      if (!mayHaveLanded(error)) unchanged();
      snackbar.show(apiErrorMessage(error));
    }
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as Home opens
  useEffect(() => {
    if (!takeRestarted()) return;
    snackbar.show(FIRST_MONTH_COPY.restarted, {
      label: FIRST_MONTH_COPY.undo,
      onAction: () => void undoRestart(),
    });
  }, []);

  const openValidate = (item: DueItem) => {
    const line = lineOf(item.lineId as Id);
    if (!line) return;
    const view = upcomingView(item, line, today);
    setValidating({
      item,
      line: {
        id: line.id as Id,
        name: line.name,
        defaultAccountId: (line.defaultAccountId ?? null) as Id | null,
      },
      title: view.validateSpoken,
      // A pot-paid bill: the server pays it from the line's pot.
      pot: data.pots.find((p) => p.id === line.paidFromPotId) ?? null,
    });
  };

  // ---- render ----

  const linesId = "home-lines";
  const upcomingId = "home-upcoming";

  return (
    <div className="mx-auto w-full px-4 medium:max-w-160 medium:pb-24 medium:px-6 expanded:px-8 min-[68.75rem]:max-w-none">
      {/* No `lateChange`: Home says _Modifié après clôture_ once, in the
          hero's status line (wave 3c); Plan and Activity keep the note. */}
      <HomeHeader
        nav={{
          month,
          current,
          today,
          rules: data.rules,
          min: data.months[0]?.month ?? month,
          max: data.months.at(-1)?.month ?? month,
          closed: info.status === "closed",
          closedMonths: data.months
            .filter((m) => m.status === "closed")
            .map((m) => m.month),
          hrefFor: (m) => homeHref(m, current),
        }}
        actions={
          <IconButton
            icon="settings"
            label="Réglages"
            href="/settings"
            className="medium:hidden"
          />
        }
      />

      <HomeBanner
        restart={data.restart}
        pending={data.pendingTransfers}
        pots={data.pots}
        monthToClose={data.monthToClose}
        checkIn={summary.checkIn}
        one={data.pendingOne}
        today={data.today}
      />

      <div className="mt-2 flex flex-col gap-8 medium:mt-0 min-[68.75rem]:grid min-[68.75rem]:grid-cols-[minmax(0,40rem)_22.5rem] min-[68.75rem]:items-start large:grid-cols-[minmax(0,40rem)_25rem]">
        <div className="@container/main flex min-w-0 flex-col gap-8">
          <div className="flex flex-col gap-3">
            <HeroCard
              view={hero}
              forecast={forecast}
              breakdown={breakdown}
              month={month}
              announcement={voice.said}
              answer={summary}
              onDetail={setDetail}
              onMove={() => openMove(HERO_MOVE)}
              link={closeHeroLink(kind, month, data.monthOver)}
              aheadLink={kind === "future"}
              contributorHref={contributorHref}
            />
            {accountPages ? (
              <HomePages
                pages={accountPages.pages}
                onOpen={(accountId) => setDetail({ accountId })}
                onRecap={() => setDetail("accounts")}
              />
            ) : null}
          </div>

          <section aria-labelledby={linesId}>
            <SectionTitle id={linesId}>{HOME_COPY.sections.lines}</SectionTitle>
            {summary.lines.length > 0 || unplanned.visible ? (
              <ul className="-mx-4 flex flex-col gap-2">
                {summary.lines.map((progress) => {
                  const line = lineOf(progress.lineId as Id);
                  if (!line) return null;
                  const view = lineProgressView(progress, line, {
                    kind: data.lineKinds[progress.lineId as Id] ?? kind,
                    month: progress.month,
                    shown: month,
                  });
                  return (
                    <HomeLineRow
                      key={progress.lineId}
                      line={line}
                      group={groupOf(line.groupId as Id)}
                      view={view}
                      month={progress.month}
                      href={lineHref(line, progress.month)}
                      onMove={
                        view.move !== null && data.moves[progress.lineId]
                          ? () => openMove(progress.lineId)
                          : null
                      }
                    />
                  );
                })}
                {unplanned.visible ? (
                  <UnplannedRow
                    view={unplanned}
                    href={unplannedActivityHref(month)}
                  />
                ) : null}
              </ul>
            ) : null}
            {summary.lines.length > 0 ? null : (
              <EmptyState
                variant="section"
                title={HOME_COPY.noLines}
                action={
                  <Button
                    variant="text"
                    icon="add"
                    href="/plan?line=new"
                    className="-ms-3"
                  >
                    {HOME_COPY.addLine}
                  </Button>
                }
              />
            )}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-8">
          {kind === "closed" ? null : (
            <section aria-labelledby={upcomingId}>
              <SectionTitle id={upcomingId}>
                {HOME_COPY.sections.upcoming}
              </SectionTitle>
              {upcoming.length > 0 ? (
                <ul className="-mx-4 flex flex-col">
                  {upcoming.map((item) => {
                    const line = lineOf(item.lineId as Id);
                    if (!line) return null;
                    const view = upcomingView(item, line, today, month);
                    const editHref = planLineHref(
                      line.id as Id,
                      item.month,
                      current,
                    );
                    const menu: MenuItem[] = [
                      ...(view.validate && kind !== "future"
                        ? [
                            {
                              label: HOME_COPY.validate,
                              icon: "check" as const,
                              onSelect: () => openValidate(item),
                            },
                          ]
                        : []),
                      {
                        label: HOME_COPY.skip,
                        icon: "event_busy",
                        onSelect: () => void skip(item),
                      },
                      {
                        label: HOME_COPY.editLine,
                        icon: "edit",
                        href: editHref,
                      },
                    ];
                    return (
                      <UpcomingRow
                        key={`${item.lineId}-${item.month}`}
                        line={line}
                        group={groupOf(line.groupId as Id)}
                        view={view}
                        pot={upcomingPot(line, data.pots)}
                        href={editHref}
                        showValidate={kind !== "future"}
                        confirmed={confirmed.has(dueKey(item))}
                        anchor={`--due${item.lineId.replace(/-/g, "")}`}
                        onValidate={() => openValidate(item)}
                        menu={menu}
                      />
                    );
                  })}
                </ul>
              ) : (
                <p className="text-body-medium text-on-surface-variant">
                  {HOME_COPY.nothingDue}
                </p>
              )}
            </section>
          )}
        </div>
      </div>

      <Dialog
        open={Boolean(detailView)}
        title={detailView?.title ?? ""}
        onClose={closeDetail}
        actions={
          <Button variant="text" onClick={closeDetail}>
            Fermer
          </Button>
        }
      >
        {detailView ? (
          <BreakdownRows
            view={detailView}
            month={month}
            adjust={detail === "adjust"}
            onOverride={(lineId, month) => {
              const line = lineOf(lineId);
              if (line) setOverride({ line, month });
            }}
          />
        ) : null}
      </Dialog>
      {override ? (
        <OverrideDialog
          open
          fixed
          line={override.line}
          month={override.month}
          current={current}
          plannedIn={progress ? () => progress.planned : undefined}
          carriedIn={progress ? () => progress.carried : undefined}
          rules={data.rules}
          onClose={() => setOverride(null)}
          onSave={async (month, amount) => {
            changed();
            try {
              await api.lineOverridesPut({
                params: { id: override.line.id, month },
                body: { amount },
              });
              setOverride(null);
              closeDetail();
            } catch (error) {
              if (!mayHaveLanded(error)) unchanged();
              throw error;
            }
          }}
        />
      ) : null}
      <ValidateDialog
        target={validating}
        today={today}
        rules={data.rules}
        accounts={data.accounts}
        defaultAccountId={data.defaultAccountId}
        onClose={() => setValidating(null)}
        onValidate={(body) =>
          validating ? validate(validating.item, body) : Promise.resolve()
        }
      />
      {move.dialog}
    </div>
  );
}

/**
 * Home before setup is done (home.md § States, Empty, before setup): no Add
 * button while it shows (`data-no-add`, globals.css).
 */
export function HomeBeforeSetup({
  resume,
  href,
}: {
  resume: boolean;
  href: string;
}) {
  return (
    <div
      data-no-add=""
      className="mx-auto w-full px-4 pt-10 medium:max-w-160 medium:px-6"
    >
      <h1 className="sr-only">Accueil</h1>
      <EmptyState
        icon="edit_note"
        title={HOME_COPY.emptyTitle}
        action={
          <Button variant="primary" href={href}>
            {resume ? HOME_COPY.resume : HOME_COPY.start}
          </Button>
        }
      />
    </div>
  );
}
