// Component tests without a device: React Native's host components (View,
// Text, Pressable) replaced by recorders, rendered once on the server
// renderer. Each host element lands in a flat list with its parent, its
// flattened style and, for text, its words, so a test can check the layout
// props a screen gives (a name's minimum width, a row that wraps) at a font
// scale it sets. No layout runs: the device still has the last word.
//
//   vi.mock("react-native", () => import("@/test/native-host").then((m) => m.reactNative));
import {
  captureOwnerStack,
  createContext,
  createElement,
  type ReactNode,
  useContext,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect } from "vitest";

export type Style = Record<string, unknown>;
export type HostNode = {
  id: number;
  parent: number | null;
  type: "View" | "Text" | "Pressable";
  style: Style;
  /** A Text's own words (nested Text records its own). */
  text: string;
  props: Record<string, unknown>;
};

/** What `useWindowDimensions` answers; tests set `fontScale`. */
export const device = {
  width: 360,
  height: 780,
  fontScale: 1,
  scale: 3,
  /** TalkBack. */
  reader: false,
};

let nodes: HostNode[] = [];
/** Who rendered an unwidened amount, for the guard's message. */
const owners = new Map<number, string>();
let nextId = 0;
const Parent = createContext<number | null>(null);

export function flatten(style: unknown): Style {
  if (!style) return {};
  if (Array.isArray(style))
    return style.reduce<Style>((all, s) => Object.assign(all, flatten(s)), {});
  if (typeof style === "object") return { ...(style as Style) };
  return {};
}

function words(children: ReactNode): string {
  if (typeof children === "string" || typeof children === "number")
    return String(children);
  if (Array.isArray(children)) return children.map(words).join("");
  return "";
}

type HostProps = {
  style?: unknown;
  children?: ReactNode | ((state: { pressed: boolean }) => ReactNode);
  [key: string]: unknown;
};

/** Records one host element (under its parent) and renders its children. */
function useHost(
  type: HostNode["type"],
  { style, children, ...props }: HostProps,
) {
  const parent = useContext(Parent);
  const id = nextId++;
  const resolved =
    typeof style === "function" ? style({ pressed: false }) : style;
  const content =
    typeof children === "function" ? children({ pressed: false }) : children;
  const text = type === "Text" ? words(content) : "";
  nodes.push({
    id,
    parent,
    type,
    style: flatten(resolved),
    text,
    props,
  });
  if (UNWIDENED.test(text)) owners.set(id, captureOwnerStack() ?? "");
  return createElement(Parent.Provider, { value: id }, content);
}

export function View(props: HostProps) {
  return useHost("View", props);
}
export function Text(props: HostProps) {
  return useHost("Text", props);
}
export function Pressable(props: HostProps) {
  return useHost("Pressable", props);
}

/** The `react-native` module as the components under test see it. */
export const reactNative = {
  View,
  Text,
  Pressable,
  ScrollView: View,
  StyleSheet: {
    create: <T,>(styles: T) => styles,
    flatten,
    absoluteFill: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    hairlineWidth: 1,
  },
  Platform: {
    OS: "android",
    select: (o: Record<string, unknown>) => o.android ?? o.default,
  },
  useWindowDimensions: () => ({ ...device }),
  Keyboard: { dismiss: () => {} },
  useColorScheme: () => "light",
  AccessibilityInfo: {
    isReduceMotionEnabled: () => Promise.resolve(false),
    announceForAccessibility: () => {},
    isScreenReaderEnabled: () => Promise.resolve(device.reader),
    addEventListener: () => ({ remove() {} }),
  },
};

/** Renders `element` and returns its host elements, in render order. */
export function render(element: ReactNode): Tree {
  nodes = [];
  owners.clear();
  nextId = 0;
  renderToStaticMarkup(element);
  guardMoney(nodes);
  return new Tree(nodes);
}

/** `text` as the Text around its widened separators holds it: `1800 €`. */
export function shown(text: string): string {
  return text.replace(/(\d)\u202f(?=\d)/g, "$1");
}

/**
 * An amount's U+202F between two digits, set in a Text of its own words: the
 * app fonts draw it at about 0,11 em, so _1 120 €_ reads _1120 €_ (audit RC8).
 * Every amount goes through `MoneyText` or `MoneyInText`, which put each
 * separator in a widened span of its own; U+202F before `?`, `!` or `:` is
 * not a thousands separator and stays.
 */
const UNWIDENED = /\d\u202f\d/;

/**
 * Test files that render a part another lane still widens (ratchet: emptied
 * once it lands). Nothing else may join the list.
 */
export const UNWIDENED_PENDING: Record<string, string> = {
  "ui/accounts/ComptesPocket.test.tsx":
    "objects/Pocket's Foot (AS-01b, android-objects)",
};

function guardMoney(all: HostNode[]) {
  const path = String(expect.getState().testPath ?? "");
  if (Object.keys(UNWIDENED_PENDING).some((file) => path.endsWith(file)))
    return;
  const bad = all.find((n) => n.type === "Text" && UNWIDENED.test(n.text));
  if (bad)
    throw new Error(
      `unwidened thousands separator in "${bad.text}": set the amount with MoneyText or MoneyInText${owners.get(bad.id) ?? ""}`,
    );
}

export class Tree {
  constructor(readonly nodes: HostNode[]) {}

  /**
   * The Text whose own words are `text`. An amount's widened separators sit
   * in spans of their own, so `1 800 €` also finds the Text holding `1800 €`
   * around its separator span.
   */
  text(text: string): HostNode {
    const found = this.nodes.find(
      (n) => n.type === "Text" && (n.text === text || n.text === shown(text)),
    );
    if (!found) throw new Error(`no Text "${text}"`);
    return found;
  }

  parentOf(node: HostNode): HostNode {
    const found = this.nodes.find((n) => n.id === node.parent);
    if (!found) throw new Error(`no parent for node ${node.id}`);
    return found;
  }

  /** The nearest node holding both (their row). */
  commonParent(a: HostNode, b: HostNode): HostNode {
    const chain = (n: HostNode) => {
      const ids: number[] = [];
      let at: HostNode | undefined = n;
      while (at) {
        ids.push(at.id);
        const parent: number | null = at.parent;
        at = this.nodes.find((x) => x.id === parent);
      }
      return ids;
    };
    const mine = chain(a);
    const id = chain(b).find(
      (x) => mine.includes(x) && x !== a.id && x !== b.id,
    );
    const found = this.nodes.find((n) => n.id === id);
    if (!found) throw new Error("no common parent");
    return found;
  }

  /** `node`'s ancestor that is a direct child of `row` (its item in the row). */
  itemIn(row: HostNode, node: HostNode): HostNode {
    let at = node;
    while (at.parent !== row.id) at = this.parentOf(at);
    return at;
  }
}
