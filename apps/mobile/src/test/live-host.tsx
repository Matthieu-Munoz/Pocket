// Test only: what a live screen shows now, for tests that go through several
// states (`mount`): each host element is kept while it is mounted, with its
// latest props, in the order they appeared. `native-host` renders once, and
// `motion-host` keeps every drawing.
//
//   vi.mock("react-native", () => import("@/test/live-host").then((m) => m.reactNative));
import { type ReactNode, useId, useLayoutEffect } from "react";
import { live } from "./live-render";
import { flatten, reactNative as host, type Style } from "./native-host";

type Props = Record<string, unknown> & { children?: ReactNode };
type Shown = { type: string; props: Props };

const shown = new Map<string, Shown>();
/** What TalkBack was asked to say, and to go to, since `resetLive`. */
export const said: string[] = [];
export const focused: string[] = [];
/** Android's back, last listener first, as `BackHandler` calls them. */
const backs: (() => boolean)[] = [];
export const left = { app: 0 };

export function resetLive() {
  shown.clear();
  said.length = 0;
  focused.length = 0;
  backs.length = 0;
  left.app = 0;
}

const on = (type: "View" | "Text" | "Pressable") => {
  const Host = host[type] as (p: Props) => ReactNode;
  return ({ ref, ...props }: Props) => {
    const id = useId();
    useLayoutEffect(() => {
      shown.set(id, { type, props });
    });
    useLayoutEffect(() => {
      const view = {
        get props() {
          return shown.get(id)?.props;
        },
      };
      const give = ref as
        | ((v: unknown) => void)
        | { current: unknown }
        | undefined;
      const put = (v: unknown) => {
        if (typeof give === "function") give(v);
        else if (give) give.current = v;
      };
      put(view);
      return () => {
        put(null);
        shown.delete(id);
      };
    }, [id, ref]);
    return <Host {...props} />;
  };
};

const words = (node: ReactNode): string => {
  if (typeof node === "string" || typeof node === "number") return `${node}`;
  if (Array.isArray(node)) return node.map(words).join("");
  const props = (node as { props?: Props } | null)?.props;
  return props ? words(props.children) : "";
};

const View = on("View");
export const reactNative = {
  ...host,
  View,
  Text: on("Text"),
  Pressable: on("Pressable"),
  ScrollView: View,
  ActivityIndicator: View,
  BackHandler: {
    addEventListener: (_: string, listener: () => boolean) => {
      backs.unshift(listener);
      return { remove: () => void backs.splice(backs.indexOf(listener), 1) };
    },
    exitApp: () => {
      left.app += 1;
    },
  },
  AppState: { addEventListener: () => ({ remove() {} }) },
  AccessibilityInfo: {
    ...host.AccessibilityInfo,
    announceForAccessibility: (text: string) => void said.push(text),
    sendAccessibilityEvent: (view: { props: Props }) =>
      void focused.push(String(view.props.accessibilityLabel)),
  },
};

const all = () => [...shown.values()];
/** Every text on screen now. */
export const texts = () =>
  all()
    .filter((s) => s.type === "Text")
    .map((s) => words(s.props.children));

/** What TalkBack finds under this name, or under this `testID`. */
export function named(name: string): (Props & { style: Style }) | null {
  const found = all().findLast(
    ({ props }) => props.accessibilityLabel === name || props.testID === name,
  );
  return found
    ? { ...found.props, style: flatten(found.props.style as never) }
    : null;
}
export function onScreen(name: string) {
  const props = named(name);
  if (!props) throw new Error(`"${name}" isn't on screen`);
  return props;
}
/** The view that answers `prop` and has no name of its own (a finger followed). */
export function answering(prop: string) {
  const found = all().findLast(({ props }) => props[prop] !== undefined);
  if (!found) throw new Error(`nothing answers ${prop}`);
  return found.props;
}

const event = { nativeEvent: {} };
/** A tap, or TalkBack's double tap. */
export const press = (name: string) =>
  live(() => {
    const { onPress, disabled } = onScreen(name);
    if (!disabled) (onPress as (e: unknown) => void)(event);
  });
/** One of TalkBack's own actions. */
export const act = (name: string, actionName: string) =>
  live(() =>
    (onScreen(name).onAccessibilityAction as (e: unknown) => void)({
      nativeEvent: { actionName },
    }),
  );
/** Android's back: the first listener that takes it. */
export const pressBack = () => live(() => backs.some((listener) => listener()));
