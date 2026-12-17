// Abonnements on Android (subscriptions.md § Android layout): pushed from
// Plan's `autorenew`, a small top app bar with back. The totals (pencil),
// the rows by next payment, each opening its line editor (the line
// whose editor pushed the page goes back to it: `subscriptionRowTap`), and
// the footer sentence. Read from the local store, so it reads offline as
// online; before the store opens, two blocks and three skeleton rows.
import { SUBSCRIPTIONS_COPY } from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { deviceToday } from "@/data/today";
import { COPY } from "../copy";
import { amountTextStyle, textStyle } from "../fonts";
import { useStoreData } from "../home/store-data";
import { EmptyState } from "../pocket/EmptyState";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useTheme } from "../theme";
import { subscriptionRowTap } from "./row-tap";
import { SubscriptionRowItem } from "./SubscriptionRowItem";
import {
  type SubscriptionsView,
  subscriptionsView,
} from "./subscriptions-view";

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/plan");
}

function openLine(id: string, from: string | undefined) {
  const tap = subscriptionRowTap({
    lineId: id,
    from,
    canGoBack: router.canGoBack(),
  });
  if (tap.kind === "back") router.back();
  else router.push({ pathname: "/plan/line/[id]", params: { id: tap.id } });
}

export function SubscriptionsScreen({ from }: { from?: string }) {
  const { data } = useStoreData();
  const view = data ? subscriptionsView(data, deviceToday()) : null;
  return (
    <Screen title={SUBSCRIPTIONS_COPY.title} onBack={goBack}>
      {view === null ? (
        <SubscriptionsSkeleton />
      ) : view.kind === "none" ? (
        <NoSubscriptions />
      ) : (
        <SubscriptionsList view={view} from={from} />
      )}
    </Screen>
  );
}

function NoSubscriptions() {
  const { emptyTitle, emptyBody } = SUBSCRIPTIONS_COPY;
  return <EmptyState icon="autorenew" title={emptyTitle} body={emptyBody} />;
}

function SubscriptionsList({
  view,
  from,
}: {
  view: Extract<SubscriptionsView, { kind: "list" }>;
  from: string | undefined;
}) {
  const theme = useTheme();
  const { totals, note } = view;
  return (
    <ScreenScrollView contentContainerStyle={styles.content}>
      {/* pocket-components § Subscription totals: one stop, heading role. */}
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={totals.spoken}
        style={styles.totals}
      >
        <Text
          style={[
            amountTextStyle("display", "planned"),
            { color: theme.pocket.pencil },
          ]}
        >
          {totals.monthly.replace(/ par mois$/, "")}
        </Text>
        <Text style={[textStyle("bodyLarge"), { color: theme.pocket.pencil }]}>
          par mois en moyenne, {totals.yearly}
        </Text>
        {note ? (
          // The phone drops the bounds from the rows: the note keeps each end.
          <Text
            style={[
              textStyle("bodySmall"),
              { color: theme.colors.onSurfaceVariant },
            ]}
          >
            {note.withEnds}
          </Text>
        ) : null}
        <Text
          style={[
            textStyle("bodyMedium"),
            styles.count,
            { color: theme.colors.onSurfaceVariant },
          ]}
        >
          {totals.count}
        </Text>
      </View>
      <View>
        <Text
          accessibilityRole="header"
          style={[
            textStyle("titleMedium"),
            { marginHorizontal: 16, color: theme.pocket.ink },
          ]}
        >
          Prochains paiements
        </Text>
        {view.items.map((item) => (
          <SubscriptionRowItem
            key={item.row.lineId}
            item={item}
            onPress={() => openLine(item.row.lineId, from)}
          />
        ))}
      </View>
      <Text
        style={[
          textStyle("bodySmall"),
          styles.footer,
          { color: theme.pocket.pencil },
        ]}
      >
        {view.footer}
      </Text>
    </ScreenScrollView>
  );
}

/** Loading (subscriptions.md § States): two blocks for the totals, three skeleton rows. */
function SubscriptionsSkeleton() {
  const { colors } = useTheme();
  const bar = (width: number, height: number) => ({
    width,
    height,
    borderRadius: corner.small,
    backgroundColor: colors.surfaceContainerHigh,
  });
  return (
    <View
      accessible
      accessibilityLabel={COPY.loading}
      style={[styles.content, styles.skeleton]}
    >
      <View style={styles.totals}>
        <View style={bar(220, 40)} />
        <View style={bar(160, 24)} />
      </View>
      <View>
        {[0, 1, 2].map((r) => (
          <View key={r} style={styles.skeletonRow}>
            <View
              style={{
                width: size.avatar,
                height: size.avatar,
                borderRadius: corner.full,
                backgroundColor: colors.surfaceContainerHigh,
              }}
            />
            <View style={styles.skeletonBars}>
              <View style={bar(140, 16)} />
              <View style={bar(200, 14)} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space[2], paddingBottom: space[8], gap: space[8] },
  totals: {
    paddingHorizontal: space[4],
    alignItems: "flex-start",
    gap: space[1],
  },
  count: { marginTop: space[1] },
  footer: { paddingHorizontal: space[4] },
  skeleton: { flex: 1 },
  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    minHeight: size.listTwoLine,
    paddingHorizontal: space[4],
  },
  skeletonBars: { gap: space[2] },
});
