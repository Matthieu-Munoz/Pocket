"use client";
// Home on the browser's store (local-first plan, Task WT1): the skeleton
// until the store opens, then `homeBundle` for the month asked, recomputed
// on every change of the records (a write here, another tab's, a pull).
import type { IsoDateTime } from "@pocket/shared";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "@/lib/route";
import { StoreGated, storeGate } from "@/local/gate";
import {
  useBundle,
  useClockOffset,
  usePinnedToday,
  useStoreActions,
  useStoreSelect,
  useToday,
} from "@/local/react";
import { useAutomaticEntries } from "@/local/run";
import { SettlingAmounts } from "@/ui/system/cross-fade";
import { RowFades } from "@/ui/system/row-fades";
import { HomeBeforeSetup } from "./home-before-setup";
import { watchHomeDay } from "./home-clock";
import { homeData, homeMonthParam } from "./home-data";
import { HomeScreen } from "./home-screen";
import { HomeFailed, HomeSkeleton } from "./home-skeleton";

/** Read the month locally so returning Home needs no per-request payload. */
export function HomeQuery() {
  const values = useSearchParams().getAll("month");
  return <HomeRoute month={values.length > 1 ? values : values[0]} />;
}

export function HomeRoute({ month }: { month: string | string[] | undefined }) {
  // This browser holds nothing yet and the server doesn't answer: Home has
  // its own words for it (home.md § States). A store that can't open keeps
  // the gate's.
  const unreachable = useStoreSelect(
    (s) => storeGate(s.phase, s.sync) === "unreachable",
  );
  const { syncNow } = useStoreActions();
  if (unreachable) return <HomeFailed onRetry={syncNow} />;
  return (
    <StoreGated fallback={<HomeSkeleton />}>
      {() => <HomeOnStore month={month} />}
    </StoreGated>
  );
}

function HomeOnStore({ month }: { month: string | string[] | undefined }) {
  const pinned = usePinnedToday();
  const offset = useClockOffset();
  const [day, setDay] = useState(useToday());
  useEffect(() => {
    if (!pinned) return watchHomeDay(offset, setDay);
  }, [pinned, offset]);
  const today = pinned ?? day;
  // The check-in banner's clock: the page's opening, as a load was, at the
  // store's corrected clock (R4).
  // biome-ignore lint/correctness/useExhaustiveDependencies: refresh check-in time as the day turns
  const now = useMemo(
    () => new Date(Date.now() + offset).toISOString() as IsoDateTime,
    [offset, today],
  );
  const asked = homeMonthParam(month);
  useAutomaticEntries(today);
  const data = useBundle(
    (state) => homeData(state, { today, month: asked, now }),
    [today, asked, now],
  );
  if (!data) return <HomeSkeleton />;
  if (data.kind === "setup") return <HomeBeforeSetup data={data} />;
  return (
    <SettlingAmounts scope={data.info.month}>
      {/* A hidden list (the figure's detail, closed) has no row to fade. */}
      <RowFades scope={data.info.month} rows="li, [data-row]" own>
        <HomeScreen data={data} />
      </RowFades>
    </SettlingAmounts>
  );
}
