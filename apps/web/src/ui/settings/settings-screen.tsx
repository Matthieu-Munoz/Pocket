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
import { Select } from "@/ui/system/select";
import { useSnackbar } from "@/ui/system/snackbar";
import { TopAppBar } from "@/ui/system/top-app-bar";
import { ACCOUNT_COPY } from "./account-copy";
import { AccountSection } from "./account-section";
import { ExportButtons } from "./export-section";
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
        budget={
          <>
            <div
              aria-hidden
              data-skeleton=""
              className="flex flex-col gap-3 py-2"
            >
              <div className="h-12 w-full rounded-small bg-surface-container-high" />
              <div className="h-12 w-full rounded-small bg-surface-container-high" />
            </div>
            <p className="sr-only" role="status">
              Chargement…
            </p>
          </>
        }
        exports={
          <div
            aria-hidden
            data-skeleton=""
            className="h-12 w-full rounded-small bg-surface-container-high"
          />
        }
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
                className="expanded:w-72 expanded:[&>label]:sr-only"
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
              <Button variant="secondary" href="/setup/already">
                {FIRST_MONTH_COPY.offerAccept}
              </Button>
            </Row>
          ) : null}
        </>
      }
      exports={
        <Row title={C.exportAll}>
          <ExportButtons today={data.today} />
        </Row>
      }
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
 */
function SettingsFrame({
  budget,
  exports,
  footer,
  children,
}: {
  budget: ReactNode;
  exports: ReactNode;
  footer: string | null;
  children?: ReactNode;
}) {
  return (
    <div className={SETTINGS_PAGE}>
      <TopAppBar title={C.title} back={{ href: "/", label: C.back }} />
      <div className="flex flex-col gap-8 pb-8">
        <Section title={C.sections.budget}>{budget}</Section>

        <Section title={C.sections.reminders}>
          <p className="text-body-medium text-pencil">{C.remindersWeb}</p>
        </Section>

        <Section title={KEYS_COPY.syncTitle}>
          <SyncSection />
        </Section>

        <Section title={KEYS_COPY.devicesTitle} anchor={DEVICES_ANCHOR}>
          <DevicesSection />
        </Section>

        <Section title={C.sections.data}>{exports}</Section>

        <Section title={ACCOUNT_COPY.section}>
          <AccountSection />
        </Section>

        <div className="flex flex-col items-start gap-2">
          {/* The same words and button as on the sign-in card. */}
          <Button variant="text" href="/confidentialite" className="-ms-4">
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
  children,
}: {
  title: string;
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
      {children}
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
  titleHiddenBelowExpanded = false,
  children,
}: {
  title: string;
  description?: string;
  /** The control carries its own label until expanded (a select). */
  titleHiddenBelowExpanded?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 py-2 expanded:grid expanded:grid-cols-[minmax(0,1fr)_auto] expanded:items-start expanded:gap-x-8">
      <div
        aria-hidden={titleHiddenBelowExpanded || undefined}
        className={cx(
          "flex-col gap-1 expanded:pt-2",
          titleHiddenBelowExpanded ? "hidden expanded:flex" : "flex",
        )}
      >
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
    <Row title={C.defaultAccount} titleHiddenBelowExpanded>
      <Select
        label={C.defaultAccount}
        className="expanded:w-72 expanded:[&>label]:sr-only"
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

/**
 * Loading, or a store that can't open here (no device yet, no key in this
 * browser, a failed open): the store's rows as skeleton blocks, _Rappels_
 * and _Compte Google_ as they are.
 */
export function SettingsSkeleton({ version }: { version: string }) {
  return <SettingsScreen data={null} version={version} />;
}
