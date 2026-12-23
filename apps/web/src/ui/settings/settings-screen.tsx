"use client";

import {
  FIRST_MONTH_COPY,
  type Id,
  KEYS_COPY,
  settingsBundle,
} from "@pocket/shared";
import { type ReactNode, useEffect, useId, useState } from "react";
import { DevicesSection, SyncSection } from "@/keys";
import { apiErrorMessage } from "@/lib/api";
import { useStoreSelect } from "@/local";
import { useMonthsBundle, useRun, useToday } from "@/ui/close/months-store";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { DialogSelect } from "@/ui/system/dialog-select";
import { APP_DOWNLOAD } from "@/ui/system/nav-items";
import { Reveal } from "@/ui/system/reveal";
import { Select } from "@/ui/system/select";
import { useSnackbar } from "@/ui/system/snackbar";
import { TopAppBar } from "@/ui/system/top-app-bar";
import { AccountSection } from "./account-actions";
import { ACCOUNT_COPY } from "./account-copy";
import { ExportButtons, ExportSkeleton } from "./export-section";
import { ListRow } from "./list-row";
import {
  SETTINGS_COPY as C,
  latestStartDay,
  startDayLabel,
  startDayRange,
  startDaySpoken,
} from "./settings-copy";
import {
  DEVICES_ANCHOR,
  type DefaultChoice,
  SETTINGS_PAGE,
  type SettingsData,
  settingsDataOf,
  shownDefaultAccount,
  showsStartDay,
} from "./settings-view";
import { StartDayDialog } from "./start-day-dialog";

/**
 * Réglages on the web (settings.md § Web layout): _Budget_ (the start day,
 * the default account), _Rappels_ (one sentence: the web has no
 * notifications), _Synchronisation_ and _Appareils_ (the keys' sections),
 * _Mes données_ (both exports), _Compte Google_, then the footer. One column
 * up to medium; at expanded, a two-column form: label and description at the
 * start, the control at the end. The start day, the default account and the
 * exports work on the browser's store, offline too (local-first plan, Task
 * WM1).
 */
export function SettingsScreen({
  data,
  version,
}: {
  data: SettingsData | null;
  /** Pocket's version: the footer keeps it while the store's rows wait. */
  version: string;
}) {
  const [startDayOpen, setStartDayOpen] = useState(false);
  // `/settings#appareils` (from /devices): the browser looked for it before
  // the store's rows showed, so it comes on screen once they do.
  const loaded = data !== null;
  useEffect(() => {
    if (!loaded || window.location.hash !== `#${DEVICES_ANCHOR}`) return;
    document.getElementById(DEVICES_ANCHOR)?.scrollIntoView();
  }, [loaded]);
  if (!data) {
    return (
      <SettingsFrame
        waiting
        budget={
          <>
            <div aria-hidden data-skeleton="" className="flex flex-col">
              <RowSkeleton described />
              <RowSkeleton />
            </div>
            <p className="sr-only" role="status">
              Chargement…
            </p>
          </>
        }
        exports={<ExportSkeleton />}
        footer={`Pocket ${version}`}
      />
    );
  }
  const day = latestStartDay(data.rules);
  const startDay = showsStartDay(data);
  return (
    <SettingsFrame
      budget={
        <>
          {startDay ? (
            <Row
              title={C.startDay}
              description={startDayRange(data.rules, data.today)}
            >
              <DialogSelect
                label={C.startDay}
                // The row's title names it on screen (WX2); spoken, the
                // select says it with its day.
                className="expanded:w-72 [&>label]:sr-only"
                aria-label={startDaySpoken(day)}
                value={startDayLabel(day)}
                onOpen={() => setStartDayOpen(true)}
              />
            </Row>
          ) : null}
          <DefaultAccountRow data={data} />
          {data.restartUntil ? (
            <Row
              title={FIRST_MONTH_COPY.settingsTitle}
              description={FIRST_MONTH_COPY.settingsUntil(data.restartUntil)}
            >
              <Button variant="tonal" href="/setup/already">
                {FIRST_MONTH_COPY.offerAccept}
              </Button>
            </Row>
          ) : null}
        </>
      }
      exports={<ExportButtons today={data.today} />}
      footer={data.footer}
    >
      {startDay ? (
        <StartDayDialog
          open={startDayOpen}
          rules={data.rules}
          today={data.today}
          onClose={() => setStartDayOpen(false)}
        />
      ) : null}
    </SettingsFrame>
  );
}

/**
 * The page around the store's rows: _Rappels_ and _Compte Google_ never
 * read the store, so they show while it opens, and when it can't (no device
 * yet, no key in this browser, a failed open): signing out and deleting the
 * account need only the connection (settings.md § Offline). The same frame
 * whatever the store does, so the account's dialogs stay open as it settles.
 * `waiting`: `budget` and `exports` are skeletons of the rows' own height,
 * so nothing under them moves when the rows fade in.
 */
