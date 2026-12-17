// Android's "Remove animations" setting (10-accessibility § Reduced motion):
// read once from AccessibilityInfo, then followed while the app runs.
import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

export function useReducedMotion(initial = false): boolean {
  const [reduced, setReduced] = useState(initial);
  useEffect(() => {
    let awaitingInitial = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (awaitingInitial) setReduced(value);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (value) => {
        awaitingInitial = false;
        setReduced(value);
      },
    );
    return () => {
      awaitingInitial = false;
      sub.remove();
    };
  }, []);
  return reduced;
}
