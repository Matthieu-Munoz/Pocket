// `/tour`: whose tour it is, decided once as it opens, and what each way out
// writes, on this phone only. Each opening is a new screen: the gestures
// start again.
import {
  discoveryTour,
  discoveryTried,
  type LocalState,
  settingsResponseOf,
  TOUR_END,
  TOUR_START,
  type TourState,
} from "@pocket/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { changeDiscovery, seeTips } from "../discover/device-record";
import { useStoreView } from "../plan/pocket-store";
import { setupStateOf } from "../setup/route";
import { useTheme } from "../theme";
import { TourScreen } from "./TourScreen";
import { tourReplayed, triesMade } from "./tour-logic";

const settingsOf = (state: LocalState) => settingsResponseOf(state).settings;

/** The features whose gesture was made count as tried. */
const keep = (tour: TourState) =>
  changeDiscovery((r) => discoveryTried(discoveryTour(r), ...triesMade(tour)));

const toSetup = () => router.replace("/setup/start-day");
/** Back where it was opened from, at the row that was pressed. */
const toDiscover = () =>
  router.canGoBack() ? router.back() : router.replace("/decouvrir");

export function TourRoute() {
  const { again } = useLocalSearchParams<{ again?: string }>();
  const settings = useStoreView(settingsOf);
  const { colors } = useTheme();
  const [replay, setReplay] = useState<boolean | null>(null);
  if (replay === null && settings)
    setReplay(
      tourReplayed(setupStateOf(settings), { again: again !== undefined }),
    );
  if (replay === null)
    return <View style={{ flex: 1, backgroundColor: colors.surface }} />;
  return (
    <TourScreen
      replay={replay}
      onSkip={(tour) => {
        keep(tour);
        if (replay) toDiscover();
        else toSetup();
      }}
      onEnd={() => {
        keep({ ...TOUR_START, gesture: TOUR_END });
        seeTips();
      }}
      onPrepare={toSetup}
      // This run opens nothing more (`useFirstRun`); the next opens setup.
      onLater={() => router.dismissTo("/")}
      onLeave={toDiscover}
    />
  );
}
