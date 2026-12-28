// Gesture 4's own small sheet: a price to slide, and what the month says.
// Nothing is saved. Each opening is a new test.
import {
  TOUR_COPY as C,
  type Cents,
  formatMoney,
  pocketPath,
  TOUR_PRICE,
  type TourState,
  tourTest,
} from "@pocket/shared";
import { corner, size, space, type } from "@pocket/tokens";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { heroFamily } from "../fonts";
import { objectTextStyle } from "../objects/object-type";
import { widenSeparators } from "../pocket/MoneyText";
import { createSettler, SETTLE_MS } from "../pocket/result-strip";
import { FormSheet, SheetButton } from "../system/FormSheet";
import { useTheme } from "../theme";
import { useAcross } from "./across";
import { tourLock } from "./lock";
import { priceAt } from "./tour-logic";

const { min, max, start } = TOUR_PRICE;
/** One of TalkBack's steps: the finger's would take a hundred. */
const byVoice: Cents = 5_000;

export function TestSheet({
  tour,
  onTested,
  onClose,
}: {
  tour: TourState;
  onTested: () => void;
  onClose: () => void;
}) {
  const { colors, pocket } = useTheme();
  const [price, setPrice] = useState<Cents>(start);
  // _Compris_, once the sheet has gone.
  const understood = useRef(false);
  const { ok, verdict, detail } = tourTest(tour, price);
  // The hint isn't an answer: only the two payments are said with it.
  const spoken = ok ? verdict : `${verdict} ${detail}`;
  // Said once the price stops moving, not at every euro.
  const [settler] = useState(() =>
    createSettler<string>(SETTLE_MS, (text) =>
      AccessibilityInfo.announceForAccessibility(text),
    ),
  );
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    settler.push(spoken);
  }, [settler, spoken]);
  useEffect(() => settler.cancel, [settler]);
  return (
    <FormSheet
      cross
      title={C.test}
      dirty={false}
      onClose={() => (understood.current ? onTested() : onClose())}
      action={(close) => (
        <SheetButton
          object
          foot
          label={C.understood}
          onPress={() => {
            understood.current = true;
            close();
          }}
        />
      )}
    >
      <View>
        <Text
          importantForAccessibility="no"
          style={[styles.price, { color: colors.onSurface }]}
        >
          {widenSeparators(formatMoney(price), PRICE)}
        </Text>
        <PriceSlider price={price} onPrice={setPrice} />
        <View style={styles.answer}>
          <Text style={[styles.verdict, { color: colors.onSurface }]}>
            {widenSeparators(verdict, VERDICT)}
          </Text>
        </View>
        <Text style={[HINT, styles.hint, { color: pocket.pencil }]}>
          {widenSeparators(detail, HINT)}
        </Text>
      </View>
    </FormSheet>
  );
}

const THUMB = tourLock.sheet.thumb;
/** The thumb is a small pocket. */
const SHAPE = pocketPath({
  width: THUMB,
  height: THUMB,
  topRadius: corner.small,
  depth: THUMB / 2,
});

function PriceSlider({
  price,
  onPrice,
}: {
  price: Cents;
  onPrice: (price: Cents) => void;
}) {
  const { colors, pocket } = useTheme();
  const across = useAcross({
    inset: THUMB / 2,
    onAt: (ratio) => onPrice(priceAt(ratio)),
    onStep: (by) => onPrice(Math.max(min, Math.min(max, price + by * byVoice))),
  });
  const at = `${((price - min) / (max - min)) * 100}%` as const;
  return (
    <View
      {...across}
      accessibilityLabel={C.price}
      accessibilityValue={{
        min: min / 100,
        max: max / 100,
        now: price / 100,
        text: `${price / 100} euros`,
      }}
      style={styles.slider}
    >
      <View
        pointerEvents="none"
        style={[styles.rail, { backgroundColor: colors.surfaceContainer }]}
      >
        <View
          style={[
            styles.fill,
            { width: at, backgroundColor: pocket.heroSwipe },
          ]}
        />
      </View>
      <View pointerEvents="none" style={styles.travel}>
        <Svg
          width={THUMB}
          height={THUMB + size.pressDepth}
          style={[styles.thumb, { left: at }]}
        >
          <Path d={SHAPE} y={size.pressDepth} fill={pocket.pressBasePrimary} />
          <Path d={SHAPE} fill={pocket.brand} />
        </Svg>
      </View>
    </View>
  );
}

const PRICE = {
  fontFamily: heroFamily("real"),
  fontSize: type.amount.entryPane.fontSize,
  lineHeight: tourLock.sheet.price,
};
const VERDICT = objectTextStyle("sheetHero");
const HINT = { ...objectTextStyle("detail"), lineHeight: space[5] };

const styles = StyleSheet.create({
  price: {
    ...PRICE,
    paddingTop: space[1],
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  slider: {
    height: size.touchTarget,
    justifyContent: "center",
    marginTop: space[1],
    marginBottom: size.spendingBarGap,
  },
  rail: {
    height: tourLock.sheet.rail,
    borderRadius: tourLock.sheet.rail / 2,
    overflow: "hidden",
  },
  fill: { height: tourLock.sheet.rail },
  // The thumb stays whole at both ends.
  travel: {
    position: "absolute",
    left: 0,
    right: THUMB,
    height: THUMB,
    top: (size.touchTarget - THUMB) / 2,
  },
  thumb: { position: "absolute" },
  answer: { minHeight: tourLock.sheet.verdict, justifyContent: "center" },
  verdict: { ...VERDICT, textAlign: "center" },
  hint: { minHeight: space[5], textAlign: "center" },
});
