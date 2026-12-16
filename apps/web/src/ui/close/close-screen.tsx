"use client";

import {
  CLOSE_COPY,
  closeBundle,
  closedOnText,
  closeFirstText,
  closeMenuLabel,
  closeSnackbar,
  closeSnapshot,
  type DueItem,
  dueBodyText,
  dueSkippedMessage,
  dueValidatedMessage,
  formatMoney,
  HOME_COPY,
  type Id,
  ignoredCloseTransferText,
  type LeftoverChoice as LeftoverChoiceValue,
  lateChangeNote,
  type MonthKey,
  reopenFirstText,
  spokenMoney,
  upcomingView,
} from "@pocket/shared";
import Link from "next/link";
import { notFound, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { apiErrorMessage } from "@/lib/api";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { validateCorrection } from "@/ui/pocket/budget-rows";
import { MoneyInText } from "@/ui/pocket/money-text";
import {
  type ValidateBody,
  ValidateDialog,
  type ValidateTarget,
} from "@/ui/pocket/validate-dialog";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { Menu, type MenuItem } from "@/ui/system/menu";
import { useSnackbar } from "@/ui/system/snackbar";
import { TOOLTIPS_END } from "@/ui/system/tooltip";
import {
  CLOSE_SYNC_TEXT,
  CLOSE_TEXT,
  closeAction,
  closeTitle,
  monthWord,
  reopenTitle,
  summaryTitle,
} from "./close-copy";
import { CloseLoading } from "./close-loading";
import styles from "./close-screen.module.css";
import { CloseTable } from "./close-table";
import {
  type CloseData,
  closeDataOf,
  closeHref,
  closeRangeText,
  closeTable,
  explanation,
  focusAfterDue,
  keptOrSentText,
  lateChangeHref,
  leftoverChoiceView,
  openSkipped,
  reopenedHref,
  returnAfterClose,
  stepsOf,
  titleFocusRequested,
} from "./close-view";
import { LeftoverChoice, type LeftoverSelection } from "./leftover-choice";
import { useCaughtUp, useMonthsBundle, useRun, useToday } from "./months-store";

type OpenData = Extract<CloseData, { kind: "open" }>;
type ClosedData = Extract<CloseData, { kind: "closed" }>;

/** The reading page (month-close.md § Web layout): 720px, sections in one scroll. */
export function ClosePage({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full flex-col gap-8 px-4 pt-6 pb-24 medium:max-w-180 medium:px-6 medium:pt-10 expanded:px-8">
      {children}
    </div>
  );
}

/** Month not over, or an earlier month to close first (month-close.md § States). */
export function CloseBlocked({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: { label: string; href: string };
}) {
  return (
    <ClosePage>
      <h1 className="text-headline-large text-on-surface">{title}</h1>
      <p className="text-body-large text-on-surface-variant">{text}</p>
      {action ? (
        <Button variant="primary" href={action.href} className="self-start">
          {action.label}
        </Button>
      ) : null}
    </ClosePage>
  );
}

export function closeFirstProps(month: OpenData["month"], first: string) {
  const f = first as OpenData["month"];
  return {
    title: closeTitle(month),
    text: closeFirstText(f),
    action: { label: closeAction(f), href: closeHref(f) },
  };
}

/** The page's h1: focus goes there after a reopen (the menu that opened it is gone). */
const titleId = "close-title";

/**
 * The page the close was opened from, by the Navigation API's previous
 * entry (Chromium, Firefox, Safari 26); null where it is missing.
 */
function previousEntryUrl(): string | null {
  const nav = (
    window as {
      navigation?: {
        currentEntry?: { index: number } | null;
        entries?: () => { url: string | null }[];
      };
    }
  ).navigation;
  const index = nav?.currentEntry?.index;
  if (!nav?.entries || index === undefined || index < 1) return null;
  return nav.entries()[index - 1]?.url ?? null;
}

function Header({
  title,
  sub,
  step = null,
  onBack = null,
}: {
  title: React.ReactNode;
  sub: string;
  /** Compact: _Étape 2 sur 3_ under the title (each h2 speaks its own). */
  step?: string | null;
  /** Compact, past the first step: back to the previous one. */
  onBack?: (() => void) | null;
}) {
  return (
    <header className="flex min-w-0 items-start gap-1">
      {onBack ? (
        <span className="-ms-3 medium:hidden">
          <IconButton icon="arrow_back" label="Retour" onClick={onBack} />
        </span>
      ) : null}
      <span className="flex min-w-0 flex-col gap-1">
        <h1
          id={titleId}
          tabIndex={-1}
          className="flex flex-wrap items-center gap-x-2 text-headline-large text-on-surface focus:outline-none"
        >
          {title}
        </h1>
        {step ? (
          <p
            aria-hidden
            className="text-label-medium text-on-surface-variant medium:hidden"
          >
            {step}
          </p>
        ) : null}
        <p className="text-body-medium text-on-surface-variant">{sub}</p>
      </span>
    </header>
  );
}

/**
 * Compact uses the Android steps (month-close.md § Web layout): one section
 * at a time, the others hidden below medium; from medium every section
 * shows, one scrolling page.
 */
function stepClass(shown: boolean, gap: string) {
  return cx("flex-col", gap, shown ? "flex" : "hidden", "medium:flex");
}

/** _Continuer_: the next step, compact only (primary, Medium, full width). */
function NextStep({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="primary"
      size="medium"
      fullWidth
      className="mt-2 medium:hidden"
      onClick={onClick}
    >
      {CLOSE_TEXT.next}
    </Button>
  );
}

// ---- an open month: the three steps on one page ----

/**
 * Closing a month on the web (month-close.md § Web layout): _Toujours à
 * valider_ (only with due items left), the table of lines, _Reste du mois_
 * with its choice, and _Clôturer novembre_, always enabled and the last tab
 * stop. Without a choice (when one is needed) it shows _Choisis quoi faire
 * du reste_ on the group and moves focus there. With Cloud Sync on the
 * device catches up first (_Envoi de tes modifications avant la clôture…_);
 * offline it is disabled, _Disponible en ligne_. After the close: the
 * snackbar, then Home.
 */
export function CloseScreen({
  data,
  onClosed,
}: {
  data: OpenData;
  onClosed?: (id: Id) => void;
}) {
  const { month, preview } = data;
  const router = useRouter();
  const snackbar = useSnackbar();
  const run = useRun();
  const gate = useCaughtUp();
  const [selection, setSelection] = useState<LeftoverSelection>({
    option: null,
    potId: null,
  });
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const firstRadio = useRef<HTMLInputElement>(null);

  const steps = stepsOf(preview.unresolved.length);
  const snapshot = closeSnapshot(preview);
  // Items still à valider count as Pas ce mois-ci: rows of their kind (C3).
  const table = closeTable(
    snapshot,
    data.lines,
    month,
    openSkipped(preview, data.overrides),
    data.rules,
  );
  const choice = leftoverChoiceView({
    leftover: preview.leftover,
    alreadySent: preview.alreadySent,
    month,
    pots: data.pots,
  });
  const headingIds = {
    due: "close-due",
    lines: "close-lines",
    leftover: "close-leftover",
  };
  const stepLabel = (name: string) =>
    `Étape ${steps.indexOf(name) + 1} sur ${steps.length}`;
  // Compact: the step on screen (a resolved step 1 drops out: stay in range).
  const [stepAt, setStepAt] = useState(0);
  const current = Math.min(stepAt, steps.length - 1);
  const showStep = (index: number) => {
    setStepAt(index);
    const name = steps[index];
    const id =
      name === CLOSE_TEXT.steps.due
        ? headingIds.due
        : name === CLOSE_TEXT.steps.lines
          ? headingIds.lines
          : headingIds.leftover;
    requestAnimationFrame(() => {
      document.getElementById(id)?.focus();
      window.scrollTo({ top: 0 });
    });
  };
  const shown = (name: string) => steps.indexOf(name) === current;

  // The last due item left step 1 (validated or skipped): its section goes,
  // so focus moves to the next step's heading instead of the page's body.
  const dueCount = preview.unresolved.length;
  const hadDue = useRef(dueCount);
  useEffect(() => {
    const before = hadDue.current;
    hadDue.current = dueCount;
    requestAnimationFrame(() => {
      const target = focusAfterDue(
        before,
        dueCount,
        document.activeElement === null ||
          document.activeElement === document.body,
      );
      if (target) document.getElementById(target)?.focus();
    });
  }, [dueCount]);

  // Just reopened from the summary (`?reopened=1`, this month's URL only):
  // focus on the page's title, then drop the flag so it is read once.
  useEffect(() => {
    if (!titleFocusRequested(new URLSearchParams(window.location.search))) {
      return;
    }
    document.getElementById(titleId)?.focus();
    window.history.replaceState(null, "", closeHref(month));
  }, [month]);

  const close = async () => {
    let leftoverChoice: LeftoverChoiceValue | null = null;
    if (choice.options.length > 0) {
      const potId = selection.potId ?? choice.pots[0]?.id ?? null;
      if (selection.option === "carry") leftoverChoice = { kind: "carry" };
      else if (selection.option === "pot" && potId) {
        leftoverChoice = { kind: "pot", potId };
      } else {
        setError(CLOSE_COPY.noChoice);
        firstRadio.current?.focus();
        return;
      }
    }
    setClosing(true);
    try {
      if (!(await gate.ensure())) {
        setClosing(false);
        snackbar.show(CLOSE_SYNC_TEXT.onlineOnly, {
          label: CLOSE_TEXT.retry,
          onAction: () => void close(),
        });
        return;
      }
      const result = await run({
        type: "month.close",
        month,
        body: { leftoverChoice },
      });
      onClosed?.(result.close.id);
      snackbar.show(
        closeSnackbar(month, result.pendingTransfer?.amount ?? null),
      );
      // Back where the close was opened (Home in most cases), fetched anew:
      // the close banner is gone (month-close.md § Step 3). It replaces the
      // close's entry: Back doesn't land on the closed month's steps.
      router.replace(
        returnAfterClose(previousEntryUrl(), window.location.origin),
      );
    } catch (failure) {
      setClosing(false);
      snackbar.show(apiErrorMessage(failure), {
        label: CLOSE_TEXT.retry,
        onAction: () => void close(),
      });
    }
  };

  return (
    <ClosePage>
      <Header
        title={closeTitle(month)}
        sub={closeRangeText(preview.range, month, data.rules)}
        step={`Étape ${current + 1} sur ${steps.length}`}
        onBack={current > 0 ? () => showStep(current - 1) : null}
      />

      {preview.unresolved.length > 0 ? (
        <DueSection
          data={data}
          id={headingIds.due}
          step={stepLabel(CLOSE_TEXT.steps.due)}
          className={stepClass(shown(CLOSE_TEXT.steps.due), "gap-3")}
          next={<NextStep onClick={() => showStep(current + 1)} />}
        />
      ) : null}

      <section
        aria-labelledby={headingIds.lines}
        className={stepClass(shown(CLOSE_TEXT.steps.lines), "gap-3")}
      >
        <StepTitle
          id={headingIds.lines}
          step={stepLabel(CLOSE_TEXT.steps.lines)}
          name={CLOSE_TEXT.steps.lines}
        />
        <CloseTable table={table} />
        {data.firstMonth ? (
          <p className="text-body-medium text-on-surface-variant">
            {CLOSE_TEXT.firstMonth}
          </p>
        ) : null}
        <NextStep onClick={() => showStep(current + 1)} />
      </section>

      <section
        aria-labelledby={headingIds.leftover}
        className={stepClass(shown(CLOSE_TEXT.steps.leftover), "gap-4")}
      >
        {/* The step's heading is the figure's label: Reste du mois once (C7). */}
        <div className="flex flex-col">
          <StepTitle
            id={headingIds.leftover}
            step={stepLabel(CLOSE_TEXT.steps.leftover)}
            name={CLOSE_TEXT.steps.leftover}
            look="label"
          />
          <LeftoverFigure month={month} amount={preview.leftover} />
        </div>
        <p className="text-body-medium text-on-surface">
          <MoneyInText text={explanation(snapshot, data.lines)} />
        </p>
        {choice.alreadySent ? (
          <p className="text-body-medium text-on-surface-variant">
            <MoneyInText text={choice.alreadySent} />
          </p>
        ) : null}
        {choice.options.length > 0 ? (
          <LeftoverChoice
            view={choice}
            value={selection}
            onChange={(next) => {
              setSelection(next);
              setError(null);
            }}
            error={error}
            firstRef={firstRadio}
            disabled={closing}
          />
        ) : (
          <p className="text-body-large text-on-surface">{choice.title}</p>
        )}
        <div className="flex flex-col items-end gap-2 pt-2">
          <Button
            variant="primary"
            loading={closing}
            disabled={gate.offline}
            className="max-medium:w-full"
            onClick={() => void close()}
          >
            {closeAction(month)}
          </Button>
          <CloseSyncNote catching={gate.catching} offline={gate.offline} />
        </div>
      </section>
    </ClosePage>
  );
}

/**
 * h2 with the step's position spoken first: _Étape 2 sur 3 : Lignes_.
 * `label`: _Reste du mois_ drawn as its figure's label (`labelLarge`), as
 * on Android's step 3, so the page doesn't say it twice (audit C7).
 */
function StepTitle({
  id,
  step,
  name,
  look = "title",
}: {
  id: string;
  step: string;
  name: string;
  look?: "title" | "label";
}) {
  return (
    <h2
      id={id}
      tabIndex={-1}
      className={cx(
        look === "title"
          ? "text-title-large text-on-surface"
          : "text-label-large text-on-surface-variant",
        "focus:outline-none",
      )}
    >
      <span className="sr-only">{`${step} : `}</span>
      {name}
    </h2>
  );
}

/**
 * The month's one big figure, _Reste du mois_ in `amount.display`, ink,
 * never highlighted: step 3's block, which the closed summary reuses
 * (audit C1). `label`: its own _Reste du mois_ above it (the summary; step
 * 3's heading is that label).
 */
function LeftoverFigure({
  month,
  amount,
  label = false,
}: {
  month: OpenData["month"];
  amount: number;
  label?: boolean;
}) {
  const spoken = `${CLOSE_TEXT.steps.leftover} de ${monthWord(month)} : ${spokenMoney(amount)}.`;
  return (
    <p className="flex flex-col">
      {label ? (
        <span aria-hidden className="text-label-large text-on-surface-variant">
          {CLOSE_TEXT.steps.leftover}
        </span>
      ) : null}
      <span aria-hidden className="text-amount-display num-ink text-ink">
        {formatMoney(amount, { centsMode: "always" })}
      </span>
      <span className="sr-only">{spoken}</span>
    </p>
  );
}

// ---- step 1 ----

function DueSection({
  data,
  id,
  step,
  className,
  next,
}: {
  data: OpenData;
  id: string;
  step: string;
  className: string;
  /** Compact: _Continuer_ to the next step. */
  next: React.ReactNode;
}) {
  const snackbar = useSnackbar();
  const run = useRun();
  const [validating, setValidating] = useState<ValidateTarget | null>(null);
  const items = data.preview.unresolved;
  const lineOf = (lineId: string) => data.lines.find((l) => l.id === lineId);

  const skip = async (item: DueItem) => {
    const line = lineOf(item.lineId);
    try {
      const { previous } = await run({
        type: "due.skip",
        body: { lineId: item.lineId, month: item.month },
      });
      snackbar.show(dueSkippedMessage(line?.name ?? ""), {
        label: HOME_COPY.undo,
        // The month's override as it was (none: deleted).
        onAction: () =>
          void (
            previous === null
              ? run({
                  type: "lineOverride.delete",
                  lineId: item.lineId,
                  month: item.month,
                })
              : run({
                  type: "lineOverride.put",
                  lineId: item.lineId,
                  month: item.month,
                  body: { amount: previous },
                })
          ).catch((e) => snackbar.show(apiErrorMessage(e))),
      });
    } catch (failure) {
      snackbar.show(apiErrorMessage(failure));
    }
  };

  const validate = async (item: DueItem, body: ValidateBody) => {
    const line = lineOf(item.lineId);
    const validated = await run({
      type: "due.validate",
      body: {
        lineId: item.lineId,
        month: item.month,
        amount: body.amount,
        date: body.date as DueItem["dueDate"],
        accountId: body.accountId,
        transactionId: body.transactionId,
      },
    });
    const correction = validateCorrection(validated.transaction, body);
    const { transaction } = correction
      ? await run({
          type: "transaction.upsert",
          id: validated.transaction.id,
          body: correction,
        })
      : validated;
    setValidating(null);
    snackbar.show(dueValidatedMessage(line?.name ?? "", transaction.amount), {
      label: HOME_COPY.undo,
      onAction: () =>
        void run({ type: "transaction.delete", id: transaction.id }).catch(
          (e) => snackbar.show(apiErrorMessage(e)),
        ),
    });
  };

  return (
    <section aria-labelledby={id} className={className}>
      <StepTitle id={id} step={step} name={CLOSE_TEXT.steps.due} />
      {/* What closing does to them, said once, up front (audit C5). */}
      <p className="text-body-medium text-on-surface-variant">
        {dueBodyText(items.length)}
      </p>
      <ul className="-mx-2 flex flex-col">
        {items.map((item) => {
          const line = lineOf(item.lineId);
          if (!line) return null;
          const view = upcomingView(item, line, data.today);
          const group = data.groups.find((g) => g.id === line.groupId);
          return (
            <li
              key={`${item.lineId}-${item.month}`}
              className="flex min-h-18 flex-wrap items-center gap-x-4 gap-y-1 px-2 py-2"
            >
              {/* The dashed ring: waiting for _Valider_ (Upcoming row). */}
              <span
                aria-hidden
                className="inline-flex shrink-0 rounded-full border-2 border-dashed border-outline p-0.5"
              >
                {group ? (
                  <GroupAvatar color={group.color} icon={group.icon} />
                ) : null}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-body-large text-on-surface">
                  {view.name}
                </span>
                <span className="text-body-medium text-on-surface-variant">
                  {view.meta}
                </span>
              </span>
              <span className="text-amount-body num-pencil text-pencil font-(--pencil-amount-body-font-weight) whitespace-nowrap">
                <span aria-hidden>{view.amount}</span>
                <span className="sr-only">{view.spoken}</span>
              </span>
              {/* Below 600 px the buttons take their own line, end-aligned,
                  as on Android: kept inline they crushed the meta to a
                  word per line (audit C6). At 200 % (188 px) the two
                  buttons go one under the other. */}
              <span className="ms-auto flex basis-full flex-wrap justify-end gap-1 medium:basis-auto">
                <Button
                  variant="text"
                  aria-label={`${CLOSE_TEXT.skip}, ${view.name}`}
                  onClick={() => void skip(item)}
                >
                  {CLOSE_TEXT.skip}
                </Button>
                <Button
                  variant="text"
                  aria-haspopup="dialog"
                  aria-label={view.validateSpoken}
                  onClick={() =>
                    setValidating({
                      item,
                      line: {
                        id: line.id as Id,
                        name: line.name,
                        defaultAccountId: (line.defaultAccountId ??
                          null) as Id | null,
                      },
                      title: view.validateSpoken,
                      pot: line.paidFromPotId
                        ? (data.pots.find((p) => p.id === line.paidFromPotId) ??
                          null)
                        : null,
                    })
                  }
                >
                  {CLOSE_TEXT.validate}
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
      {next}
      <ValidateDialog
        target={validating}
        today={data.today}
        rules={data.rules}
        accounts={data.accounts}
        defaultAccountId={data.defaultAccountId}
        onClose={() => setValidating(null)}
        onValidate={(body) =>
          validating ? validate(validating.item, body) : Promise.resolve()
        }
      />
    </section>
  );
}

// ---- a closed month: the summary ----

/**
 * The read-only summary of a closed month (month-close.md § Closed month
 * summary): _Novembre_ with a filled `task_alt`, _Clôturé le 5 déc._, the
 * overflow with _Rouvrir_ (only the latest closed month; an older one's
 * item reads _Rouvre d’abord décembre._ and leads there), the late-change
 * note first, _Reste du mois_ with where it went, then the table.
 */
export function ClosedSummary({
  data,
  confirmedId,
}: {
  data: ClosedData;
  confirmedId?: Id;
}) {
  const { month, close } = data;
  const snackbar = useSnackbar();
  const run = useRun();
  const gate = useCaughtUp();
  const [asking, setAsking] = useState(false);
  const [reopening, setReopening] = useState(false);
  const table = closeTable(
    close.snapshot,
    data.lines,
    month,
    close.effects,
    data.calendar.rules,
  );
  const late = lateChangeNote(data.lateChange);
  const where = keptOrSentText(close, data.pots, data.transfers);
  const ignored = ignoredCloseTransferText(close, data.transfers, data);
  const latest = data.latestClosed === month;

  const reopen = async () => {
    setReopening(true);
    try {
      if (!(await gate.ensure())) {
        setAsking(false);
        snackbar.show(CLOSE_SYNC_TEXT.onlineOnly, {
          label: CLOSE_TEXT.retry,
          onAction: () => void reopen(),
        });
        return;
      }
      // The steps replace the summary as the store changes and focus their
      // h1 (`?reopened=1`, read as they mount): the flag goes first.
      window.history.replaceState(null, "", reopenedHref(month));
      try {
        await run({ type: "month.reopen", month });
      } catch (failure) {
        window.history.replaceState(null, "", closeHref(month));
        throw failure;
      }
      setAsking(false);
    } catch (failure) {
      snackbar.show(apiErrorMessage(failure), {
        label: CLOSE_TEXT.retry,
        onAction: () => void reopen(),
      });
    } finally {
      setReopening(false);
    }
  };

  const items: MenuItem[] = latest
    ? [
        {
          label: CLOSE_TEXT.reopen,
          // With Cloud Sync on, online only (design §7.3).
          writes: gate.needsOnline,
          onSelect: () => setAsking(true),
        },
      ]
    : [
        {
          label: reopenFirstText(data.latestClosed),
          href: closeHref(data.latestClosed),
        },
      ];

  return (
    <ClosePage>
      {/* At 200 % zoom the name and its menu may not share a row: the menu
          wraps under, still at the end (10-accessibility § Text size and zoom). */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Header
          title={
            <>
              {summaryTitle(month)}
              <Icon
                name="task_alt"
                filled
                className={cx(
                  "text-on-surface",
                  confirmedId === close.id && styles.closedMark,
                )}
              />
            </>
          }
          sub={closedOnText(close)}
        />
        {/* At the window's end edge: the tooltip opens end-aligned. */}
        <span className={cx("ms-auto shrink-0", TOOLTIPS_END)}>
          <Menu items={items} label={closeMenuLabel(month)} />
        </span>
      </div>
      {late ? (
        // Opens Activity on what changed (_Ajoutée après clôture_, decision 1).
        <p className="-mt-4 flex">
          <Link
            href={lateChangeHref(month)}
            className="state-layer -mx-1 flex min-h-6 items-center gap-1 rounded-small px-1 text-label-small text-on-surface-variant underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
          >
            <Icon name="edit_calendar" size={18} />
            {late}
          </Link>
        </p>
      ) : null}
      {/* Step 3's block, the month's one big figure (audit C1). */}
      <div className="flex flex-col gap-1">
        <LeftoverFigure month={month} amount={close.snapshot.leftover} label />
        {where ? (
          <p className="text-body-medium text-on-surface-variant">
            <MoneyInText text={where} />
          </p>
        ) : null}
        {ignored ? (
          // Its transfer ignored (round 2, item 9): the money wasn't moved;
          // the month and its figures stand.
          <p className="text-body-small text-on-surface-variant">{ignored}</p>
        ) : null}
      </div>
      <section aria-labelledby="close-lines" className="flex flex-col gap-3">
        <h2 id="close-lines" className="text-title-large text-on-surface">
          {CLOSE_TEXT.steps.lines}
        </h2>
        <p className="-mt-2 text-body-small text-on-surface-variant">
          {closeRangeText(close.snapshot.range, month, data.calendar.rules)}
        </p>
        <CloseTable table={table} />
      </section>
      <Dialog
        open={asking}
        alert
        onClose={() => setAsking(false)}
        title={reopenTitle(month)}
        actions={
          <>
            <Button variant="text" autoFocus onClick={() => setAsking(false)}>
              {CLOSE_TEXT.cancel}
            </Button>
            <Button
              variant="text"
              writes={gate.needsOnline}
              loading={reopening}
              onClick={() => void reopen()}
            >
              {CLOSE_TEXT.reopen}
            </Button>
          </>
        }
      >
        {CLOSE_TEXT.reopenBody}
        {gate.catching ? (
          <span role="status" className="mt-2 block">
            {CLOSE_SYNC_TEXT.catchingUp}
          </span>
        ) : null}
      </Dialog>
    </ClosePage>
  );
}

/**
 * Under _Clôturer_ with Cloud Sync on (09-content § Month close): _Envoi de
 * tes modifications avant la clôture…_ while the device catches up, and
 * _Disponible en ligne_ while it is offline.
 */
function CloseSyncNote({
  catching,
  offline,
}: {
  catching: boolean;
  offline: boolean;
}) {
  return (
    <p
      role="status"
      className="min-h-4 text-body-small text-on-surface-variant"
    >
      {catching
        ? CLOSE_SYNC_TEXT.catchingUp
        : offline
          ? CLOSE_SYNC_TEXT.onlineOnly
          : ""}
    </p>
  );
}

// ---- the route ----

/**
 * `/close/2026-11` on the browser's store (local-first plan, Task WM1):
 * the month's state from `closeBundle`, the loading state until the store
 * is open. A month before the first goes to the app's not-found page.
 */
export function CloseRoute({ month }: { month: MonthKey }) {
  // The store swaps the steps for the summary before navigation. Only the
  // matching command result can animate that mark, never a sync or revisit.
  const [confirmedId, setConfirmedId] = useState<Id>();
  const today = useToday();
  const bundle = useMonthsBundle(
    (s) => closeBundle(s, { today, month }),
    [today, month],
  );
  if (!bundle) return <CloseLoading />;
  const data = closeDataOf(bundle);
  switch (data.kind) {
    case "notFound":
      // Only the browser's store knows the Pocket's first month: the app's
      // not-found boundary, after the page has streamed (a 200; a month
      // that isn't one at all is the page's real 404).
      return notFound();
    case "notOver":
      return <CloseBlocked title={closeTitle(data.month)} text={data.text} />;
    case "closeFirst":
      return <CloseBlocked {...closeFirstProps(data.month, data.first)} />;
    case "open":
      return <CloseScreen data={data} onClosed={setConfirmedId} />;
    case "closed":
      return <ClosedSummary data={data} confirmedId={confirmedId} />;
  }
}
