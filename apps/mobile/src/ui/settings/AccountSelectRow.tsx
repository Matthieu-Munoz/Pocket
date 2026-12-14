// _Compte par défaut_ (settings.md § Default account): the row opens a
// select of the active accounts, Expo UI's native dropdown menu anchored
// under the row (system-components § Menus and selects: menus stay native
// and themed), the current one on `secondaryContainer` with a trailing
// `check`, as the select field draws it.
import {
  Box,
  Icon as ComposeIcon,
  Text as ComposeText,
  DropdownMenuGroup,
  DropdownMenuPopup,
  SelectableDropdownMenuItem,
} from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import type { Id } from "@pocket/shared";
import { size } from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { textStyle } from "../fonts";
import { haptic } from "../system/haptics";
import { useSymbolSource } from "../system/Icon";
import { PocketHost } from "../system/PocketHost";
import { selectMenuColors } from "../system/select-field";
import { useTheme } from "../theme";
import { SETTINGS_COPY as C } from "./copy";
import { SettingsRow } from "./SettingsBlock";

export function AccountSelectRow({
  value,
  name,
  choices,
  disabled = false,
  onChange,
}: {
  value: Id | null;
  /** The current account's name (the row's value). */
  name: string;
  choices: readonly { value: Id; label: string }[];
  disabled?: boolean;
  onChange: (id: Id) => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const menu = selectMenuColors(theme);
  const item = textStyle("labelLarge");
  const check = useSymbolSource("check", size.iconDense);
  return (
    <SettingsRow
      testID="settings-default-account"
      label={C.defaultAccount}
      value={name}
      disabled={disabled}
      disabledNote={C.onlineOnly}
      onPress={() => setOpen(true)}
      anchored={
        <PocketHost style={StyleSheet.absoluteFill} pointerEvents="none">
          <Box modifiers={[fillMaxSize()]}>
            <DropdownMenuPopup
              expanded={open && !disabled}
              onDismissRequest={() => setOpen(false)}
            >
              <DropdownMenuGroup containerColor={theme.colors.surfaceContainer}>
                {choices.map((choice, index) => (
                  <SelectableDropdownMenuItem
                    key={choice.value}
                    selected={choice.value === value}
                    shapes={{ index, count: choices.length }}
                    onClick={() => {
                      setOpen(false);
                      haptic("segmentTick");
                      if (choice.value !== value) onChange(choice.value);
                    }}
                    colors={menu}
                  >
                    <SelectableDropdownMenuItem.Text>
                      <ComposeText
                        style={{
                          fontFamily: item.fontFamily,
                          fontSize: item.fontSize,
                        }}
                      >
                        {choice.label}
                      </ComposeText>
                    </SelectableDropdownMenuItem.Text>
                    {choice.value === value && check ? (
                      <SelectableDropdownMenuItem.TrailingContent>
                        <ComposeIcon
                          source={check}
                          size={size.iconDense}
                          tint={menu.selectedTrailingContentColor}
                        />
                      </SelectableDropdownMenuItem.TrailingContent>
                    ) : null}
                  </SelectableDropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuPopup>
          </Box>
        </PocketHost>
      }
    />
  );
}
