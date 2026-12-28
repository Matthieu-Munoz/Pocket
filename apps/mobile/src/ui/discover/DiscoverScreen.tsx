// _Découvrir Pocket_ (onboarding design § Découvrir Pocket), as locked
// (docs/design/prototypes/decouverte): the tour again, then every feature
// under its section, each row opening its real place. What was tried is in
// ink, the rest in pencil. No count.
import {
  DISCOVER_COPY as C,
  FEATURES,
  type Feature,
  type FeatureKey,
  type LocalState,
  triedFeatures,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { deviceToday } from "@/data/today";
import { useKeptPhrase } from "@/keys/kept-phrase";
import { pencilTextStyle, textStyle } from "../fonts";
import { openNewLine } from "../home/line-routes";
import { PurchaseSheet } from "../home/PurchaseSheet";
import { purchaseData } from "../home/purchase";
import { useTodayBundle } from "../home/store-data";
import { objectSize, objectTextStyle, textCut } from "../objects/object-type";
import { useStoreView } from "../plan/pocket-store";
import { Arrival, Arrive } from "../system/Arrive";
import { Icon, type SymbolName } from "../system/Icon";
import { PocketShape } from "../system/PocketShape";
import { RingPressable } from "../system/RingPressable";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useTheme } from "../theme";
import { tourLock } from "../tour/lock";
import { useDiscovery } from "./device-record";
import { type FeaturePlace, featurePlace } from "./places";

type Opened = Exclude<FeaturePlace, { sheet: "test" }>;

function goTo(place: Opened): void {
  // One set of tabs, one Réglages: this page closes over them.
  if ("down" in place) router.dismissTo(place.down);
  // Not `push`: a double tap would stack two of them.
  else if ("over" in place) router.navigate(place.over as "/add");
  else openNewLine(place.line);
}

const goBack = () =>
  router.canGoBack() ? router.back() : router.replace("/settings");

const again = () =>
  router.navigate({ pathname: "/tour", params: { again: "1" } });

/** `/decouvrir` on this phone: its record, its store, its 12 words. */
export function DiscoverRoute() {
  const today = deviceToday();
  const record = useDiscovery();
  const kept = useKeptPhrase();
  const words = Boolean(kept);
  const wordsNoted = kept?.noted === true && !kept.doubted && !kept.waits;
  const read = useStoreView(
    useCallback(
      (state: LocalState) => ({
        tried: triedFeatures(state, record, { wordsNoted }),
        place: (key: FeatureKey) => featurePlace(key, { state, today, words }),
      }),
      [record, wordsNoted, today, words],
    ),
  );
  const [testing, setTesting] = useState(false);
  const open = (key: FeatureKey) => {
    const place = read?.place(key);
    if (!place) return;
    if ("sheet" in place) setTesting(true);
    else goTo(place);
  };
  return (
    <Screen title={C.title} onBack={goBack}>
      <ScreenScrollView contentContainerStyle={styles.page}>
        <Arrival ready>
          <Arrive index={0}>
            <Again />
          </Arrive>
          {FEATURES.map(({ title, features }, i) => (
            <Arrive key={title} index={i + 1}>
              <SectionTitle>{title}</SectionTitle>
              {features.map((feature, at) => (
                <FeatureRow
                  key={feature.key}
                  feature={feature}
                  first={at === 0}
                  tried={read?.tried.has(feature.key) ?? false}
                  onOpen={read ? () => open(feature.key) : null}
                />
              ))}
            </Arrive>
          ))}
        </Arrival>
      </ScreenScrollView>
      {testing ? <Test onClose={() => setTesting(false)} /> : null}
    </Screen>
  );
}

/** _Tester un achat_, over this page: each press is a new test. */
function Test({ onClose }: { onClose: () => void }) {
  const data = useTodayBundle(purchaseData);
  return data ? <PurchaseSheet data={data} onClose={onClose} /> : null;
}

/** _Refaire le tour_: a small pocket. */
function Again() {
  const { pocket } = useTheme();
  return (
    <>
      <RingPressable
        ring={{ radius: corner.pocket, color: pocket.onBrand, inside: true }}
        accessibilityRole="button"
        accessibilityLabel={`${C.again}, ${C.againDetail}`}
        onPress={again}
      >
        <PocketShape
          tone="brand"
          topRadius={corner.pocket}
          depth={tourLock.again.arc}
          style={styles.again}
        >
          <Icon name="replay" color={pocket.onBrand} />
          <View style={styles.words}>
            <Text style={[styles.againTitle, { color: pocket.onBrand }]}>
              {C.again}
            </Text>
            <Text style={[styles.againDetail, { color: pocket.brandPencil }]}>
              {C.againDetail}
            </Text>
          </View>
        </PocketShape>
      </RingPressable>
      <Text style={[styles.help, { color: pocket.pencil }]}>{C.help}</Text>
    </>
  );
}

function SectionTitle({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[styles.section, { color: colors.onSurface }]}
    >
      {children}
    </Text>
  );
}

function FeatureRow({
  feature,
  first,
  tried,
  onOpen,
}: {
  feature: Feature;
  first: boolean;
  tried: boolean;
  /** Null until the store can be read: the row waits where it will be. */
  onOpen: (() => void) | null;
}) {
  const { colors, pocket } = useTheme();
  const { key, icon, title, detail } = feature;
  return (
    <RingPressable
      testID={`open-${key}`}
      ring={{ radius: corner.small, inside: true }}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${detail}${tried ? `, ${C.tried}` : ""}`}
      disabled={onOpen === null}
      onPress={onOpen ?? undefined}
      style={[
        styles.row,
        !first && {
          borderTopWidth: size.hairline,
          borderTopColor: pocket.rule,
        },
      ]}
    >
      <Icon name={icon as SymbolName} color={pocket.pencil} />
      <View style={styles.words}>
        <Text
          testID={`feature-${key}`}
          style={
            // Not tried yet: in pencil, the app's code for what isn't done.
            tried
              ? [styles.tried, { color: colors.onSurface }]
              : [styles.untried, { color: pocket.pencil }]
          }
        >
          {title}
        </Text>
        <Text style={[styles.detail, { color: pocket.pencil }]}>{detail}</Text>
      </View>
      <Icon name="chevron_right" size={size.iconDense} color={pocket.pencil} />
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  page: {
    width: "100%",
    maxWidth: size.dialogMaxWidth,
    alignSelf: "center",
    paddingHorizontal: space[4],
    paddingBottom: space[8],
  },
  again: {
    flexDirection: "row",
    alignItems: "center",
    gap: tourLock.again.over,
    paddingTop: tourLock.again.over,
    paddingHorizontal: space[5],
    paddingBottom: tourLock.again.under,
  },
  words: { flex: 1 },
  againTitle: objectTextStyle("sectionTitle"),
  againDetail: { ...objectTextStyle("detail"), lineHeight: space[6] },
  help: {
    ...objectTextStyle("labelLoose"),
    lineHeight: space[5] + size.hairline,
    marginTop: tourLock.again.over,
    marginHorizontal: space[1],
  },
  section: {
    ...objectSize("name"),
    fontFamily: textCut(600),
    lineHeight: space[6],
    marginTop: space[5],
    marginHorizontal: space[1],
    marginBottom: space.half,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: size.listOneLine,
    paddingVertical: size.spendingBarGap,
    paddingHorizontal: space["1half"],
  },
  tried: { ...textStyle("bodyLarge"), fontFamily: textCut(550) },
  untried: pencilTextStyle("bodyLarge"),
  detail: { ...objectTextStyle("detail"), lineHeight: space[4] + space.half },
});
