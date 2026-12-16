// Home's _Le point de la semaine_ banner, live (home.md § Banners, priority
// 3): `homeCheckInAt` on the cache at the clock's current minute, its day
// read from that same clock, so it shows at the reminder's time and leaves at
// the end of Monday with Home open, and goes at once when the week is marked
// done (the cache changes).
import type { CheckInBanner } from "@pocket/shared";
import { useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { correctedNow } from "@/data/today";
import type { LocalData } from "@/data/view";
import { homeCheckInAt } from "./checkin-model";

/**
 * The corrected clock (the relay's, R4), as of the last whole minute;
 * re-rendered on each new one.
 */
export function useMinuteClock(): Date {
  const [now, setNow] = useState(correctedNow);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const at = correctedNow();
      setNow(at);
      timer = setTimeout(tick, 60_000 - (at.getTime() % 60_000) + 50);
    };
    timer = setTimeout(tick, 60_000 - (correctedNow().getTime() % 60_000) + 50);
    const resume = AppState.addEventListener("change", (status) => {
      if (status !== "active") return;
      clearTimeout(timer);
      tick();
    });
    return () => {
      clearTimeout(timer);
      resume.remove();
    };
  }, []);
  return now;
}

export function useCheckInBanner(
  data: LocalData,
  now: Date,
): CheckInBanner | null {
  const minute = Math.floor(now.getTime() / 60_000);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `minute` stands for `now`
  return useMemo(() => homeCheckInAt(data, now), [data, minute]);
}
