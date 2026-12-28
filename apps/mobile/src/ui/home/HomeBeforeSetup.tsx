// Home before setup is done, as locked (docs/design/prototypes/decouverte):
// one slip in the mouth of a dry pocket, and nothing to choose between yet: no
// other month, and no Add (`beforeSetup`). The slip is Home's own; the figure
// is the one the tour empties.
import {
  budgetMonthOf,
  type Cents,
  capitalize,
  HOME_COPY,
  type IsoDate,
  type MonthStartRule,
  monthName,
  monthOf,
  monthSwitcherText,
  parseMonthKey,
  type SlipView,
  setupSlip,
  stackSlips,
} from "@pocket/shared";
import { lock, space } from "@pocket/tokens";
import { type ReactNode, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { TitleHeader } from "../bars/Headers";
import { objectTextStyle, Pocket, SlipStack } from "../objects";
import { Arrival, Arrive } from "../system/Arrive";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useTheme } from "../theme";
import { tourLock } from "../tour/lock";
import { TourFigure } from "../tour/TourFigure";

/** The month the budget is in, once step 1 has said when one starts; else the calendar's. */
function monthWords(today: IsoDate, rules: MonthStartRule[]) {
  if (rules.length > 0) {
    const month = budgetMonthOf(today, rules);
    const text = monthSwitcherText(month, today, rules);
    return { title: text.title, range: text.range };
  }
  const [, month] = parseMonthKey(monthOf(today));
  return { title: capitalize(monthName(month, "long")), range: null };
}

/** One slip, with nothing more to say of it. */
const nothing = () => {};
const tall = () => true;

export function HomeBeforeSetup({
  today,
  rules,
  begun,
  settings,
  onOpen,
}: {
  today: IsoDate;
  rules: MonthStartRule[];
  /** Its first step is saved: _Reprendre_. */
  begun: boolean;
  /** _Réglages_, in the header. */
  settings: ReactNode;
  onOpen: () => void;
}) {
  const { pocket } = useTheme();
  const [room, setRoom] = useState(0);
  const { title, range } = monthWords(today, rules);
  const slips = useMemo(() => {
    const slip: SlipView = {
      id: "setup",
      key: "tip",
      more: null,
      ...setupSlip(begun),
    };
    return stackSlips([slip]);
  }, [begun]);
  return (
    <Screen
      tab="index"
      header={<TitleHeader title={title} subtitle={range} actions={settings} />}
    >
      <ScreenScrollView>
        <Arrival>
          <Arrive index={0} style={styles.page}>
            <Pocket
              slips={
                <SlipStack
                  slips={slips}
                  tall={tall}
                  onAct={() => {
                    onOpen();
                    return false;
                  }}
                  onChoice={nothing}
                  onMore={nothing}
                  onAll={nothing}
                />
              }
              pages={[
                {
                  key: "month",
                  name: HOME_COPY.heroLabel,
                  content: (
                    <View
                      onLayout={(e) => setRoom(e.nativeEvent.layout.width)}
                      style={styles.month}
                    >
                      <Text
                        accessibilityRole="header"
                        style={[
                          objectTextStyle("name"),
                          styles.label,
                          { color: pocket.onBrand },
                        ]}
                      >
                        {HOME_COPY.heroLabel}
                      </Text>
                      <TourFigure
                        value={0 as Cents}
                        look="dry"
                        held={false}
                        scope={0}
                        drying={false}
                        room={room}
                      />
                    </View>
                  ),
                },
              ]}
            />
          </Arrive>
        </Arrival>
      </ScreenScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Home's own (`HomeContent`).
  page: { paddingTop: space[2], paddingHorizontal: space[4] },
  // The lock closes a dry pocket sooner under its figure than the app's own
  // foot (`Pocket`: 6 for the dots, then 40).
  month: { marginBottom: tourLock.front.foot - space["1half"] - space[10] },
  label: {
    paddingTop: lock.space.cardTop,
    paddingHorizontal: space[5],
  },
});