function SettingsFrame({
  waiting = false,
  budget,
  exports,
  footer,
  children,
}: {
  waiting?: boolean;
  budget: ReactNode;
  exports: ReactNode;
  footer: string | null;
  children?: ReactNode;
}) {
  const swap = waiting ? "waiting" : "rows";
  return (
    <div className={SETTINGS_PAGE}>
      <TopAppBar title={C.title} back={{ href: "/", label: C.back }} />
      <div className="flex flex-col gap-8 pb-8">
        <Section title={C.sections.budget}>
          <Reveal show fade swap={swap} className="flex flex-col">
            {budget}
          </Reveal>
        </Section>

        <Section title={C.sections.reminders} list>
          <p className="px-4 pt-3 pb-1 text-body-medium text-on-surface-variant">
            {C.remindersWeb}
          </p>
          {/* Below 600px the sidebar and the rail are gone: the APK is
              offered here, once (the phone's browser installs it). */}
          <ListRow
            icon="android"
            href={APP_DOWNLOAD.href}
            className="medium:hidden"
          >
            {C.downloadApp}
          </ListRow>
        </Section>

        <Section title={KEYS_COPY.syncTitle}>
          <SyncSection />
        </Section>

        <Section title={KEYS_COPY.devicesTitle} anchor={DEVICES_ANCHOR}>
          <DevicesSection />
        </Section>

        <Section title={C.sections.data} list>
          <Reveal
            show
            fade
            swap={swap}
            className="flex flex-col *:first:rounded-t-large"
          >
            {exports}
          </Reveal>
        </Section>

        <Section title={ACCOUNT_COPY.section} list>
          <AccountSection />
        </Section>

        <div className="flex flex-col items-start gap-2">
          {/* The same words and button as on the sign-in card. */}
          <Button variant="text" href="/confidentialite" flush="start">
            {C.privacy}
          </Button>
          {footer ? (
            <p className="text-body-small text-on-surface-variant">{footer}</p>
          ) : null}
        </div>
      </div>
      {children}
    </div>
  );
}

function Section({
  title,
  anchor,
  list = false,
  children,
}: {
  title: string;
  /** Rows (`ListRow`) fill the card edge to edge; else the card pads. */
  list?: boolean;
  /** Its id, for a link that lands on it. */
  anchor?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      id={anchor}
      aria-labelledby={id}
      className="flex scroll-mt-top-app-bar-small flex-col gap-2 medium:scroll-mt-6"
    >
      <h2 id={id} className="text-title-medium text-on-surface">
        {title}
      </h2>
      <div
        className={cx(
          // Rounded without a clip (nothing is cut at 200 % zoom): the
          // first row follows the card's corners itself.
          "flex flex-col rounded-large bg-surface-container-low *:first:rounded-t-large",
          list ? "pb-1" : "px-4 py-2",
        )}
      >
        {children}
      </div>
    </section>
  );
}

/**
 * A setting: its label and description, then its control; side by side at
 * expanded (04-layout § Alignment).
 */
function Row({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 py-2 last:pb-0 expanded:grid expanded:grid-cols-[minmax(0,1fr)_auto] expanded:items-start expanded:gap-x-8">
      <div className="flex flex-col gap-1 expanded:pt-2">
        <p className="text-body-large text-on-surface">{title}</p>
        {description ? (
          <p className="text-body-medium text-on-surface-variant">
            {description}
          </p>
        ) : null}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** A setting's row before the store has opened: the same lines, the same field. */
function RowSkeleton({ described = false }: { described?: boolean }) {
  const line = "inline-block h-[0.75em] rounded-small align-middle";
  const tint = "bg-surface-container-high";
  return (
    <Row
      title={<span className={cx(line, tint, "w-36")} />}
      description={
        described ? <span className={cx(line, tint, "w-52")} /> : undefined
      }
    >
      {/* The field's box, and the line it keeps under it. */}
      <div className="flex flex-col expanded:w-72">
        <div className={cx("min-h-text-field rounded-medium", tint)} />
        <div className="mt-1 min-h-4" />
      </div>
    </Row>
  );
}

/**
 * _Compte par défaut_ (settings.md § Default account): a select of active
 * accounts; a change is saved at once and takes effect on the next Add.
 */
function DefaultAccountRow({ data }: { data: SettingsData }) {
  const run = useRun();
  const snackbar = useSnackbar();
  const [choice, setChoice] = useState<DefaultChoice | null>(null);
  const [saving, setSaving] = useState(false);
  const account = shownDefaultAccount(data.defaultAccountId, choice);
  const options = [
    ...(data.accounts.some((a) => a.id === account)
      ? []
      : [{ value: "", label: "" }]),
    ...data.accounts.map((a) => ({ value: a.id, label: a.name })),
  ];
  const change = async (id: string) => {
    // The keyboard still reaches a read-only select: one PATCH at a time.
    if (saving || !id || id === account) return;
    setChoice({ id: id as Id, from: data.defaultAccountId });
    setSaving(true);
    try {
      await run({
        type: "settings.patch",
        body: { defaultAccountId: id as Id },
      });
    } catch (problem) {
      setChoice(null);
      snackbar.show(apiErrorMessage(problem));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Row title={C.defaultAccount}>
      <Select
        label={C.defaultAccount}
        className="expanded:w-72 [&>label]:sr-only"
        value={account}
        options={options}
        readOnly={saving}
        onChange={(event) => void change(event.target.value)}
      />
    </Row>
  );
}

/**
 * `/settings` on the browser's store (local-first plan, Task WM1): the
 * settings and the accounts from `settingsBundle`, the footer's time the
 * last complete sync's; the store's rows as skeletons until it is open and
 * settled (Compte Google meanwhile works). `version`: Pocket's, read on the
 * server.
 */
export function SettingsRoute({ version }: { version: string }) {
  const today = useToday();
  const syncedAt = useStoreSelect((s) => s.sync?.lastSyncedAt ?? null);
  const data = useMonthsBundle(
    (s) => settingsDataOf(settingsBundle(s, { today }), { version, syncedAt }),
    [today, version, syncedAt],
  );
  return <SettingsScreen data={data} version={version} />;
}
