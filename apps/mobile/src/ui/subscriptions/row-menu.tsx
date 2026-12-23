// A subscription's row, held: what it offers once open, right there
// (actions round, PL-75). TalkBack has it as _Plus d’actions_, and the same
// buttons are in the open row.
import {
  COMPTES_COPY,
  type SubscriptionAction,
  type SubscriptionActionKind,
} from "@pocket/shared";
import { size } from "@pocket/tokens";
import { type ReactNode, useState } from "react";
import type { RowHold } from "../ahead/Forecast";
import { haptic } from "../system/haptics";
import { type MenuItem, OverflowMenu } from "../system/OverflowMenu";

/**
 * One menu for the list: `row(key, actions, act)` gives a row its hold and,
 * while its menu is open, the menu, in a `View` of the row's size.
 */
export function useRowMenus(): (
  key: string,
  actions: SubscriptionAction[],
  act: (kind: SubscriptionActionKind) => void,
) => { hold?: RowHold; menu: ReactNode } {
  const [open, setOpen] = useState<{ key: string; items: MenuItem[] } | null>(
    null,
  );
  return (key, actions, act) => {
    if (!actions.length) return { menu: null };
    // Read as it opens: a menu doesn't change under the finger.
    const show = () =>
      setOpen({
        key,
        items: actions.map(({ kind, label }) => ({
          label,
          onPress: () => act(kind),
        })),
      });
    return {
      hold: {
        onLongPress: () => {
          haptic("longPress");
          show();
        },
        accessibilityActions: [{ name: "menu", label: COMPTES_COPY.actions }],
        onAccessibilityAction: (e) => {
          if (e.nativeEvent.actionName === "menu") show();
        },
      },
      menu:
        open?.key === key ? (
          <OverflowMenu
            open
            onClose={() => setOpen(null)}
            anchor={{
              right: 0,
              top: size.touchTarget,
              width: size.touchTarget,
            }}
            groups={[open.items]}
          />
        ) : null,
    };
  };
}
