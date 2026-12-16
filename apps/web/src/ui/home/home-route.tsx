"use client";
// Home on the browser's store (local-first plan, Task WT1): the skeleton
// until the store opens, then `homeBundle` for the month asked, recomputed
// on every change of the records (a write here, another tab's, a pull).
import { homeBundle, type IsoDateTime } from "@pocket/shared";
import { useEffect, useMemo, useState } from "react";
import { StoreGated } from "@/local/gate";
import {
  useBundle,
  useClockOffset,
  usePinnedToday,
  useToday,
} from "@/local/react";
import { useAutomaticEntries } from "@/local/run";
import { SettlingAmounts } from "@/ui/system/cross-fade";
import { RowFades } from "@/ui/system/row-fades";
import { watchHomeDay } from "./home-clock";
import { homeDataFrom, homeMonthParam } from "./home-local";
import { HomeBeforeSetup, HomeScreen } from "./home-screen";
import { HomeSkeleton } from "./home-skeleton";

export function HomeRoute({ month }: { month: string | string[] | undefined }) {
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
    (state) => homeDataFrom(homeBundle(state, { today, month: asked, now })),
    [today, asked, now],
  );
  if (!data) return <HomeSkeleton />;
  if (data.kind === "setup") {
    return <HomeBeforeSetup resume={data.resume} href={data.href} />;
  }
  return (
    <SettlingAmounts scope={data.info.month}>
      {/* A hidden list (the figure's detail, closed) has no row to fade. */}
      <RowFades scope={data.info.month} rows="li">
        <HomeScreen data={data} />
      </RowFades>
    </SettlingAmounts>
  );
}
