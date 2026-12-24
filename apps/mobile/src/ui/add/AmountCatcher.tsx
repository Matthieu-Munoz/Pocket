// The unseen text field over a typed figure, Add's and the sheets'. The
// figure is drawn, not typed in (pocket-components § Amount entry: no caret
// on Android), so this is what gives it a text field's own behaviour:
// holding it opens the system's menu (_Coller_), and a real keyboard's
// digits, comma, ⌫ and Enter work as the keypad's keys (LG-10, AN-33). It never brings up the on-screen keyboard,
// draws nothing, and is no TalkBack stop: the figure under it is.
import { useRef, useState } from "react";
import { StyleSheet, TextInput } from "react-native";
import { haptic } from "../system/haptics";
import { useTheme } from "../theme";
import { unseenText } from "../theme-map";
import { CATCHER, caught, type KeypadKey } from "./keypad-input";

/** After its one character, where a backspace erases it. */
const AFTER = { start: CATCHER.length, end: CATCHER.length };

export function AmountCatcher({
  onKey,
  onPaste,
  onEnter,
  autoFocus = false,
}: {
  onKey: (key: KeypadKey) => void;
  /** What was copied, as it is. */
  onPaste: (copied: string) => void;
  onEnter?: () => void;
  /** Add opens ready for a real keyboard; the keypad is already there. */
  autoFocus?: boolean;
}) {
  const unseen = unseenText(useTheme());
  // Held there only until it has the focus: held longer, the selection a
  // long press makes would be undone, and the system's menu closed with it.
  const [placed, setPlaced] = useState(false);
  const last = useRef({ text: CATCHER, at: 0 });
  return (
    <TextInput
      autoFocus={autoFocus}
      showSoftInputOnFocus={false}
      value={CATCHER}
      selection={placed ? undefined : AFTER}
      onFocus={() => setPlaced(true)}
      onChangeText={(next) => {
        const now = Date.now();
        const change = caught(next, last.current, now);
        last.current = { text: next, at: now };
        if ("pasted" in change) {
          onPaste(change.pasted);
          return;
        }
        for (const key of change.keys) {
          if (key === null) haptic("reject");
          else onKey(key);
        }
      }}
      onSubmitEditing={onEnter}
      submitBehavior="submit"
      autoComplete="off"
      autoCorrect={false}
      importantForAutofill="no"
      importantForAccessibility="no"
      disableFullscreenUI
      keyboardType="decimal-pad"
      // Hidden with `caretHidden`, the menu would never open: Android has it
      // follow the caret. So the caret is there, and isn't drawn.
      cursorColor="transparent"
      selectionColor="transparent"
      selectionHandleColor="transparent"
      underlineColorAndroid="transparent"
      style={[styles.over, { color: unseen }]}
      testID="amount-catcher"
    />
  );
}

const styles = StyleSheet.create({
  over: { ...StyleSheet.absoluteFill, padding: 0 },
});
