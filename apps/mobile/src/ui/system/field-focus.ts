// A field's focusable control (its TextInput or select Pressable) reports
// itself here, so a form can send it accessibility focus (FieldAnchor.tsx).
import { createContext, useContext } from "react";
import type { HostInstance } from "react-native";

export const FieldFocus = createContext<
  ((control: HostInstance | null) => void) | null
>(null);

export function useFieldFocus() {
  return useContext(FieldFocus);
}
