"use client";

import {
  discoveryTour,
  discoveryTried,
  type LocalState,
  monthOf,
  settingsResponseOf,
  TIPS,
  TOUR_END,
  TOUR_START,
  type TourState,
} from "@pocket/shared";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { FIRST_SETUP_STEP } from "@/app/setup/first-run";
import { previousEntryUrl } from "@/ui/close/app-screen";
import {
  changeDiscovery,
  readDiscovery,
  tourLater,
} from "@/ui/discover/device-record";
import { isTourLater } from "@/ui/discover/device-store";
import { useHomeDevice } from "@/ui/home/home-device";
import {
  useFirstPullDone,
  useLoadedState,
  useLocalToday,
} from "@/ui/plan/local-data";
import { AGAIN } from "./again";
import { type TourMode, tourMode, triesMade } from "./tour-logic";
import { TourScreen } from "./tour-screen";

const SETUP = `/setup/${FIRST_SETUP_STEP}`;
const DISCOVER = "/decouvrir";

const modeOf = (state: LocalState): TourMode => {
  const { settings } = settingsResponseOf(state);
  return tourMode(
    { step: settings.setupStep, doneAt: settings.setupDoneAt },
    {
      tour: readDiscovery().tour,
      later: isTourLater(),
      again: window.location.hash === AGAIN,
    },
  );
};

/** The features whose gesture was made count as tried (round plan, decision 7). */
const keep = (tour: TourState) =>
  changeDiscovery((r) => discoveryTried(discoveryTour(r), ...triesMade(tour)));

const Blank = () => <main id="contenu" className="min-h-dvh bg-surface" />;

/**
 * `/tour`: a new visit each time it is shown. Next keeps the page it left
 * mounted and hidden (`cacheComponents`), where only the effects stop: the
 * visit goes with them, its mode and its gestures, and the next one reads
 * the address it is opened from.
 */
export function TourRoute() {
  const [shown, setShown] = useState(false);
  useLayoutEffect(() => {
    setShown(true);
    return () => setShown(false);
  }, []);
  return shown ? <TourVisit /> : <Blank />;
}

/**
 * One visit: whose tour it is, decided once the budget has been read, and
 * what each way out of it writes, on this device only.
 */
function TourVisit() {
  const state = useLoadedState();
  const pulled = useFirstPullDone();
  const router = useRouter();
  const today = useLocalToday();
  // The tips are the same whatever the month.
  const { tipSeen } = useHomeDevice(monthOf(today));
  const [mode, setMode] = useState<TourMode | null>(null);
  if (mode === null && state && pulled) setMode(modeOf(state));

  useEffect(() => {
    if (mode === "setup") router.replace(SETUP);
  }, [mode, router]);

  if (mode === null || mode === "setup") return <Blank />;
  const replay = mode === "replay";
  const leave = () => {
    const from = previousEntryUrl();
    // Back where it was opened from, at the row that was pressed.
    if (from && new URL(from).pathname === DISCOVER) router.back();
    else router.replace(DISCOVER);
  };
  return (
    <TourScreen
      replay={replay}
      onSkip={(tour) => {
        keep(tour);
        if (replay) leave();
        else router.replace(SETUP);
      }}
      onEnd={() => {
        keep({ ...TOUR_START, gesture: TOUR_END });
        // They would say again what the tour has shown.
        for (const tip of TIPS) tipSeen(tip);
      }}
      onPrepare={() => router.replace(SETUP)}
      onLater={() => {
        tourLater();
        router.replace("/");
      }}
      onLeave={leave}
    />
  );
}
