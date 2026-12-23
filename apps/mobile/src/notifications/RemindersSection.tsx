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
import { writeErrorMessage } from "@/ui/plan/useOnline";
import { SettingsSection } from "@/ui/settings/SettingsBlock";
import { settle } from "@/ui/settle";
import { Arrive } from "@/ui/system/Arrive";
import { Button } from "@/ui/system/Button";
import { BUTTON_METRICS } from "@/ui/system/button-look";
import { CrossFade } from "@/ui/system/CrossFade";
import { FormSheet, SheetButton } from "@/ui/system/FormSheet";
import { haptic } from "@/ui/system/haptics";
import { RingPressable } from "@/ui/system/RingPressable";
import { SelectField, type SelectOption } from "@/ui/system/SelectField";
import { Switch } from "@/ui/system/Switch";
import { useSnackbar } from "@/ui/system/snackbar";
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
  own,
  onToggle,
  onEdit,
  onPermission,
}: {
  reminders: Reminders;
  permission: NotificationPermission;
  /** Whether the person answers Android's question now, so its row moves. */
  own?: boolean;
  onToggle: (kind: ReminderKind, on: boolean) => void;
  /** The daily row's time, or the weekly row's day and time. */
  onEdit: (kind: "daily" | "weekly") => void;
  onPermission: (does: "ask" | "settings") => void;
}) {
  const { colors } = useTheme();
  const row = permissionRow(permission);
  const shown = shownReminders(reminders, permission);
  // Réglages' own frame: its title, one block, a divider between two rows.
  return (
    <SettingsSection title={COPY.section} own={own}>
      {row ? (
        <View key="permission" style={styles.permission}>
          <Text style={[textStyle("bodyMedium"), { color: colors.onSurface }]}>
            {row.text}
          </Text>
          <Button
            variant="text"
            label={row.action}
            onPress={() => onPermission(row.does)}
            style={styles.permissionAction}
          />
        </View>
      ) : null}
      {KINDS.map((kind) => (
        <View key={kind}>
          <Switch
            label={COPY.rows[kind]}
            supportingText={
              kind === "close" ? reminderRowText(kind, reminders) : undefined
            }
            // Its time is the next row: the label right above it (FO-20).
            secondBelow={kind !== "close"}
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
                color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
              }}
              style={styles.value}
            >
              <CrossFade quiet value={reminderRowText(kind, reminders)}>
                <Text
                  style={[
                    textStyle("bodyMedium"),
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {reminderRowText(kind, reminders)}
                </Text>
              </CrossFade>
            </RingPressable>
          )}
        </View>
      ))}
    </SettingsSection>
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
  const snackbar = useSnackbar();
  const permission = useSyncExternalStore(
    permissionStore.subscribe,
    permissionStore.get,
    permissionStore.get,
  );
  const [editing, setEditing] = useState<"daily" | "weekly" | null>(null);
  /** Android's question is up: its answer is the person's. */
  const [asking, setAsking] = useState(false);
  const reminders = data?.settings.reminders;
  if (!reminders) return null;
  const save = (patch: Partial<Reminders>) => {
    // A command on the local store (offline too); the store merges it.
    settle(writes.patchSettings({ reminders: patch }), {
      failed: (e) => {
        haptic("reject");
        snackbar.show({ message: writeErrorMessage(e) });
      },
    });
  };
  const known = permission ?? "undetermined";
  const open = (does: "ask" | "settings") => {
    if (does === "ask") {
      setAsking(true);
      void askPermission()
        .catch(() => {})
        .finally(() => setAsking(false));
    } else void openNotificationSettings().catch(() => {});
  };
  return (
    <>
      <Arrive index={1}>
        <RemindersSectionContent
          reminders={reminders}
          permission={known}
          own={asking || undefined}
          onToggle={(kind, on) => {
            const toggled = toggleReminder(kind, on, known);
            save(toggled.patch);
            if (toggled.open) open(toggled.open);
          }}
          onEdit={setEditing}
          onPermission={open}
        />
      </Arrive>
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
  permission: {
    paddingHorizontal: space[4],
    paddingTop: space[3],
    paddingBottom: space[1],
    gap: space[1],
  },
  // The text button's label on the row's text column: its own padding sits
  // out in the margin (AM18).
  permissionAction: {
    alignSelf: "flex-start",
    marginLeft: -BUTTON_METRICS.paddingHorizontal,
  },
  // The value under the switch's row, on a full 48dp target of its own
  // (10-accessibility § touch targets; D10 keeps two targets): its line on
  // top, the rest padding. Nothing pulls it into the switch row, so the
  // label's line and the switch's 48dp stay whole at any text size (a
  // negative margin sized for 1.0 climbed into the label from 1.0 to 1.3
  // and took 4dp of its target above).
  value: {
    minHeight: size.touchTarget,
    paddingTop: 0,
    paddingLeft: space[4],
    paddingBottom: space[1],
  },
});
