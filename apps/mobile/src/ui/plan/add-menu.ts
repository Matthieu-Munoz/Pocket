// Plan's add menu (the app bar's "+"): the line kinds, the two helpers and
// Groupes, each led by web's icon (FV-10).
import type { LineKind } from "@pocket/shared";
import type { MenuItem } from "../system/OverflowMenu";
import { KINDS } from "./board-data";
import { PLAN_SCREENS_COPY as PS } from "./copy";

/** Web's icons for the add menu (plan-screen.tsx `adds`). */
const KIND_ICONS = {
  income: "payments",
  bill: "event_repeat",
  spending: "shopping_cart",
  savings: "savings",
} as const satisfies Record<LineKind, MenuItem["icon"]>;

export function planAddMenu(actions: {
  newLine: (kind: LineKind) => void;
  instalment: () => void;
  setAside: () => void;
  groups: () => void;
}): MenuItem[][] {
  return [
    [
      ...(Object.keys(KINDS) as LineKind[]).map((kind) => ({
        label: KINDS[kind].label,
        icon: KIND_ICONS[kind],
        onPress: () => actions.newLine(kind),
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
