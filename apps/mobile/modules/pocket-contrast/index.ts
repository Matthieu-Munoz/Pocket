// Android's system contrast level, read by the local `PocketContrast` module
// (android/…/PocketContrastModule.kt): 0 standard, 0.5 medium, 1 high.
// Absent on web and in unit tests, where the level reads as standard.
import {
  type EventSubscription,
  NativeModule,
  requireOptionalNativeModule,
} from "expo";

type PocketContrastEvents = {
  onContrastChange(event: { contrast: number }): void;
};

declare class PocketContrastModule extends NativeModule<PocketContrastEvents> {
  getContrast(): number;
}

const native =
  requireOptionalNativeModule<PocketContrastModule>("PocketContrast");

/** The current level; 0 (standard) before Android 14 or without the module. */
export function getContrast(): number {
  return native?.getContrast() ?? 0;
}

/** Calls `listener` with the new level each time the user changes it. */
export function addContrastListener(
  listener: (contrast: number) => void,
): EventSubscription {
  if (!native) return { remove() {} };
  return native.addListener("onContrastChange", (event) =>
    listener(event.contrast),
  );
}
