import { space } from "@pocket/tokens";
import {
  createContext,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  type ScrollViewInstance,
  View,
} from "react-native";
import { FieldFocus } from "../system/field-focus";
import { focusOf, revealOffset } from "./field-anchors";

/** Notes `view` under `name`, or, gone (null), forgets `was`. */
type Register = (
  name: string,
  view: HostInstance | null,
  was: HostInstance | null,
) => void;
type Registry = { register: Register; registerControl: Register };

/** One field's ref for `register`: the same from render to render. */
function useNoted(register: Register | undefined, name: string) {
  const noted = useRef<HostInstance | null>(null);
  return useCallback(
    (view: HostInstance | null) => {
      register?.(name, view, noted.current);
      noted.current = view;
    },
    [register, name],
  );
}

/**
 * A field that leaves is still mounted as the one that replaces it comes in,
 * under the same name. The last one in is the field; each one going takes
 * only itself, so the first is found again if the other leaves instead.
 */
function anchorsOf() {
  const all = new Map<string, HostInstance[]>();
  const register: Register = (name, view, was) => {
    const rest = (all.get(name) ?? []).filter((v) => v !== was);
    all.set(name, view ? [...rest, view] : rest);
  };
  return { register, find: (name: string) => all.get(name)?.at(-1) };
}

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
  const view = useNoted(registry?.register, name);
  const control = useNoted(registry?.registerControl, name);
  return (
    <View ref={view} collapsable={false}>
      <FieldFocus.Provider value={control}>{children}</FieldFocus.Provider>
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
  const [views] = useState(anchorsOf);
  const [controls] = useState(anchorsOf);
  const scrolled = useRef(0);
  const registry = useMemo<Registry>(
    () => ({
      register: views.register,
      registerControl: controls.register,
    }),
    [views, controls],
  );
  const onScrollY = useCallback((y: number) => {
    scrolled.current = y;
  }, []);
  const reveal = useCallback(
    (name: string) => {
      const field = views.find(name);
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
          AccessibilityInfo.sendAccessibilityEvent(
            focusOf({ control: controls.find(name), wrapper: field }),
            "focus",
          );
        });
      });
    },
    [scroll, views, controls],
  );
  return { registry, reveal, onScrollY };
}
