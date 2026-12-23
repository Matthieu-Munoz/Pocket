// How Comptes' rows open their own menu: a hold, or TalkBack's _Plus
// d’actions_. What the menu holds is `subject-menu.tsx`'s.
import { type ComptesSubject, COMPTES_COPY as copy } from "@pocket/shared";
import { size } from "@pocket/tokens";
import { createContext, type ReactNode, useContext, useState } from "react";
import type { AccessibilityActionEvent } from "react-native";
import { haptic } from "../system/haptics";
import { type MenuItem, OverflowMenu } from "../system/OverflowMenu";

export type SubjectMenu = (subject: ComptesSubject) => MenuItem[][];

const SubjectMenus = createContext<SubjectMenu | null>(null);
/** Comptes gives its rows their menus; a row drawn elsewhere has none. */
export const SubjectMenuProvider = SubjectMenus.Provider;

/** A row's own menu, where one is drawn for it (a loan's ⋮). */
export function useSubjectItems(): SubjectMenu | null {
  return useContext(SubjectMenus);
}

/**
 * A hold on a row that opens what it stands for: its page's own menu, right
 * there. TalkBack has it as _Plus d’actions_. `menu` goes beside the row, in
 * a `View` of the row's size.
 */
export function useHoldMenu(subject: ComptesSubject | null): {
  hold: {
    onLongPress?: () => void;
    accessibilityActions?: { name: string; label: string }[];
    onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
  };
  menu: ReactNode;
} {
  const items = useContext(SubjectMenus);
  // Read once, as it opens: a menu doesn't change under the finger.
  const [groups, setGroups] = useState<MenuItem[][] | null>(null);
  if (!items || !subject) return { hold: {}, menu: null };
  const open = () => {
    const next = items(subject);
    if (next.length) setGroups(next);
  };
  return {
    hold: {
      onLongPress: () => {
        haptic("longPress");
        open();
      },
      accessibilityActions: [{ name: "menu", label: copy.actions }],
      onAccessibilityAction: (e) => {
        if (e.nativeEvent.actionName === "menu") open();
      },
    },
    menu: groups ? (
      <OverflowMenu
        open
        onClose={() => setGroups(null)}
        anchor={{ right: 0, top: size.touchTarget, width: size.touchTarget }}
        groups={groups}
      />
    ) : null,
  };
}
