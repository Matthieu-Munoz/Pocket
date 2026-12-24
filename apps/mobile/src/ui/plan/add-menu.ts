// Plan's add menu (the app bar's "+"): the line kinds, the two helpers and
// Groupes, each led by web's icon (FV-10).
import { LINE_TYPES, type LineType } from "@pocket/shared";
import type { MenuItem } from "../system/OverflowMenu";
import { PLAN_SCREENS_COPY as PS } from "./copy";

/** Web's icons for the add menu (plan-screen.tsx `adds`). */
const KIND_ICONS = {
  income: "payments",
  bill: "event_repeat",
  undated: "shopping_bag",
  spending: "shopping_cart",
  savings: "savings",
} as const satisfies Record<LineType, MenuItem["icon"]>;

export function planAddMenu(actions: {
  newLine: (type: LineType) => void;
  instalment: () => void;
  setAside: () => void;
  groups: () => void;
}): MenuItem[][] {
  return [
    [
      ...LINE_TYPES.map(({ value, label }) => ({
        label,
        icon: KIND_ICONS[value],
        onPress: () => actions.newLine(value),
      })),
      {
        label: PS.instalmentPurchase,
        icon: "call_split",
        onPress: actions.instalment,
      },
      {
        label: PS.setAsideForBill,
        icon: "umbrella",
        onPress: actions.setAside,
      },
    ],
    [{ label: PS.groups, icon: "category", onPress: actions.groups }],
  ];
}
