// A line's own icon (D14.6, plan.md § Line editor): under _Plus d’options_,
// an _Icône_ row that says what the line shows, _Celle du groupe_ or the
// icon's name, and opens a form sheet (D31) with _Celle du groupe_ first,
// drawn with the group's icon, then the curated grid (IconGrid). The pick
// stays in the sheet until _Choisir_; the form saves it with the line.
// The row is drawn as the editor's other choice rows (SelectField: a
// Pressable on the system FieldFrame, chevron trailing), so its value and
// chevron share their columns.
import { groupIconLabel } from "@pocket/shared";
import { motion } from "@pocket/tokens";
import { useState } from "react";
import { Keyboard, Text } from "react-native";
import { textStyle } from "../fonts";
import { FieldFrame } from "../system/FieldFrame";
import { useKeyboardFocus } from "../system/FocusRing";
import { FormSheet, SheetButton } from "../system/FormSheet";
import { useFieldFocus } from "../system/field-focus";
import { Icon } from "../system/Icon";
import { Pressable } from "../system/Pressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { PLAN_COPY as C } from "./copy";
import { IconGrid } from "./IconGrid";

export function LineIconField({
  value,
  groupIcon,
  name = "",
  disabled = false,
  onChange,
}: {
  /** The line's own icon, or null for its group's. */
  value: string | null;
  groupIcon: string;
  /** The line's name, under the sheet's title. */
  name?: string;
  disabled?: boolean;
  onChange: (icon: string | null) => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const { focused, focusProps } = useKeyboardFocus();
  const focusTarget = useFieldFocus();
  const shown = value === null ? C.groupIcon : groupIconLabel(value);
  return (
    <>
      <Pressable
        {...focusProps}
        ref={focusTarget}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
        disabled={disabled}
        accessibilityRole="combobox"
        accessibilityLabel={C.icon}
        accessibilityValue={{ text: shown }}
        accessibilityState={{ disabled, expanded: open }}
      >
        <FieldFrame
          label={C.icon}
          focused={open || focused}
          error={false}
          disabled={disabled}
          trailing={
            <Icon
              name="expand_more"
              color={
                disabled
                  ? withOpacity(
                      theme.colors.onSurface,
                      motion.stateLayer.disabledContent,
                    )
                  : theme.colors.onSurfaceVariant
              }
            />
          }
        >
          {(c) => (
            <Text style={[textStyle("bodyLarge"), { color: c.text }]}>
              {shown}
            </Text>
          )}
        </FieldFrame>
      </Pressable>
      {open ? (
        <LineIconSheet
          name={name}
          value={value}
          groupIcon={groupIcon}
          onChoose={onChange}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

export function LineIconSheet({
  name,
  value,
  groupIcon,
  onChoose,
  onClose,
}: {
  name: string;
  value: string | null;
  groupIcon: string;
  onChoose: (icon: string | null) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState(value);
  return (
    <FormSheet
      title={C.icon}
      subtitle={name.trim() === "" ? undefined : name}
      dirty={picked !== value}
      onClose={onClose}
      action={(close) => (
        <SheetButton
          label={C.choose}
          onPress={() => {
            onChoose(picked);
            close();
          }}
        />
      )}
    >
      <IconGrid
        legend={C.icon}
        heading={false}
        value={picked}
        onChange={setPicked}
        inherit={{
          icon: groupIcon,
          label: C.groupIcon,
          onPress: () => setPicked(null),
        }}
      />
    </FormSheet>
  );
}
