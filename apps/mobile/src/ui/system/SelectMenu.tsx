// A select's native menu (system-components § Menus and selects): Expo UI's
// dropdown in a Compose host laid over its trigger, opening under it, on
// `surfaceContainer`; the chosen option on `secondaryContainer` with a
// trailing `check`, and TalkBack told which one is chosen (MP-P3). The
// select field and _Compte par défaut_ open it.
import {
  Box,
  Icon as ComposeIcon,
  Text as ComposeText,
  DropdownMenuGroup,
  DropdownMenuPopup,
  SelectableDropdownMenuItem,
} from "@expo/ui/jetpack-compose";
import {
  fillMaxSize,
  fillMaxWidth,
  selectable,
  verticalScroll,
  width,
} from "@expo/ui/jetpack-compose/modifiers";
import { elevation, size } from "@pocket/tokens";
import { StyleSheet } from "react-native";
import { textStyle } from "../fonts";
import { useTheme } from "../theme";
import { haptic } from "./haptics";
import { useSymbolSource } from "./Icon";
import { PocketHost } from "./PocketHost";
import { selectMenuColors } from "./select-field";

export function SelectMenu<V extends string>({
  open,
  value,
  options,
  menuWidth = null,
  onChange,
  onClose,
}: {
  open: boolean;
  value: V | null;
  options: readonly { value: V; label: string }[];
  /** The trigger's width (`selectMenuWidth`); null: the items' own. */
  menuWidth?: number | null;
  onChange: (value: V) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const item = textStyle("labelLarge");
  const menu = selectMenuColors(theme);
  const check = useSymbolSource("check", size.iconDense);
  return (
    <PocketHost style={StyleSheet.absoluteFill} pointerEvents="none">
      <Box modifiers={[fillMaxSize()]}>
        {/* Compose clips a tall popup unless its content can scroll. A
            due-day list must reach the 31st even with enlarged text. */}
        <DropdownMenuPopup
          expanded={open}
          onDismissRequest={onClose}
          modifiers={[verticalScroll()]}
        >
          <DropdownMenuGroup
            containerColor={theme.colors.surfaceContainer}
            // The standard menu elevation, said, not left to the default (FP-11).
            shadowElevation={elevation.level2}
            modifiers={menuWidth === null ? undefined : [width(menuWidth)]}
          >
            {options.map((option, index) => {
              const selected = option.value === value;
              const choose = () => {
                onClose();
                if (option.value === value) return;
                haptic("segmentTick");
                onChange(option.value);
              };
              return (
                <SelectableDropdownMenuItem
                  key={option.value}
                  selected={selected}
                  shapes={{ index, count: options.length }}
                  onClick={choose}
                  colors={menu}
                  // TalkBack says which option is chosen (MP-P3): the
                  // item's fill and check alone are silent.
                  modifiers={[
                    ...(menuWidth === null ? [] : [fillMaxWidth()]),
                    selectable(selected, choose),
                  ]}
                >
                  <SelectableDropdownMenuItem.Text>
                    <ComposeText
                      style={{
                        fontFamily: item.fontFamily,
                        fontSize: item.fontSize,
                      }}
                    >
                      {option.label}
                    </ComposeText>
                  </SelectableDropdownMenuItem.Text>
                  {selected && check ? (
                    <SelectableDropdownMenuItem.TrailingContent>
                      <ComposeIcon
                        source={check}
                        size={size.iconDense}
                        tint={menu.selectedTrailingContentColor}
                      />
                    </SelectableDropdownMenuItem.TrailingContent>
                  ) : null}
                </SelectableDropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        </DropdownMenuPopup>
      </Box>
    </PocketHost>
  );
}
