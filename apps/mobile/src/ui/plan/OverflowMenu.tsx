// A `more_vert` menu (system-components § Menus): Expo UI's dropdown in a
// Compose host anchored as a zero-height strip under its button, outside
// it, as TransactionScreen does (a host laid over the button took its taps
// on the emulator). Items in groups; a group after the first starts after a
// divider (_Supprimer la ligne_ last, in `error`). A group can have a title
// (`MenuSection`, the line menu's _Groupe_, audit P4): `labelMedium` in
// `onSurfaceVariant`, at the group's top, on the items' text edge.
import {
  Box,
  Text as ComposeText,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuPopup,
} from "@expo/ui/jetpack-compose";
import { fillMaxSize, padding } from "@expo/ui/jetpack-compose/modifiers";
import { size, space } from "@pocket/tokens";
import type { StyleProp, ViewStyle } from "react-native";
import { StyleSheet } from "react-native";
import { textStyle } from "../fonts";
import { PocketHost } from "../system/PocketHost";
import { useTheme } from "../theme";

export type MenuItem = {
  label: string;
  onPress: () => void;
  /** Destructive: `error` text. */
  danger?: boolean;
};

/** A group of items, with a title when it is a named section. */
export type MenuSection = { title?: string; items: MenuItem[] };

export function OverflowMenu({
  open,
  onClose,
  groups,
  anchor,
}: {
  open: boolean;
  onClose: () => void;
  groups: (MenuItem[] | MenuSection)[];
  /** Where the strip sits (absolute, height 0, under the button's end). */
  anchor: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const text = textStyle("labelLarge");
  const titleText = textStyle("labelMedium");
  const shown = groups
    .map((g): MenuSection => (Array.isArray(g) ? { items: g } : g))
    .filter((g) => g.items.length > 0);
  return (
    <PocketHost style={[styles.anchor, anchor]} pointerEvents="none">
      <Box modifiers={[fillMaxSize()]}>
        <DropdownMenuPopup expanded={open} onDismissRequest={onClose}>
          {shown.map(({ title, items }, g) => (
            <DropdownMenuGroup
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed groups
              key={g}
              shapes={{ index: g, count: shown.length }}
              containerColor={colors.surfaceContainer}
            >
              {title ? (
                <ComposeText
                  color={colors.onSurfaceVariant}
                  style={{
                    fontFamily: titleText.fontFamily,
                    fontSize: titleText.fontSize,
                  }}
                  modifiers={[padding(space[3], space[2], space[3], space[1])]}
                >
                  {title}
                </ComposeText>
              ) : null}
              {items.map((item, i) => (
                <DropdownMenuItem
                  key={item.label}
                  shape={{ index: i, count: items.length }}
                  elementColors={{
                    textColor: item.danger ? colors.error : colors.onSurface,
                  }}
                  onClick={() => {
                    onClose();
                    item.onPress();
                  }}
                >
                  <DropdownMenuItem.Text>
                    <ComposeText
                      style={{
                        fontFamily: text.fontFamily,
                        fontSize: text.fontSize,
                      }}
                    >
                      {item.label}
                    </ComposeText>
                  </DropdownMenuItem.Text>
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          ))}
        </DropdownMenuPopup>
      </Box>
    </PocketHost>
  );
}

/** Under a top app bar's last button and its 4dp end padding. */
export const BAR_MENU_ANCHOR = {
  right: 0,
  width: size.touchTarget + space[1],
} as const;

const styles = StyleSheet.create({
  anchor: { position: "absolute", height: 0 },
});
