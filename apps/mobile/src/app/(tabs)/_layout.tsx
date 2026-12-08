// The four destinations in Android's navigation bar (screens/README § Android,
// system-components § Navigation bar), as expo-router native tabs themed with
// Pocket's roles: `surfaceContainer` bar, `secondaryContainer` indicator.

import { motion, type } from "@pocket/tokens";
import { NativeTabs } from "expo-router/native-tabs";
import { COPY } from "@/ui/copy";
import { useTheme } from "@/ui/theme";
import { withOpacity } from "@/ui/theme-map";

const LABEL_FONT = "PocketText-Medium"; // labelMedium's instance

export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <NativeTabs
      backgroundColor={colors.surfaceContainer}
      indicatorColor={colors.secondaryContainer}
      rippleColor={withOpacity(colors.onSurface, motion.stateLayer.pressed)}
      labelVisibilityMode="labeled"
      iconColor={{
        default: colors.onSurfaceVariant,
        selected: colors.onSecondaryContainer,
      }}
      labelStyle={{
        default: {
          fontFamily: LABEL_FONT,
          fontSize: type.labelMedium.fontSize,
          color: colors.onSurfaceVariant,
        },
        selected: {
          fontFamily: LABEL_FONT,
          fontSize: type.labelMedium.fontSize,
          color: colors.onSurface,
        },
      }}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon
          md={{ default: "home", selected: "home_filled" }}
        />
        <NativeTabs.Trigger.Label>{COPY.tabs.home}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="activity">
        <NativeTabs.Trigger.Icon md="receipt_long" />
        <NativeTabs.Trigger.Label>
          {COPY.tabs.activity}
        </NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="plan">
        <NativeTabs.Trigger.Icon md="edit_note" />
        <NativeTabs.Trigger.Label>{COPY.tabs.plan}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="accounts">
        <NativeTabs.Trigger.Icon md="account_balance_wallet" />
        <NativeTabs.Trigger.Label>
          {COPY.tabs.accounts}
        </NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
