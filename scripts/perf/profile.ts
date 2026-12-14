// perf:profile: one case over the synthetic year (or `five` years), under
// `--cpu-prof` (`node --cpu-prof --import tsx scripts/perf/profile.ts home five`).

import { activityBundle } from "../../packages/shared/src/views/activity";
import { aheadBundle } from "../../packages/shared/src/views/ahead";
import { homeBundle } from "../../packages/shared/src/views/home";
import { planBundle } from "../../packages/shared/src/views/plan";
import { reportsBundle } from "../../packages/shared/src/views/reports";
import { fiveYearWorld, yearWorld } from "./worlds";

const which = process.argv[2] ?? "home";
const w = process.argv[3] === "five" ? fiveYearWorld() : yearWorld();
const run = {
  home: () => homeBundle(w.state, { today: w.today }),
  plan: () => planBundle(w.state, { today: w.today, month: w.month }),
  activity: () => activityBundle(w.state, { today: w.today, query: {} }),
  search: () =>
    activityBundle(w.state, { today: w.today, query: { q: "Achat" } }),
  ahead: () => aheadBundle(w.state, { today: w.today }),
  reports: () => reportsBundle(w.state, { today: w.today }),
}[which];
if (!run) throw new Error(`unknown case ${which}`);
for (let i = 0; i < 2; i++) run();
