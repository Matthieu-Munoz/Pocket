// Home's banner (pocket-components § Home banner): a quiet
// `surfaceContainerLow` row: leading icon, headline, a `close` icon button,
// the text action under it. The month title moved to the header
// (`ui/bars/Headers.tsx`, bars spec § Header, Accueil).
import type { HomeBanner as Banner } from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { Button } from "../system/Button";
import { Icon, type SymbolName } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { useTheme } from "../theme";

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
