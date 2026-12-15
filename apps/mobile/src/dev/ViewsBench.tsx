// The shared views timed on this phone's engine (Phase 7, Task F2), behind
// `pocket://dev/store-bench?mode=views&runs=5`: a developer page (never in a published
// build, so its few words aren't in 09-content). It opens the store bench's
// database (`pocket-bench.db`, the vectors' test key) as the bench does,
// then builds each screen's bundle once to warm up and `runs` times more,
// and logs `POCKET_BENCH views <bundle> median=<ms> max=<ms>` for adb.
import {
  activityBundle,
  aheadBundle,
  closeBundle,
  hexToBytes,
  homeBundle,
  type IsoDate,
  type LocalState,
  type MonthKey,
  monthInputFor,
  planBundle,
  reportsBundle,
} from "@pocket/shared";
import { CRYPTO_VECTORS } from "@pocket/shared/crypto/vectors";
import { space } from "@pocket/tokens";
import { useLocalSearchParams } from "expo-router";
import { openDatabaseSync } from "expo-sqlite";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { cryptoProvider } from "@/crypto/provider";
import { openBench } from "@/data/local-store/bench";
import { createSqliteAdapter } from "@/data/local-store/sqlite-adapter";
import { textStyle } from "@/ui/fonts";
import { Screen } from "@/ui/system/Screen";
import { useTheme } from "@/ui/theme";

/** The bench store's day (`openBench`'s today) and its budget month. */
const TODAY = "2026-12-13" as IsoDate;
const MONTH = "2026-12" as MonthKey;

const CASES: [string, (state: LocalState) => unknown][] = [
  ["monthInputFor", (s) => monthInputFor(s, MONTH)],
  ["home", (s) => homeBundle(s, { today: TODAY })],
  ["plan", (s) => planBundle(s, { today: TODAY, month: MONTH })],
  ["activity", (s) => activityBundle(s, { today: TODAY, query: {} })],
  ["search", (s) => activityBundle(s, { today: TODAY, query: { q: "Achat" } })],
  [
    "close",
    (s) => closeBundle(s, { today: TODAY, month: "2026-11" as MonthKey }),
  ],
  ["ahead", (s) => aheadBundle(s, { today: TODAY })],
  ["reports", (s) => reportsBundle(s, { today: TODAY })],
];

/** Each case's median and slowest run, ms. */
export function timeViews(
  state: LocalState,
  runs: number,
  now: () => number,
): { name: string; median: number; max: number }[] {
  return CASES.map(([name, build]) => {
    build(state);
    const times: number[] = [];
    for (let i = 0; i < runs; i++) {
      const t0 = now();
      build(state);
      times.push(now() - t0);
    }
    times.sort((a, b) => a - b);
    return {
      name,
      median: Math.round(times[Math.floor(times.length / 2)] ?? 0),
      max: Math.round(times[times.length - 1] ?? 0),
    };
  });
}

export function ViewsBench() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ runs?: string }>();
  const [lines, setLines] = useState<string[]>([]);

  useEffect(() => {
    const log = (line: string) => {
      console.log(line);
      setLines((all) => [...all, line]);
    };
    const run = async () => {
      const opened = await openBench(
        createSqliteAdapter(openDatabaseSync("pocket-bench.db")),
        cryptoProvider(),
        hexToBytes(CRYPTO_VECTORS.dataKey),
        () => performance.now(),
      );
      try {
        log(`POCKET_BENCH views records=${opened.records}`);
        const runs = Math.max(1, Number(params.runs ?? "5"));
        for (const r of timeViews(opened.store.state, runs, () =>
          performance.now(),
        )) {
          log(`POCKET_BENCH views ${r.name} median=${r.median} max=${r.max}`);
        }
      } finally {
        opened.store.close();
      }
    };
    run().then(
      () => log("POCKET_BENCH done"),
      (error: unknown) =>
        log(
          `POCKET_BENCH error ${error instanceof Error ? error.message : String(error)}`,
        ),
    );
  }, [params.runs]);

  return (
    <Screen title="Views bench">
      <ScrollView contentContainerStyle={styles.page}>
        {lines.map((line, i) => (
          <Text
            // biome-ignore lint/suspicious/noArrayIndexKey: an append-only log
            key={i}
            style={[textStyle("bodyMedium"), { color: colors.onSurface }]}
          >
            {line}
          </Text>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { padding: space[4], gap: space[2] },
});
