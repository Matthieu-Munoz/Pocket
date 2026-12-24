// A `more_vert` menu (system-components § Menus, § Dividers): Expo UI's
// dropdown in a Compose host anchored as a zero-height strip under its
// button, outside it (a host laid over the button took its taps on the
// emulator). One card on `surfaceContainer`; a group after the first starts
// after a full-width divider, and so does the first destructive item
// (_Supprimer_ last, in `error`). A group can have a title (`MenuSection`,
// the line menu's _Groupe_, audit P4): `labelMedium` in `onSurfaceVariant`,
// on the items' text edge. An item can be checkable (_Sur l’accueil_): the
// whole row owns the checkbox semantics, the check has no action of its own.
// An item that can't be used now stays in its place, off, with why under it
// (`blocked`). An item can lead with its icon (Plan's add menu, as web's, FV-10).
import {
  Box,
  Checkbox,
  Icon as ComposeIcon,
  Text as ComposeText,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuPopup,
  HorizontalDivider,
} from "@expo/ui/jetpack-compose";
import {
  fillMaxSize,
  padding,
  toggleable,
  verticalScroll,
} from "@expo/ui/jetpack-compose/modifiers";
import { elevation, motion, size, space } from "@pocket/tokens";
import type { StyleProp, ViewStyle } from "react-native";
import { StyleSheet } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { type SymbolName, useSymbolSource } from "./Icon";
import { PocketHost } from "./PocketHost";

export type MenuItem = {
  label: string;
  onPress: () => void;
  /** Destructive: `error` text, after a divider. */
  danger?: boolean;
  /** A checkable item (its row a checkbox); undefined: a plain action. */
  checked?: boolean;
  /** Why it can't be used now: the item is off, with this under it. */
  blocked?: string | null;
  /** The item's leading icon; none, the words alone. */
  icon?: SymbolName;
};

/** An item's leading icon, drawn once its image is ready. */
function MenuIcon({ name, tint }: { name: SymbolName; tint: string }) {
  const source = useSymbolSource(name, size.icon);
  return source ? (
    <ComposeIcon source={source} size={size.icon} tint={tint} />
  ) : null;
}

/** A group of items, with a title when it is a named section. */
export type MenuSection = { title?: string; items: MenuItem[] };

type Row =
  | { kind: "divider"; key: string }
  | { kind: "title"; key: string; title: string }
  | { kind: "item"; key: string; item: MenuItem };

/** The card's rows: titles, items, and a divider before each later group and the first danger item. */
export function menuRows(groups: (MenuItem[] | MenuSection)[]): Row[] {
  const rows: Row[] = [];
  const shown = groups
    .map((g): MenuSection => (Array.isArray(g) ? { items: g } : g))
    .filter((g) => g.items.length > 0);
  let dangerSeen = false;
  shown.forEach(({ title, items }, g) => {
    if (g > 0) rows.push({ kind: "divider", key: `group-${g}` });
    if (title) rows.push({ kind: "title", key: `title-${g}`, title });
    for (const item of items) {
      if (item.danger && !dangerSeen) {
        dangerSeen = true;
        const last = rows[rows.length - 1];
        if (last && last.kind !== "divider")
          rows.push({ kind: "divider", key: `danger-${item.label}` });
      }
      rows.push({ kind: "item", key: item.label, item });
    }
  });
  return rows;
}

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
  const reasonText = textStyle("bodySmall");
  const rows = menuRows(groups);
  const items = rows.filter((r) => r.kind === "item");
  return (
    <PocketHost style={[styles.anchor, anchor]} pointerEvents="none">
      <Box modifiers={[fillMaxSize()]}>
        {/* As SelectMenu's: a menu taller than the screen (many actions,
            large text) scrolls to its last items. */}
        <DropdownMenuPopup
          expanded={open}
          onDismissRequest={onClose}
          modifiers={[verticalScroll()]}
        >
          <DropdownMenuGroup
            containerColor={colors.surfaceContainer}
            // The standard menu elevation, said, not left to the default (FP-11).
            shadowElevation={elevation.level2}
          >
            {rows.map((row) => {
              if (row.kind === "divider")
                return (
                  <HorizontalDivider
                    key={row.key}
                    color={colors.outlineVariant}
                  />
                );
              if (row.kind === "title")
                return (
                  <ComposeText
                    key={row.key}
                    color={colors.onSurfaceVariant}
                    style={{
                      fontFamily: titleText.fontFamily,
                      fontSize: titleText.fontSize,
                    }}
                    modifiers={[
                      padding(space[3], space[2], space[3], space[1]),
                    ]}
                  >
                    {row.title}
                  </ComposeText>
                );
              const { item } = row;
              const { blocked } = item;
              const choose = () => {
                onClose();
                item.onPress();
              };
              return (
                <DropdownMenuItem
                  key={row.key}
                  shape={{ index: items.indexOf(row), count: items.length }}
                  elementColors={{
                    textColor: item.danger ? colors.error : colors.onSurface,
                    ...(blocked && {
                      disabledTextColor: withOpacity(
                        colors.onSurface,
                        motion.stateLayer.disabledContent,
                      ),
                    }),
                  }}
                  enabled={!blocked}
                  onClick={blocked ? undefined : choose}
                  modifiers={
                    item.checked === undefined || blocked
                      ? undefined
                      : [toggleable(item.checked, choose, { role: "checkbox" })]
                  }
                >
                  {item.icon ? (
                    <DropdownMenuItem.LeadingIcon>
                      <MenuIcon
                        name={item.icon}
                        tint={colors.onSurfaceVariant}
                      />
                    </DropdownMenuItem.LeadingIcon>
                  ) : null}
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
                  {blocked ? (
                    <DropdownMenuItem.SupportingText>
                      <ComposeText
                        color={colors.onSurfaceVariant}
                        style={{
                          fontFamily: reasonText.fontFamily,
                          fontSize: reasonText.fontSize,
                        }}
                      >
                        {blocked}
                      </ComposeText>
                    </DropdownMenuItem.SupportingText>
                  ) : null}
                  {item.checked !== undefined ? (
                    <DropdownMenuItem.TrailingIcon>
                      <Checkbox
                        value={item.checked}
                        colors={{
                          checkedColor: colors.primary,
                          checkmarkColor: colors.onPrimary,
                          uncheckedColor: colors.onSurfaceVariant,
                        }}
                      />
                    </DropdownMenuItem.TrailingIcon>
                  ) : null}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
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
