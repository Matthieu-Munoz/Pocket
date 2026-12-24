// The group editor on Android (plan.md § Group editor): a bottom sheet
// titled with its trigger's label (_Nouveau groupe_, _Modifier le groupe_),
// the avatar previewed live, _Nom_, _Icône_ (the curated grid by theme, 48dp
// cells) and _Couleur_ (named swatches), then the full-width
// _Enregistrer_. A color another group has shows that group's icon and says
// who. `onSave` stores the look (or keeps it, in setup); when it
// throws, the message shows at the top with _Réessayer_ and the values stay.
import {
  type ColorUser,
  colorUsedBy,
  colorUseNote,
  type GroupColor,
  groupColorUsers,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { textStyle } from "../fonts";
import { GroupAvatar } from "../pocket/GroupAvatar";
import { CrossFade } from "../system/CrossFade";
import { FocusRing, useKeyboardFocus } from "../system/FocusRing";
import { FormError } from "../system/FormError";
import { FormSheet, SheetButton } from "../system/FormSheet";
import { haptic } from "../system/haptics";
import { Icon, type SymbolName } from "../system/Icon";
import { Pressable } from "../system/Pressable";
import { Reveal } from "../system/Reveal";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";
import { PLAN_COPY } from "./copy";
import {
  GROUP_COLOR_LABELS,
  GROUP_COLOR_ORDER,
  type GroupLook,
} from "./group-style";
import { IconGrid } from "./IconGrid";
import { PickFill } from "./PickFill";
import { groupLookChanged, groupNameError } from "./plan-actions";
import { writeErrorMessage } from "./useOnline";

const SELECTED = "sélectionnée";
/** `FormSheet`'s, between its fields. */
const FIELDS_GAP = space[4];

export function GroupEditorSheet({
  isNew,
  initial,
  others,
  onClose,
  onSave,
  disabledNote = null,
}: {
  isNew: boolean;
  initial: GroupLook;
  /** The other live groups, to mark the colors they have. */
  others: readonly ColorUser[];
  onClose: () => void;
  /** Stores the look; throws to keep the sheet open with the message. */
  onSave: (look: GroupLook) => Promise<void> | void;
  /** Offline: the note at the top, and _Enregistrer_ off. */
  disabledNote?: string | null;
}) {
  const { colors } = useTheme();
  const [look, setLook] = useState<GroupLook>(initial);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const users = groupColorUsers(others);
  const note = colorUseNote(users, look.color);
  const nameError = submitted ? groupNameError(look.name) : null;
  const dirty = groupLookChanged(initial, look);
  const lastClose = useRef<() => void>(() => {});
  /** The sheet's own close, for the keyboard's _Terminé_. */
  const sheetClose = useRef<() => void>(() => {});

  const save = async (close: () => void) => {
    if (saving) return;
    lastClose.current = close;
    setSubmitted(true);
    setFormError(null);
    if (groupNameError(look.name)) {
      haptic("reject");
      return;
    }
    setSaving(true);
    try {
      await onSave({ ...look, name: look.name.trim() });
      close();
    } catch (error) {
      haptic("reject");
      setFormError(writeErrorMessage(error));
      setSaving(false);
    }
  };

  const set = (patch: Partial<GroupLook>) => {
    if (!saving) setLook((l) => ({ ...l, ...patch }));
  };

  return (
    <FormSheet
      title={isNew ? PLAN_COPY.newGroup : PLAN_COPY.editGroup}
      dirty={dirty}
      saving={saving}
      onClose={onClose}
      action={(close) => {
        sheetClose.current = close;
        return (
          <SheetButton
            label={PLAN_COPY.save}
            loading={saving}
            disabled={disabledNote !== null}
            onPress={() => void save(close)}
          />
        );
      }}
    >
      <FormError message={disabledNote} icon="cloud_off" gap={FIELDS_GAP} />
      <FormError
        message={formError}
        gap={FIELDS_GAP}
        onRetry={() => void save(lastClose.current)}
      />
      <View style={styles.preview}>
        <CrossFade value={`${look.icon} ${look.color}`} quiet>
          <GroupAvatar group={look} size="row" />
        </CrossFade>
      </View>
      <TextField
        label={PLAN_COPY.name}
        value={look.name}
        autoFocus={isNew && initial.name === ""}
        readOnly={saving}
        errorText={nameError}
        onChangeText={(name) => set({ name })}
        // A new group is its name: its icon and colour are chosen already.
        onSubmit={
          isNew
            ? () => {
                if (disabledNote === null && !groupNameError(look.name))
                  void save(sheetClose.current);
              }
            : undefined
        }
      />
      <IconGrid
        legend={PLAN_COPY.icon}
        value={look.icon}
        onChange={(icon) => set({ icon })}
      />
      <Text
        accessibilityRole="header"
        style={[textStyle("titleSmall"), { color: colors.onSurface }]}
      >
        {PLAN_COPY.color}
      </Text>
      <View style={styles.swatches}>
        {GROUP_COLOR_ORDER.map((color) => (
          <Swatch
            key={color}
            color={color}
            selected={look.color === color}
            taken={users[color]}
            onPress={() => set({ color })}
          />
        ))}
      </View>
      <Reveal open={Boolean(note)} gap={FIELDS_GAP}>
        <Text
          style={[textStyle("bodySmall"), { color: colors.onSurfaceVariant }]}
        >
          {note}
        </Text>
      </Reveal>
    </FormSheet>
  );
}

function Swatch({
  color,
  selected,
  taken,
  onPress,
}: {
  color: GroupColor;
  selected: boolean;
  /** The other groups on this color. */
  taken: readonly ColorUser[] | undefined;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const tone = theme.group(color);
  const name = GROUP_COLOR_LABELS[color];
  const { focused, focusProps } = useKeyboardFocus();
  const mark = selected
    ? "check"
    : (taken?.[0]?.icon as SymbolName | undefined);
  const spoken = [
    name,
    selected ? SELECTED : null,
    taken ? colorUsedBy(taken) : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <Pressable
      {...focusProps}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={spoken}
      onPress={() => {
        if (!selected) haptic("segmentTick");
        onPress();
      }}
      // As wide as its name at any text size: never clamped (owner round 3).
      style={[styles.swatch, { width: space[16] * Math.max(1, fontScale) }]}
    >
      <View style={[styles.dot, { backgroundColor: tone.fill }]}>
        <PickFill
          picked={selected}
          style={[styles.ring, { borderColor: theme.colors.onSurface }]}
        />
        <CrossFade value={mark ?? ""} quiet style={styles.mark}>
          {mark ? (
            <Icon name={mark} color={tone.onFill} size={size.iconInline} />
          ) : null}
        </CrossFade>
        {focused ? <FocusRing radius={corner.full} /> : null}
      </View>
      <Text
        style={[
          textStyle("labelSmall"),
          { color: theme.colors.onSurfaceVariant },
        ]}
      >
        {name}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: "center" },
  swatches: { flexDirection: "row", flexWrap: "wrap", rowGap: space[2] },
  swatch: { alignItems: "center", gap: space[1] },
  dot: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: corner.full,
    alignItems: "center",
    justifyContent: "center",
  },
  ring: { borderRadius: corner.full, borderWidth: size.fieldBorderFocus },
  mark: { width: size.iconInline, height: size.iconInline },
});
