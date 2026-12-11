// Home's _Le point de la semaine_ banner, live (home.md § Banners, priority
// 3): `homeCheckIn` on the cache at the clock's current minute, so it shows
// at the reminder's time and leaves at the end of Monday with Home open, and
// goes at once when the week is marked done (the cache changes).
import type { CheckInBanner, IsoDate } from "@pocket/shared";
import { useEffect, useMemo, useState } from "react";
import type { LocalData } from "@/data/view";
import { homeCheckIn } from "./checkin-model";

/** The clock, as of the last whole minute; re-rendered on each new one. */
export function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const at = new Date();
      setNow(at);
      timer = setTimeout(tick, 60_000 - (at.getTime() % 60_000) + 50);
    };
    timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    return () => clearTimeout(timer);
  }, []);
  return now;
}

export function useCheckInBanner(
  data: LocalData,
  today: IsoDate,
): CheckInBanner | null {
  const now = useMinuteClock();
  const minute = Math.floor(now.getTime() / 60_000);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `minute` stands for `now`
  return useMemo(() => homeCheckIn(data, today, now), [data, today, minute]);
}
