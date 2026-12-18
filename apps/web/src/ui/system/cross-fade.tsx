"use client";

import {
  type CSSProperties,
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ownChangeNow } from "@/ui/pocket/own-change";
import { changeDirection } from "./cross-fade-logic";
import { cx } from "./cx";

const Scope = createContext<string | null>(null);

/**
 * Around a screen whose amounts settle in place when they change: every
 * `MoneyText` inside cross-fades. `scope` is what the figures are of (the
 * month, the filters): another one gives other figures, not a change.
 */
export function SettlingAmounts({
  scope,
  children,
}: {
  scope: string;
  children: ReactNode;
}) {
  return <Scope value={scope}>{children}</Scope>;
}

/**
 * Inside a dialog: its amounts follow what is typed, at once. The screen's
 * `SettlingAmounts` under it doesn't reach them.
 */
export function LiveAmounts({ children }: { children: ReactNode }) {
  return <Scope value={null}>{children}</Scope>;
}

/** Longer than any change plays, a dialog's exit before it included. */
const ENDED_MS = 1000;

type Change = {
  from: string;
  text: string;
  /** The person's own: it moves (up: 1) and is highlighted. */
  own: boolean;
  direction: -1 | 0 | 1;
  /** A dialog is leaving over it: after its exit. */
  waits: boolean;
};

/**
 * A value that cross-fades in place when it changes (06-motion § Other
 * changes, `.m-crossfade`): the old one fades out over the new one fading
 * in, nothing moves. After the person's own change the new one also moves
 * `offset-change` the way it changed, on the highlighter for the length of
 * the motion (`.m-amount-change`; reduced motion: it only lights and fades).
 * At rest it is the text alone, with no element of its own. Never on
 * arrival, nor for what changed while the screen was hidden; `scope` (the
 * month; by default `SettlingAmounts`') changing isn't a change of the
 * value, so nothing plays, and with none at all nothing ever does.
 */
export function CrossFade({
  text,
  scope,
  align = "end",
  quiet = false,
  draw = (shown) => shown,
}: {
  text: string;
  scope?: string;
  /** The edge the value is set against. */
  align?: "start" | "end" | "center";
  /** Only ever cross-fades: the hero card's one moving number is its figure. */
  quiet?: boolean;
  /** How a value is drawn (a pocket's total widens its separators); the text is what changes. */
  draw?: (shown: string) => ReactNode;
}) {
  const around = useContext(Scope);
  const of = scope ?? around;
  const shown = useRef({ text, of });
  const [change, setChange] = useState<Change | null>(null);

  // On screen, or back on it (Next keeps a screen it leaves, hidden, and its
  // effects start again when it returns): the value as it is now, at rest.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only as it shows; the changes are the next effect's
  useLayoutEffect(() => {
    shown.current = { text, of };
    setChange(null);
  }, []);
  // Before the paint: the new value never shows ahead of its cross-fade.
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { text, of };
    if (of === null || before.of !== of) {
      setChange(null);
    } else if (before.text !== text) {
      setChange({
        from: before.text,
        text,
        own: !quiet && ownChangeNow(),
        direction: changeDirection(before.text, text),
        waits: document.querySelector("dialog[open]") !== null,
      });
    }
  }, [text, of, quiet]);
  // A value not drawn (its list behind a detail) has no `animationend`.
  useEffect(() => {
    if (!change) return;
    const timer = setTimeout(() => setChange(null), ENDED_MS);
    return () => clearTimeout(timer);
  }, [change]);

  if (change?.text !== text) return draw(text);
  const last = change.own ? "pocket-amount-lit" : "pocket-fade-in";
  return (
    <span
      key={`${change.from} ${text}`}
      data-crossfade={change.own ? "own" : ""}
      className={cx(
        "relative inline-block",
        change.own && "m-amount-change rounded-[0.125rem]",
      )}
      style={
        {
          "--direction": change.direction,
          ...(change.waits && { "--change-delay": "var(--duration-exit)" }),
        } as CSSProperties
      }
      onAnimationEnd={(event) => {
        if (event.animationName === last) setChange(null);
      }}
    >
      <span
        aria-hidden
        className={cx(
          "m-crossfade-out absolute inset-y-0 whitespace-nowrap",
          align === "start" && "start-0",
          align === "end" && "end-0",
          align === "center" && "start-1/2 -translate-x-1/2",
        )}
      >
        {draw(change.from)}
      </span>
      <span className="m-crossfade">{draw(text)}</span>
    </span>
  );
}
