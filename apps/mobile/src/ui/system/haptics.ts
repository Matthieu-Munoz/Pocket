// Android's semantic haptics through expo-haptics (06-motion-haptics § Haptics):
// never a custom vibration; the system's touch-feedback setting applies.
import { AndroidHaptics, performAndroidHapticsAsync } from "expo-haptics";
import { Platform } from "react-native";
import type { Haptic } from "./haptic-kinds";

const CONSTANT: Record<Haptic, AndroidHaptics> = {
  virtualKey: AndroidHaptics.Virtual_Key,
  keyboardTap: AndroidHaptics.Keyboard_Tap,
  longPress: AndroidHaptics.Long_Press,
  confirm: AndroidHaptics.Confirm,
  reject: AndroidHaptics.Reject,
  toggleOn: AndroidHaptics.Toggle_On,
  toggleOff: AndroidHaptics.Toggle_Off,
  segmentTick: AndroidHaptics.Segment_Tick,
};

export function haptic(kind: Haptic): void {
  if (Platform.OS !== "android") return;
  performAndroidHapticsAsync(CONSTANT[kind]).catch(() => {});
}
