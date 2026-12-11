"use client";

import {
  breakdownRows,
  type DueItem,
  dueSkippedMessage,
  dueValidatedMessage,
  HOME_COPY,
  heroView,
  type Id,
  lineProgressView,
  mayHaveLanded,
  unplannedView,
  upcomingView,
} from "@pocket/shared";
import { motion } from "@pocket/tokens";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useReducer, useState, useTransition } from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { RowAvatarView } from "@/ui/activity/row-avatar";
import { HomeHeader } from "@/ui/bars/month-header";
import { closeHeroLink } from "@/ui/close/close-view";
import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";
import { IconButton } from "@/ui/system/icon-button";
import type { MenuItem } from "@/ui/system/menu";
import { useSnackbar } from "@/ui/system/snackbar";
import { HeroCard } from "./hero-card";
import { HomeBanner } from "./home-banner";
import { HERO_MOVE, type HomeMonth } from "./home-data";
import { HomeLineRow, ROW_TARGET } from "./home-line-row";
import {
  heroContributorHref,
  heroVoice,
  heroVoiceStart,
  homeHref,
  lineActivityHref,
  planLineHref,
  unplannedActivityHref,
  upcomingItems,
  upcomingPot,
  validateCorrection,
} from "./home-view";
import { useMoveMoney } from "./move-dialog";
import { restoreOverrides } from "./undo";
import { UpcomingRow } from "./upcoming-row";
import {
  type ValidateBody,
  ValidateDialog,
  type ValidateTarget,
} from "./validate-dialog";

/** Ink, then the row collapses (06 § Pencil → ink), then the hero settles. */
const CONFIRM_MS =
  motion.web.effectsDefault.duration +
  motion.webStandard.spatialDefault.duration;

const reducedMotion = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Section titles: `titleMedium`, h2 (home.md § Accessibility). */
function SectionTitle({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} className="px-0 pb-2 text-title-medium text-on-surface">
      {children}
    </h2>
  );
}

/**
 * Home on the web (home.md § Web layout): the month header (bars spec) as the page
 * header, the hero card, _Dépenses courantes_; _À venir ce mois-ci_ and
 * _Hors plan_ in the side pane from 1100px, under the main column below.
 * Validate, skip and move money end with a snackbar offering _Annuler_.
 */
