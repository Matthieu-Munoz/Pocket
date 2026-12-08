// The four destinations in Android's navigation bar (screens/README § Android,
// system-components § Navigation bar), as expo-router native tabs themed with
// Pocket's roles: `surfaceContainer` bar, the yellow `navIndicator` pill
// behind the selected item (rebrand spec § Surligneur).
//
// Icons: wght 500, unselected FILL 0, selected FILL 1, so the active tab isn't
// shown by colour alone (10-accessibility § Color and contrast). The `md`
// catalog has no filled glyph for most of them, so each one is rendered from
// the Material Symbols font in both styles (`src` with a selected image).
// The labels take `labelMedium`'s family and size: NativeTabs' label style
// has no line height or letter spacing (a NativeTabs gap).

import {
  MaterialSymbols_500Medium,
  MaterialSymbols_500Medium_Filled,
} from "@expo-google-fonts/material-symbols";
import { motion } from "@pocket/tokens";
import { loadAsync, renderToImageAsync } from "expo-font";
import { NativeTabs } from "expo-router/native-tabs";
import type { ColorValue } from "react-native";
import { COPY } from "@/ui/copy";
import { textStyle } from "@/ui/fonts";
import { useTheme } from "@/ui/theme";
import { withOpacity } from "@/ui/theme-map";

/** The destinations' symbols (the expo-symbols catalog's code points). */
const GLYPHS = {
  home: 0xe88a,
  receipt_long: 0xef6e,
  edit_note: 0xe745,
  account_balance_wallet: 0xe850,
} as const;
type NavIcon = keyof typeof GLYPHS;

/** A font as an icon family for `NativeTabs.Trigger.VectorIcon`; tinted by the bar. */
function symbolFamily(name: string, font: number) {
  return {
    async getImageSource(icon: NavIcon, size: number, color: ColorValue) {
      await loadAsync({ [name]: font });
      const image = await renderToImageAsync(
        String.fromCharCode(GLYPHS[icon]),
        { fontFamily: name, size, color: String(color), lineHeight: size },
      );
      return image;
    },
  };
}

const OUTLINED = symbolFamily(
  "MaterialSymbols_500Medium",
  MaterialSymbols_500Medium,
);
const FILLED = symbolFamily(
  "MaterialSymbols_500Medium_Filled",
  MaterialSymbols_500Medium_Filled,
);

/**
 * A trigger's icon. A function, not a component: NativeTabs reads its
 * triggers' children by type, so the Icon element must be a direct child.
 */
function tabIcon(icon: NavIcon) {
  return (
    <NativeTabs.Trigger.Icon
      src={{
        default: (
          <NativeTabs.Trigger.VectorIcon family={OUTLINED} name={icon} />
        ),
        selected: <NativeTabs.Trigger.VectorIcon family={FILLED} name={icon} />,
      }}
    />
  );
}

export default function TabsLayout() {
  const { colors, pocket } = useTheme();
  const label = textStyle("labelMedium");
  return (
    <NativeTabs
      backgroundColor={colors.surfaceContainer}
      indicatorColor={pocket.navIndicator}
      rippleColor={withOpacity(colors.onSurface, motion.stateLayer.pressed)}
      labelVisibilityMode="labeled"
      iconColor={{
        default: colors.onSurfaceVariant,
        selected: pocket.onNavIndicator,
      }}
      labelStyle={{
        default: {
          fontFamily: label.fontFamily,
          fontSize: label.fontSize,
          color: colors.onSurfaceVariant,
        },
        selected: {
          fontFamily: label.fontFamily,
          fontSize: label.fontSize,
          color: colors.onSurface,
        },
      }}
    >
      <NativeTabs.Trigger name="index">
        {tabIcon("home")}
        <NativeTabs.Trigger.Label>{COPY.tabs.home}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="activity">
        {tabIcon("receipt_long")}
        <NativeTabs.Trigger.Label>
          {COPY.tabs.activity}
        </NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="plan">
        {tabIcon("edit_note")}
        <NativeTabs.Trigger.Label>{COPY.tabs.plan}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="accounts">
        {tabIcon("account_balance_wallet")}
        <NativeTabs.Trigger.Label>
          {COPY.tabs.accounts}
        </NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
