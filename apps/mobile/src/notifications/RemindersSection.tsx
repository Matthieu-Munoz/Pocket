// _Réglages_' _Rappels_ section on Android (settings.md § Android layout,
// § States, § Interactions, § Accessibility): the title, then a grouped
// block with, while notifications aren't allowed, the row _Les
// notifications sont désactivées pour Pocket._ and its action (_Autoriser_
// before Android has asked, _Ouvrir les réglages_ once refused), then the
// three reminders. Each reminder's switch is a single target (the row's
// label line toggles it); its value under it (_À 20:30, si rien n’est
// noté_, _Dimanche à 19:00_) opens the time picker, or the weekly sheet with
// _Jour_ and _Heure_. Changes apply at once, offline too (queued), and
// reschedule (the data layer's change event).
import {
  NOTIFICATIONS_COPY,
  type ReminderKind,
  type Reminders,
  reminderRowSpoken,
  reminderRowText,
  WEEK_DAY_OPTIONS,
} from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { useState, useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "@/ui/fonts";
import { useStoreData } from "@/ui/home/store-data";
import { writes } from "@/ui/home/writes";
import { PLAN_COPY } from "@/ui/plan/copy";
import { Button } from "@/ui/system/Button";
import { FormSheet, SheetButton } from "@/ui/system/FormSheet";
import { RingPressable } from "@/ui/system/RingPressable";
import { SelectField, type SelectOption } from "@/ui/system/SelectField";
import { Switch } from "@/ui/system/Switch";
import { useTheme } from "@/ui/theme";
import { withOpacity } from "@/ui/theme-map";
import {
  askPermission,
  openNotificationSettings,
  permissionStore,
} from "./device";
import {
  enabledOf,
  permissionRow,
  shownReminders,
  switchChecked,
  toggleReminder,
} from "./permission";
import type { NotificationPermission } from "./scheduler";
import { TimeDialog } from "./TimeDialog";
import { TimeField } from "./TimeField";

const COPY = NOTIFICATIONS_COPY;
const KINDS: readonly ReminderKind[] = ["daily", "weekly", "close"];

/** The weekly sheet's _Jour_: _Lundi_ … _Dimanche_ (values `1` … `7`). */
export function weekDayOptions(): SelectOption<string>[] {
  return WEEK_DAY_OPTIONS.filter((o) => o.value !== null).map((o) => ({
    value: String(o.value),
    label: o.label,
  }));
}

export function RemindersSectionContent({
  reminders,
  permission,
  onToggle,
  onEdit,
  onPermission,
}: {
  reminders: Reminders;
  permission: NotificationPermission;
  onToggle: (kind: ReminderKind, on: boolean) => void;
  /** The daily row's time, or the weekly row's day and time. */
  onEdit: (kind: "daily" | "weekly") => void;
  onPermission: (does: "ask" | "settings") => void;
}) {
  const { colors } = useTheme();
  const row = permissionRow(permission);
  const shown = shownReminders(reminders, permission);
  const divider = (
    <View
      style={[styles.divider, { backgroundColor: colors.outlineVariant }]}
    />
  );
  return (
    <View style={styles.section}>
      <Text
        accessibilityRole="header"
        style={[
          textStyle("titleSmall"),
          styles.title,
          { color: colors.onSurface },
        ]}
      >
        {COPY.section}
      </Text>
      <View
        style={[styles.block, { backgroundColor: colors.surfaceContainerLow }]}
      >
        {row ? (
          <>
            <View style={styles.permission}>
              <Text
                style={[textStyle("bodyMedium"), { color: colors.onSurface }]}
              >
                {row.text}
              </Text>
              <Button
                variant="text"
                label={row.action}
                onPress={() => onPermission(row.does)}
                style={styles.permissionAction}
              />
            </View>
            {divider}
          </>
        ) : null}
        {KINDS.map((kind, i) => (
          <View key={kind}>
            {i > 0 ? divider : null}
            <Switch
              label={COPY.rows[kind]}
              supportingText={
                kind === "close" ? reminderRowText(kind, reminders) : undefined
              }
              checked={switchChecked(enabledOf(kind, reminders), permission)}
              onChange={(on) => onToggle(kind, on)}
            />
            {kind === "close" ? null : (
              <RingPressable
                ring={{ radius: corner.small, inside: true }}
                testID={`reminder:${kind}`}
                onPress={() => onEdit(kind)}
                accessibilityRole="button"
                accessibilityLabel={reminderRowSpoken(kind, shown)}
                accessibilityHint={
                  kind === "daily" ? COPY.timePicker : COPY.rows.weekly
                }
                android_ripple={{
                  color: withOpacity(
                    colors.onSurface,
                    motion.stateLayer.pressed,
                  ),
                }}
                style={styles.value}
              >
                <Text
                  style={[
                    textStyle("bodyMedium"),
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {reminderRowText(kind, reminders)}
                </Text>
              </RingPressable>
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

/** _Point de la semaine_'s sheet: _Jour_ and _Heure_, then _Enregistrer_. */
function WeeklySheet({
  reminders,
  onSave,
  onClose,
}: {
  reminders: Reminders;
  onSave: (patch: Partial<Reminders>) => void;
  onClose: () => void;
}) {
  const [day, setDay] = useState(String(reminders.weeklyDay));
  const [time, setTime] = useState(reminders.weeklyTime);
  const dirty =
    day !== String(reminders.weeklyDay) || time !== reminders.weeklyTime;
  return (
    <FormSheet
      title={COPY.rows.weekly}
      dirty={dirty}
      onClose={onClose}
      action={(close) => (
        <SheetButton
          label={PLAN_COPY.save}
          onPress={() => {
            if (dirty) onSave({ weeklyDay: Number(day), weeklyTime: time });
            close();
          }}
        />
      )}
    >
      <SelectField<string>
        label={COPY.day}
        value={day}
        options={weekDayOptions()}
        onChange={setDay}
      />
      <TimeField
        label={COPY.time}
        value={time}
        hint={COPY.timePicker}
        onChange={setTime}
      />
    </FormSheet>
  );
}

/** The section, wired: the phone's reminders and permission; renders nothing before the first data. */
export function RemindersSection() {
  const { data } = useStoreData();
  const permission = useSyncExternalStore(
    permissionStore.subscribe,
    permissionStore.get,
    permissionStore.get,
  );
  const [editing, setEditing] = useState<"daily" | "weekly" | null>(null);
  const reminders = data?.settings.reminders;
  if (!reminders) return null;
  const save = (patch: Partial<Reminders>) => {
    // A command on the local store (offline too); the store merges it.
    writes.patchSettings({ reminders: patch }).catch(() => {});
  };
  const known = permission ?? "undetermined";
  const open = (does: "ask" | "settings") => {
    if (does === "ask") void askPermission().catch(() => {});
    else void openNotificationSettings().catch(() => {});
  };
  return (
    <>
      <RemindersSectionContent
        reminders={reminders}
        permission={known}
        onToggle={(kind, on) => {
          const toggled = toggleReminder(kind, on, known);
          save(toggled.patch);
          if (toggled.open) open(toggled.open);
        }}
        onEdit={setEditing}
        onPermission={open}
      />
      {editing === "daily" ? (
        <TimeDialog
          value={reminders.dailyTime}
          onChange={(time) => {
            setEditing(null);
            if (time !== reminders.dailyTime) save({ dailyTime: time });
          }}
          onDismiss={() => setEditing(null)}
        />
      ) : null}
      {editing === "weekly" ? (
        <WeeklySheet
          reminders={reminders}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[2] },
  // As SettingsBlock's section: Réglages' blocks line up.
  title: { paddingHorizontal: space[4], paddingTop: space[2] },
  block: {
    borderRadius: corner.large,
    overflow: "hidden",
    marginHorizontal: space[4],
  },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: space[4] },
  permission: {
    paddingHorizontal: space[4],
    paddingTop: space[3],
    paddingBottom: space[1],
    gap: space[1],
  },
  permissionAction: { alignSelf: "flex-start", marginLeft: -space[3] },
  // Under the switch's label line: its own target, as tall as a touch target.
  value: {
    minHeight: size.touchTarget,
    marginTop: -space[2],
    paddingHorizontal: space[4],
    paddingBottom: space[3],
    justifyContent: "flex-start",
  },
});
