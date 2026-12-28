// Rapports on Android (D14.2; docs/design/screens/reports.md, the lock in
// docs/design/prototypes/rapports): a view of the Plan tab
// (`/plan?view=reports`, the dock keeping Plan selected), opened from Plan's
// list beside Abonnements. The header arrow and Android Back go to Plan's
// lines. Read from the local store, so it reads the same offline; _Prévoir_
// saves locally and syncs later.
//
// Motion (docs/design/motion/references/reports-close-redesign.md):
// `reports.chart.open-the-report` (at rest), `reports.chart.select-a-month`
// (ReportsPocket), `reports.month.change-the-breakdown-month` and
// `reports.detail.choose-a-group-bar-or-hors-plan` (ReportsBars). What wasn't
// planned over the months and in the one read take each other's place with a
// fade. Reduced motion: fades alone.
import {
  REPORTS_COPY as C,
  euroAverage,
  formatMoney,
  type Id,
  type IsoDate,
  type LocalState,
  type MonthKey,
  monthWord,
  type ReportBar,
  rapportsBarLines,
  rapportsSince,
  rapportsView,
  type UnplannedHabit,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BackHandler, StyleSheet, View } from "react-native";
import { UNPLANNED } from "../activity/filters";
import { DiscoveryMouth } from "../discover/DiscoveryMouth";
import { keepTried } from "../discover/tried";
import { textStyle } from "../fonts";
import { openOperations } from "../home/line-routes";
import { useTodayStore } from "../home/store-data";
import { EmptyState } from "../pocket/EmptyState";
import { MoneyInText } from "../pocket/MoneyInText";
import { Arrival, Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { Refreshable } from "../system/Refreshable";
import { Screen, ScreenScrollView } from "../system/Screen";
import { SharedAxis } from "../system/SharedAxis";
import { StoreGate } from "../system/StoreGate";
import { useTheme } from "../theme";
import { PanelRows, ReportsBar, useOneOpen } from "./ReportsBars";
import { ReportsPocket } from "./ReportsPocket";
import {
  MonthUnplannedSection,
  PrevoirSheet,
  SectionTitle,
  UnplannedSection,
} from "./ReportsUnplanned";
import {
  barsText,
  closeSlip,
  firstReportText,
  footText,
  habitKey,
  lateText,
  monthUnplannedText,
  type PanelRow,
  panelRows,
  pocketText,
  type ReportsRead,
  readAt,
  reportsRead,
  unplannedText,
} from "./reports-model";

/** The header arrow and Android Back: Plan's lines. */
export function backToPlan(): void {
  // The month another screen asked for (`openReports`) goes with it.
  router.setParams({ view: "lines", month: undefined, asked: undefined });
}

const openClose = (month: MonthKey) =>
  router.push({ pathname: "/close/[month]", params: { month } });

/** The habits and one month's purchases swap where they are. */
const inPlace = () => 0 as const;

/** The store's read, wrapped so "no rules yet" isn't "still opening". */
const read = (state: LocalState, today: IsoDate) => ({
  read: reportsRead(state, today),
});

export function ReportsScreen() {
  useEffect(() => keepTried("reports"), []);
  const { data, failed } = useTodayStore(read);
  // A closed month's _Voir dans les rapports_ asks for that month (HZ-76),
  // each time anew: the page may have been left on another.
  const { month, asked: request } = useLocalSearchParams<{
    month?: string;
    asked?: string;
  }>();
  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener("hardwareBackPress", () => {
        backToPlan();
        return true;
      });
      return () => listener.remove();
    }, []),
  );
  return (
    <Screen tab="plan" title={C.title} onBack={backToPlan} backLabel={C.back}>
      <StoreGate data={data} failed={failed}>
        {({ read }) => {
          if (!read) return null;
          const asked = read.bundle.months.findIndex((m) => m.month === month);
          return (
            <Reports
              key={`${month ?? "all"}:${request ?? ""}`}
              read={read}
              initial={asked < 0 ? null : asked}
            />
          );
        }}
      </StoreGate>
    </Screen>
  );
}

