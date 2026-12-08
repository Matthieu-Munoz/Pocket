// The semantic haptics Pocket uses (06-motion-haptics § Haptics), named
// without importing the native module so pure code and tests can use them.
export type Haptic =
  | "virtualKey"
  | "keyboardTap"
  | "longPress"
  | "confirm"
  | "reject"
  | "toggleOn"
  | "toggleOff"
  | "segmentTick";
