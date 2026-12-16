import {
  Box,
  Checkbox,
  Text as ComposeText,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuPopup,
} from "@expo/ui/jetpack-compose";
import { fillMaxSize, toggleable } from "@expo/ui/jetpack-compose/modifiers";
import { size } from "@pocket/tokens";
import { StyleSheet } from "react-native";
import { textStyle } from "../fonts";
import { PocketHost } from "../system/PocketHost";
import { useTheme } from "../theme";

export type DetailMenuItem = {
  label: string;
  checked?: boolean;
  onPress: () => void;
};

/** The standard dropdown with a checkable Home entry. The whole row owns
 * the native checkbox semantics, the check itself has no second action. */
export function ComptesDetailMenu({
  items,
  open,
  onClose,
}: {
  items: DetailMenuItem[];
  open: boolean;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { fontFamily, fontSize } = textStyle("labelLarge");
  return (
    <PocketHost style={styles.anchor} pointerEvents="none">
      <Box modifiers={[fillMaxSize()]}>
        <DropdownMenuPopup expanded={open} onDismissRequest={onClose}>
          <DropdownMenuGroup containerColor={colors.surfaceContainer}>
            {items.map(({ label, checked, onPress }, index) => {
              const choose = () => {
                onClose();
                onPress();
              };
              return (
                <DropdownMenuItem
                  key={label}
                  onClick={choose}
                  shape={{ index, count: items.length }}
                  elementColors={{ textColor: colors.onSurface }}
                  modifiers={
                    checked === undefined
                      ? undefined
                      : [toggleable(checked, choose, { role: "checkbox" })]
                  }
                >
                  <DropdownMenuItem.Text>
                    <ComposeText style={{ fontFamily, fontSize }}>
                      {label}
                    </ComposeText>
                  </DropdownMenuItem.Text>
                  {checked !== undefined ? (
                    <DropdownMenuItem.TrailingIcon>
                      <Checkbox
                        value={checked}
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

const styles = StyleSheet.create({
  anchor: {
    position: "absolute",
    right: 0,
    top: size.touchTarget,
    height: 0,
    width: size.touchTarget,
  },
});
