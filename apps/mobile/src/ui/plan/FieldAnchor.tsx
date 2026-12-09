import { space } from "@pocket/tokens";
import {
  createContext,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useMemo,
  useRef,
} from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  type ScrollViewInstance,
  View,
} from "react-native";
import { revealOffset } from "./field-anchors";

type Registry = {
  register: (name: string, view: HostInstance | null) => void;
};

const Anchors = createContext<Registry | null>(null);

/** Holds one form's anchors (`useFieldAnchors().registry`). */
export function FieldAnchors({
  registry,
  children,
}: {
  registry: Registry;
  children: ReactNode;
}) {
  return <Anchors.Provider value={registry}>{children}</Anchors.Provider>;
}

/** Marks a field so an invalid save can scroll to it and move focus there. */
export function FieldAnchor({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) {
  const registry = useContext(Anchors);
  return (
    <View ref={(view) => registry?.register(name, view)} collapsable={false}>
      {children}
    </View>
  );
}

/**
 * The anchors of one form. `reveal(name)` scrolls `scroll` so the field sits
 * just under the top and gives it accessibility focus (TalkBack reads its
 * message). `onScrollY` keeps the current offset; wrap the fields in
 * `<FieldAnchors registry={registry}>`.
 */
export function useFieldAnchors(scroll: RefObject<ScrollViewInstance | null>) {
  const views = useRef(new Map<string, HostInstance>());
  const scrolled = useRef(0);
  const registry = useMemo<Registry>(
    () => ({
      register: (name, view) => {
        if (view) views.current.set(name, view);
        else views.current.delete(name);
      },
    }),
    [],
  );
  const onScrollY = useCallback((y: number) => {
    scrolled.current = y;
  }, []);
  const reveal = useCallback(
    (name: string) => {
      const field = views.current.get(name);
      const view = scroll.current;
      if (!field || !view) return;
      view.measureInWindow((_x, viewTop) => {
        field.measureInWindow((_fx, fieldTop) => {
          view.scrollTo({
            y: revealOffset({
              fieldTop,
              viewTop,
              scrolled: scrolled.current,
              margin: space[4],
            }),
            animated: true,
          });
          AccessibilityInfo.sendAccessibilityEvent(field, "focus");
        });
      });
    },
    [scroll],
  );
  return { registry, reveal, onScrollY };
}
