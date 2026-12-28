"use client";

import {
  DISCOVER_COPY as C,
  type DiscoveryRecord,
  FEATURES,
  type Feature,
  type IsoDate,
  type LocalState,
  triedFeatures,
} from "@pocket/shared";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { usePhrase } from "@/keys/use-phrase";
import { apiErrorMessage } from "@/lib/api";
import { useLocalPocketId } from "@/local/react";
import { useLoadedState, useLocalToday } from "@/ui/plan/local-data";
import { useLoaded } from "@/ui/subscriptions/use-loaded";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import type { IconName } from "@/ui/system/icon-names";
import { useSnackbar } from "@/ui/system/snackbar";
import { TOUR_AGAIN } from "@/ui/tour/again";
import { useDiscovery } from "./device-record";
import { featurePlace, type WordsHere } from "./places";
import "./discover.css";

/**
 * _Découvrir Pocket_ (onboarding design § Découvrir Pocket), as locked: the
 * tour again, then every feature under its section, each row opening its real
 * place. What was tried is in ink, the rest in pencil. No count.
 */
export function DiscoverScreen({
  state,
  today,
  record,
  words,
  onTest,
}: {
  /** Null until the store can be read: the rows wait where they will be. */
  state: LocalState | null;
  today: IsoDate;
  record: DiscoveryRecord;
  words: WordsHere;
  /** _Tester un achat_: its sheet, over this page. */
  onTest: () => void;
}) {
  const id = useId();
  const tried = useMemo(
    () =>
      state
        ? triedFeatures(state, record, { wordsNoted: words === "noted" })
        : null,
    [state, record, words],
  );
  return (
    <div className="mx-auto w-full max-w-140 px-4 pb-8">
      {/* Below 600 the lock's bar; from there the page's title, as every page of the shell. */}
      <header className="-mx-4 flex min-h-month-header items-center gap-1.5 ps-1 pe-4 medium:mx-0 medium:px-0 medium:pt-10 medium:pb-6">
        <span className="grid size-touch-target shrink-0 place-items-center medium:hidden">
          <IconButton icon="arrow_back" label={C.back} href="/settings" />
        </span>
        <h1 className="min-w-0 text-headline-small text-on-surface wrap-anywhere medium:text-headline-large">
          {C.title}
        </h1>
      </header>
      {/* The tour's code waits for the press. */}
      <Link href={TOUR_AGAIN} prefetch={false} className="disc-again">
        <Icon name="replay" />
        <span className="min-w-0 flex-1">
          <span className="disc-again-title">{C.again}</span>
          <span className="disc-again-detail">{C.againDetail}</span>
        </span>
      </Link>
      <p className="mx-1 mt-3.5 text-object-label-loose/5.25 text-pencil">
        {C.help}
      </p>
      {FEATURES.map(({ title, features }, i) => (
        <section key={title} aria-labelledby={`${id}-${i}`}>
          <h2 id={`${id}-${i}`} className="disc-section">
            {title}
          </h2>
          <ul data-skeleton={state ? undefined : ""}>
            {features.map((feature) => (
              <li key={feature.key}>
                <Row
                  feature={feature}
                  tried={tried?.has(feature.key) ?? false}
                  place={
                    state
                      ? featurePlace(feature.key, { state, today, words })
                      : null
                  }
                  onTest={onTest}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Row({
  feature,
  tried,
  place,
  onTest,
}: {
  feature: Feature;
  tried: boolean;
  place: string | null;
  onTest: () => void;
}) {
  const body = (
    <>
      <Icon name={feature.icon as IconName} />
      <span className="min-w-0 flex-1 py-1.75">
        <span className="disc-name">{feature.title}</span>
        <span className="disc-detail">{feature.detail}</span>
        {tried ? <span className="sr-only">{`, ${C.tried}`}</span> : null}
      </span>
      <Icon name="chevron_right" size={20} />
    </>
  );
  const look = {
    className: cx("disc-row", place && "state-layer rounded-small"),
    "data-pencil": tried ? undefined : "",
  };
  if (place === null) return <div {...look}>{body}</div>;
  if (place === "test")
    return (
      <button type="button" aria-haspopup="dialog" onClick={onTest} {...look}>
        {body}
      </button>
    );
  return (
    <Link href={place} {...look}>
      {body}
    </Link>
  );
}

const loadTest = () =>
  import("@/ui/home/purchase-test").then((m) => m.PurchaseTest);

/** `/decouvrir` on this browser: its record, its store, its 12 words. */
export function DiscoverRoute() {
  const state = useLoadedState();
  const today = useLocalToday();
  const record = useDiscovery();
  const kept = usePhrase(useLocalPocketId());
  const snackbar = useSnackbar();
  // Each press is a new test, as from Add.
  const [opening, setOpening] = useState(0);
  const Test = useLoaded(loadTest, opening, (error) => {
    if (opening > 0) snackbar.show(apiErrorMessage(error));
  });
  const words: WordsHere = !kept
    ? null
    : kept.words.length === 0
      ? "lost"
      : kept.noted && !kept.doubted && !kept.waits
        ? "noted"
        : "kept";
  return (
    <>
      <DiscoverScreen
        state={state}
        today={today}
        record={record}
        words={words}
        onTest={() => setOpening((n) => n + 1)}
      />
      {Test && opening > 0 ? <Test opening={opening} /> : null}
    </>
  );
}
