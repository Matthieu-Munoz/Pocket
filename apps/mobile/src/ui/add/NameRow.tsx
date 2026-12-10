// The name row of an expense with no line (add.md § Name and emoji): the
// emoji button, which is the row's dashed unplanned avatar itself (40dp in
// a 48dp target, so it previews the row), and the field _Nom_. Both
// optional. The field opens the system keyboard (Add slides its keypad away
// while it's up); its IME action _Terminé_ closes the keyboard and doesn't
// save.
import { EXPENSE_NAME_MAX } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { Pressable, StyleSheet, View } from "react-native";
import { ActivityAvatar } from "../activity/ActivityAvatar";
import { TextField } from "../system/TextField";
import { ADD_COPY } from "./copy";

/** The emoji button's spoken name: _Choisir un émoji_, or _Changer l’émoji_ once one is chosen. */
export function emojiButtonLabel(emoji: string | null): string {
  return emoji === null ? ADD_COPY.chooseEmoji : ADD_COPY.changeEmoji;
}

export function NameRow({
  name,
  emoji,
  onName,
  onEmoji,
  errorText,
}: {
  name: string;
  emoji: string | null;
  onName: (name: string) => void;
  /** Opens the sheet _Émoji_. */
  onEmoji: () => void;
  errorText?: string | null;
}) {
  return (
    <View style={styles.row}>
      {/* Centered on the field's box, under the label. */}
      <View style={styles.button}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={emojiButtonLabel(emoji)}
          onPress={onEmoji}
          style={styles.target}
        >
          <ActivityAvatar avatar={{ kind: "unplanned", emoji }} />
        </Pressable>
      </View>
      <View style={styles.field}>
        <TextField
          label={ADD_COPY.name}
          value={name}
          onChangeText={onName}
          placeholder={ADD_COPY.namePlaceholder}
          maxLength={EXPENSE_NAME_MAX}
          returnKeyType="done"
          errorText={errorText}
          inputProps={{ autoCapitalize: "sentences", autoCorrect: true }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: space[2],
    paddingHorizontal: space[4],
  },
  // The 48dp target, its avatar centred, on the 52dp box's line.
  button: {
    height: size.textField,
    justifyContent: "center",
    marginStart: -space[1],
  },
  target: {
    width: size.touchTarget,
    height: size.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  field: { flex: 1 },
});
