import { type RefObject, useEffect, useRef } from "react";
import { type HostInstance, type ScrollViewInstance, View } from "react-native";
import { focusOn } from "../objects/focus";
import { SpendingBar } from "../objects/SpendingBar";
import type { ComptesBar } from "./ComptesSections";
import { useHoldMenu } from "./hold-menu";

/** A link can land below the fold. Measure once against the content, so
 * layout changes above it and the previous scroll offset do not count twice. */
export function revealBar<T>(
  scroll: {
    getInnerViewRef: () => T | null;
    scrollTo: (options: { y: number; animated: boolean }) => void;
  },
  node: {
    measureLayout: (parent: T, ready: (x: number, y: number) => void) => void;
  },
) {
  let active = true;
  const content = scroll.getInnerViewRef();
  if (content)
    node.measureLayout(content, (_x, y) => {
      if (active) scroll.scrollTo({ y, animated: false });
    });
  return () => {
    active = false;
  };
}
export function RepaymentBar({
  row,
  open,
  onToggle,
  focus,
  children,
  scroll,
}: ComptesBar & { scroll: RefObject<ScrollViewInstance | null> }) {
  const ref = useRef<HostInstance>(null);
  const { hold, menu } = useHoldMenu({ kind: row.kind, id: row.id });
  useEffect(() => {
    if (!focus || !ref.current) return;
    // Reveal a deep link. Closing with Back only restores focus on the
    // collapsed bar, leaving the scroll anchor where the user put it.
    const cancel =
      open && scroll.current
        ? revealBar(scroll.current, ref.current)
        : undefined;
    let active = true;
    focusOn(
      () =>
        active ? (ref.current?.firstElementChild as HostInstance | null) : null,
      true,
    );
    return () => {
      active = false;
      cancel?.();
    };
  }, [focus, open, scroll]);
  return (
    <View collapsable={false} ref={ref}>
      <SpendingBar
        view={row.bar}
        open={open}
        onToggle={onToggle}
        onAction={() => {}}
        hold={hold}
      >
        {children}
      </SpendingBar>
      {menu}
    </View>
  );
}
