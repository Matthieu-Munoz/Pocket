import { type IsoDate, POCKET_TIME_ZONE, todayIn } from "@pocket/shared";

/** Paris midnight is on a UTC hour, even on the two days the clocks change.
 * Re-arm from the corrected wall clock after sleep or a backgrounded tab. */
export function watchHomeDay(offset: number, setDay: (day: IsoDate) => void) {
  const hour = 3600000;
  let timer: ReturnType<typeof setTimeout>;
  function refresh() {
    clearTimeout(timer);
    const now = Date.now() + offset;
    setDay(todayIn(POCKET_TIME_ZONE, new Date(now)));
    timer = setTimeout(refresh, hour - (now % hour));
  }
  refresh();
  window.addEventListener("focus", refresh);
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    clearTimeout(timer);
    window.removeEventListener("focus", refresh);
    window.removeEventListener("pageshow", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}