export function HomeScreen({ data }: { data: HomeMonth }) {
  const { summary, monthKind: kind, info, current, today } = data;
  const month = info.month;
  const router = useRouter();
  const snackbar = useSnackbar();
  const [, startTransition] = useTransition();
  const refresh = () => startTransition(() => router.refresh());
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
  const hero = heroView({
    ...summary,
    kind,
    pots: data.pots,
    lineNames: data.lines,
  });
  // The hero's live region: the new figure after the user's own change only.
  const [voice, hear] = useReducer(
    heroVoice,
    heroVoiceStart(month, hero.spoken),
  );
  const changed = () => hear({ kind: "changed" });
  useEffect(() => {
    hear({ kind: "shown", month, text: hero.spoken });
  }, [month, hero.spoken]);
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
  });
  const openMove = (key: string) => {
    const offer = data.moves[key];
    if (!offer) return;
    const target = offer.target ? lineOf(offer.target) : undefined;
    move.open({
      target: target ? { id: target.id as Id, name: target.name } : null,
      over: offer.over,
      sources: offer.sources,
    });
  };

  const breakdown =
    kind === "current" || kind === "pastOpen"
      ? breakdownRows(summary.figures, month, { kind })
      : null;
  const ctx = { kind, month };
  const upcoming = kind === "closed" ? [] : upcomingItems(summary.due);
  const unplanned = unplannedView(summary.unplanned);

  // ---- validate and skip ----

  const validate = async (item: DueItem, body: ValidateBody) => {
    const line = lineOf(item.lineId as Id);
    const validated = await api.dueValidate({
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
    changed();
    setValidating(null);
    setConfirmed((s) => new Set(s).add(dueKey(item)));
    setTimeout(refresh, reducedMotion() ? 0 : CONFIRM_MS);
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
            refresh();
          },
          (error) => snackbar.show(apiErrorMessage(error)),
        );
      },
    });
  };

  const skip = async (item: DueItem) => {
    const line = lineOf(item.lineId as Id);
    try {
      const { previous } = await api.dueSkip({
        body: { lineId: item.lineId, month: item.month },
      });
      changed();
      refresh();
      snackbar.show(dueSkippedMessage(line?.name ?? ""), {
        label: HOME_COPY.undo,
        onAction: () => {
          changed();
          void restoreOverrides(api, [
            { lineId: item.lineId, month: item.month, amount: previous },
          ]).then(refresh, (error) => snackbar.show(apiErrorMessage(error)));
        },
      });
    } catch (error) {
      // The skip may have landed with its answer lost: reload, so a skipped
      // row leaves instead of inviting a second skip that would lose the undo.
      if (mayHaveLanded(error)) {
        changed();
        refresh();
      }
      snackbar.show(apiErrorMessage(error));
    }
  };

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
  const unplannedId = "home-unplanned";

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
        pending={data.pendingTransfers}
        pots={data.pots}
        monthToClose={data.monthToClose}
        checkIn={summary.checkIn}
        one={data.pendingOne}
        today={data.today}
      />

      <div className="mt-2 flex flex-col gap-8 medium:mt-0 min-[68.75rem]:grid min-[68.75rem]:grid-cols-[minmax(0,40rem)_22.5rem] min-[68.75rem]:items-start large:grid-cols-[minmax(0,40rem)_25rem]">
        <div className="@container/main flex min-w-0 flex-col gap-8">
          <HeroCard
            view={hero}
            breakdown={breakdown}
            month={month}
            announcement={voice.said}
            onMove={() => openMove(HERO_MOVE)}
            link={closeHeroLink(kind, month)}
            aheadLink={kind === "future"}
            contributorHref={
              hero.contributor
                ? heroContributorHref(
                    hero.contributor.target,
                    month,
                    summary.range,
                  )
                : null
            }
          />

          <section aria-labelledby={linesId}>
            <SectionTitle id={linesId}>{HOME_COPY.sections.lines}</SectionTitle>
            {summary.lines.length > 0 ? (
              <ul className="-mx-4 flex flex-col gap-2">
                {summary.lines.map((progress) => {
                  const line = lineOf(progress.lineId as Id);
                  if (!line) return null;
                  const view = lineProgressView(progress, line, ctx);
                  return (
                    <HomeLineRow
                      key={progress.lineId}
                      line={line}
                      group={groupOf(line.groupId as Id)}
                      view={view}
                      href={lineActivityHref(line.id as Id, month, info.range)}
                      onMove={
                        view.move !== null && data.moves[progress.lineId]
                          ? () => openMove(progress.lineId)
                          : null
                      }
                    />
                  );
                })}
              </ul>
            ) : (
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
                    const view = upcomingView(item, line, today);
                    const editHref = planLineHref(
                      line.id as Id,
                      month,
                      current,
                    );
                    const menu: MenuItem[] = [
                      ...(view.validate && kind !== "future"
                        ? [
                            {
                              label: HOME_COPY.validate,
                              icon: "check" as const,
                              writes: true,
                              onSelect: () => openValidate(item),
                            },
                          ]
                        : []),
                      {
                        label: HOME_COPY.skip,
                        icon: "event_busy",
                        writes: true,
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

          {unplanned.visible ? (
            <section aria-labelledby={unplannedId}>
              <h2 id={unplannedId} className="sr-only">
                {HOME_COPY.sections.unplanned}
              </h2>
              <ul className="-mx-4">
                <li className="relative flex items-center gap-4 rounded-small px-4 py-3">
                  <Link
                    href={unplannedActivityHref(month, info.range)}
                    aria-label={unplanned.spoken}
                    className={ROW_TARGET}
                  />
                  <RowAvatarView avatar={{ kind: "unplanned" }} size="row" />
                  <span aria-hidden className="flex min-w-0 flex-1 flex-col">
                    <span className="text-body-large text-on-surface">
                      {unplanned.label}
                    </span>
                    <span className="text-body-medium text-on-surface-variant">
                      {unplanned.meta}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className="text-amount-body num-ink text-ink whitespace-nowrap"
                  >
                    {unplanned.amount}
                  </span>
                </li>
              </ul>
            </section>
          ) : null}
        </div>
      </div>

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
