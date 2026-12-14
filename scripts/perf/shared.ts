// perf:shared (Phase 7, Task F1): the shared compute both apps run on every
// read, timed in Node over the synthetic year and five years built by
// commands. `packages/db/node_modules/.bin/tsx scripts/perf/shared.ts
// [--runs 15] [--only home,plan]`: one line per function and world, the
// median and the slowest run in ms, after one warm-up run.
import { exportDataFrom } from "../../packages/shared/src/commands/export";
import type { MonthKey } from "../../packages/shared/src/domain/primitives";
import { exportZip } from "../../packages/shared/src/export";
import { activityBundle } from "../../packages/shared/src/views/activity";
import {
  aheadBundle,
  aheadYearOf,
} from "../../packages/shared/src/views/ahead";
import { checkInBundle } from "../../packages/shared/src/views/checkin";
import { closeBundle } from "../../packages/shared/src/views/close";
import { homeBundle } from "../../packages/shared/src/views/home";
import { monthInputFor } from "../../packages/shared/src/views/month-input";
import { planBundle } from "../../packages/shared/src/views/plan";
import { reportsBundle } from "../../packages/shared/src/views/reports";
import { fiveYearWorld, type PerfWorld, yearWorld } from "./worlds";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const RUNS = Number(flag("runs") ?? 15);
const ONLY = flag("only")?.split(",");

type Case = { name: string; run: (w: PerfWorld) => unknown };

const previous = (w: PerfWorld): MonthKey => {
  const [y, m] = w.month.split("-").map(Number) as [number, number];
  return (
    m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`
  ) as MonthKey;
};

const CASES: Case[] = [
  { name: "monthInputFor", run: (w) => monthInputFor(w.state, w.month) },
  {
    name: "homeBundle",
    run: (w) =>
      homeBundle(w.state, { today: w.today, now: `${w.today}T18:00:00.000Z` }),
  },
  {
    name: "planBundle",
    run: (w) => planBundle(w.state, { today: w.today, month: w.month }),
  },
  {
    name: "activityBundle",
    run: (w) => activityBundle(w.state, { today: w.today, query: {} }),
  },
  {
    name: "activityBundle (search)",
    run: (w) =>
      activityBundle(w.state, { today: w.today, query: { q: "Achat" } }),
  },
  {
    name: "closeBundle",
    run: (w) => closeBundle(w.state, { today: w.today, month: previous(w) }),
  },
  { name: "aheadBundle", run: (w) => aheadBundle(w.state, { today: w.today }) },
  { name: "year grid", run: (w) => aheadYearOf(w.state, {}, w.today) },
  {
    name: "reportsBundle",
    run: (w) => reportsBundle(w.state, { today: w.today }),
  },
  {
    name: "checkInBundle",
    run: (w) => checkInBundle(w.state, { today: w.today }),
  },
  { name: "exportDataFrom", run: (w) => exportDataFrom(w.state) },
  { name: "exportZip", run: (w) => exportZip(exportDataFrom(w.state)) },
];

function time(run: () => unknown): number {
  const t0 = performance.now();
  run();
  return performance.now() - t0;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
}

const t0 = performance.now();
const worlds = [yearWorld(), fiveYearWorld()];
console.log(
  `worlds built in ${Math.round(performance.now() - t0)} ms: ${worlds
    .map((w) => `${w.name} ${w.records} records, today ${w.today}`)
    .join("; ")}`,
);
console.log(`node ${process.version}, ${RUNS} runs after one warm-up, ms`);
console.log("case | world | median | max");
for (const c of CASES) {
  if (ONLY && !ONLY.some((o) => c.name.startsWith(o))) continue;
  for (const w of worlds) {
    c.run(w);
    const runs = Array.from({ length: RUNS }, () => time(() => c.run(w)));
    console.log(
      `${c.name} | ${w.name} | ${median(runs).toFixed(1)} | ${Math.max(...runs).toFixed(1)}`,
    );
  }
}
