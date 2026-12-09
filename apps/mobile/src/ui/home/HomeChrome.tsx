// Home's bar title and banner. The month switcher is the top app bar's title
// on Android Home (patterns § Month navigation): chevrons, the month's name
// with its status dot (outline: open, filled: closed) and its dates; the
// current month's name carries the highlighter fill. The banner
// (pocket-components § Home banner) is a quiet `surfaceContainerLow` row:
// leading icon, headline, a `close` icon button, the text action under it.
import {
  addMonths,
  type HomeBanner as Banner,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  monthSwitcherText,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { PLAN_COPY } from "../plan/copy";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { Icon, type SymbolName } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { useTheme } from "../theme";

export function HomeMonthTitle({
  month,
  today,
  rules,
  first,
  last,
  closed,
  onChange,
}: {
  month: MonthKey;
  today: IsoDate;
  rules: MonthStartRule[];
  first: MonthKey;
  last: MonthKey;
  closed: boolean;
  onChange: (month: MonthKey) => void;
}) {
  const theme = useTheme();
  const text = monthSwitcherText(month, today, rules, { menu: false, closed });
  const go = (next: MonthKey) => {
    haptic("segmentTick");
    onChange(next);
  };
  return (
    <View style={styles.row}>
      <IconButton
        icon="chevron_left"
        label={PLAN_COPY.previousMonth}
        disabled={month <= first}
        onPress={() => go(addMonths(month, -1))}
      />
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={text.spoken}
        accessibilityLiveRegion="polite"
        style={styles.title}
      >
        <View style={styles.nameRow}>
          <View
            style={[
              styles.highlight,
              text.isCurrent && { backgroundColor: theme.pocket.highlight },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                textStyle("titleLarge"),
                {
                  color: text.isCurrent
                    ? theme.pocket.onHighlight
                    : theme.colors.onSurface,
                },
              ]}
            >
              {text.title}
            </Text>
          </View>
          <View
            style={[
              styles.dot,
              closed
                ? {
                    backgroundColor: theme.pocket.ink,
                    borderColor: theme.pocket.ink,
                  }
                : { borderColor: theme.pocket.pencilLine },
            ]}
          />
        </View>
        {text.range ? (
          <Text
            style={[
              textStyle("bodySmall"),
              { color: theme.colors.onSurfaceVariant },
            ]}
          >
            {text.range}
          </Text>
        ) : null}
      </View>
      <IconButton
        icon="chevron_right"
        label={PLAN_COPY.nextMonth}
        disabled={month >= last}
        onPress={() => go(addMonths(month, 1))}
      />
    </View>
  );
}

export function HomeBannerRow({
  banner,
  onAction,
  onClose,
}: {
  banner: Banner;
  onAction: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const muted = theme.colors.onSurfaceVariant;
  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={banner.headline}
      style={[
        styles.banner,
        { backgroundColor: theme.colors.surfaceContainerLow },
      ]}
    >
      <View style={styles.bannerTop}>
        <View style={styles.bannerIcon}>
          <Icon name={banner.icon as SymbolName} color={muted} />
        </View>
        <View style={styles.bannerText}>
          <Text
            style={[textStyle("bodyLarge"), { color: theme.colors.onSurface }]}
          >
            {banner.headline}
          </Text>
          {banner.supporting ? (
            <Text style={[textStyle("bodyMedium"), { color: muted }]}>
              {banner.supporting}
            </Text>
          ) : null}
        </View>
        <IconButton
          icon="close"
          label="Fermer"
          onPress={onClose}
          color={muted}
        />
      </View>
      <View style={styles.bannerAction}>
        <Button
          variant="text"
          label={banner.action}
          accessibilityLabel={banner.actionLabel}
          onPress={onAction}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  title: { paddingHorizontal: space[1], flexShrink: 1 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: space[2] },
  highlight: { borderRadius: corner.extraSmall, paddingHorizontal: space[1] },
  dot: {
    width: size.statusDot,
    height: size.statusDot,
    borderRadius: corner.full,
    borderWidth: size.fieldBorder,
  },
  banner: {
    marginHorizontal: space[4],
    marginTop: space[2],
    borderRadius: corner.large,
    paddingStart: space[4],
    paddingEnd: space[2],
    paddingVertical: space[3],
    minHeight: size.listTwoLine,
  },
  bannerTop: { flexDirection: "row", alignItems: "flex-start", gap: space[4] },
  bannerIcon: { paddingTop: space[2] },
  bannerText: { flex: 1, paddingTop: space[2], gap: space[1] },
  bannerAction: { alignItems: "flex-end" },
});