/** The page; `initial` is the month read when it first draws. */
export function Reports({
  read,
  initial = null,
  openBar = null,
}: {
  read: NonNullable<ReportsRead>;
  initial?: number | null;
  /** The bar open when it first draws (tests). */
  openBar?: ReportBar | null;
}) {
  const { pocket } = useTheme();
  const { months, nextMonth } = read.bundle;
  const current = months.at(-1)?.month ?? nextMonth.month;
  const [index, setIndex] = useState<number | null>(initial);
  const reading = index === null ? null : (months[index]?.month ?? null);
  const view = useMemo(() => rapportsView(months, reading), [months, reading]);
  const bars = useOneOpen(openBar);
  const [sheet, setSheet] = useState<UnplannedHabit | null>(null);
  const ink = { color: pocket.ink };

  if (view.firstMonth)
    return (
      <Arrival>
        <Arrive index={0} style={styles.page}>
          <EmptyState
            variant="lock"
            title={firstReportText(current)}
            action={
              <Button
                variant="tonal"
                label={C.seeCurrent}
                onPress={() => router.navigate("/")}
              />
            }
          />
        </Arrive>
      </Arrival>
    );

  const pocketWords = pocketText(view, current);
  const unplanned = unplannedText(view, read.scheduled);
  const month = monthUnplannedText(view);
  const late = lateText(view);
  const closed = months.filter((m) => m.status === "closed");
  const read1 = reading ? months.find((m) => m.month === reading) : undefined;
  const income = read1
    ? read1.income
    : euroAverage(
        closed.map((m) => m.income),
        closed.length,
      );
  const since = rapportsSince(months);
  // Keep the tab's own search and month intact. A panel's synthetic
  // Restes du mois row isn't a line.
  const seeOperations = (report: ReportBar) => {
    const lines =
      report === "unplanned"
        ? []
        : rapportsBarLines(months, report, reading).map((l) => l.lineId);
    router.push({
      pathname: "/activity/history",
      params: {
        report,
        ...(lines.length ? { lines: lines.join(",") } : {}),
        ...(reading ? { month: reading } : since ? { since } : {}),
      },
    });
  };
  // A row of an opened bar: its own operations, of the month read or of every
  // month shown; _Restes du mois_, the close they came from.
  const leads = (row: PanelRow): (() => void) | null => {
    if (row.id === "leftovers")
      return read1?.status === "closed" ? () => openClose(read1.month) : null;
    if (reading) return () => openOperations(row.id as Id, reading);
    if (row.id === UNPLANNED) return () => seeOperations("unplanned");
    return () =>
      router.push({
        pathname: "/activity/history",
        params: { line: row.id, ...(since ? { since } : {}) },
      });
  };
  return (
    <Refreshable>
      <ScreenScrollView
        nestedScrollEnabled
        contentContainerStyle={styles.content}
      >
        <Arrival>
          <Arrive index={0}>
            <ReportsPocket
              view={view}
              text={pocketWords}
              index={index}
              read={(i) => setIndex(readAt(i, months.length))}
              slip={closeSlip(view)}
              discovery={(figure) => (
                <DiscoveryMouth screen="reports" figure={figure} />
              )}
              onClose={openClose}
            />
          </Arrive>
          <View style={styles.section}>
            <Arrive index={1}>
              <SectionTitle
                title={C.where(formatMoney(income))}
                perMonth={reading === null}
              />
            </Arrive>
            {barsText(view).map((b, i) => (
              <Arrive key={b.bar} index={2 + i}>
                <ReportsBar
                  name={b.name}
                  hint={b.usual}
                  icon={b.icon}
                  color={b.color}
                  level={b.level}
                  amount={b.amount}
                  spoken={b.spoken}
                  open={bars.open === b.bar}
                  onToggle={() => bars.toggle(b.bar)}
                >
                  <PanelRows
                    rows={panelRows(read, b.bar, reading)}
                    reading={index}
                    leads={leads}
                  />
                  <View style={styles.actions}>
                    <Button
                      object
                      variant="tonal"
                      label={
                        reading
                          ? C.seeMonth(monthWord(reading))
                          : C.seeOperations
                      }
                      onPress={() => seeOperations(b.bar)}
                    />
                  </View>
                </ReportsBar>
              </Arrive>
            ))}
            <Arrive index={6}>
              <MoneyInText style={[textStyle("bodyMedium"), styles.foot, ink]}>
                {footText(view)}
              </MoneyInText>
              {late ? (
                <MoneyInText style={[textStyle("bodyMedium"), ink]}>
                  {late}
                </MoneyInText>
              ) : null}
            </Arrive>
          </View>
          <Arrive index={7}>
            <SharedAxis at={reading ? "one" : "all"} direction={inPlace}>
              {unplanned ? (
                <UnplannedSection
                  text={unplanned}
                  onPlan={(h) => setSheet(h.habit)}
                />
              ) : null}
              {month ? <MonthUnplannedSection text={month} /> : null}
            </SharedAxis>
          </Arrive>
        </Arrival>
        {sheet ? (
          <PrevoirSheet
            habit={sheet}
            read={read}
            onClose={() => setSheet(null)}
            available={
              !!unplanned?.habits.some(
                (h) => h.key === habitKey(sheet) && h.button,
              )
            }
          />
        ) : null}
      </ScreenScrollView>
    </Refreshable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    paddingHorizontal: space[4],
    paddingTop: space["1half"],
    paddingBottom: space[6],
  },
  section: { marginTop: space[6] },
  actions: { flexDirection: "row", flexWrap: "wrap" },
  foot: { marginTop: space[2] },
});
