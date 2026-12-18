import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import ErrorPage from "./error";

/** The first element in the tree whose props carry `onClick`. */
function findClickable(node: ReactNode): ReactElement<{ onClick: () => void }> {
  if (!isValidElement<Record<string, unknown>>(node)) {
    throw new Error("no clickable element");
  }
  const { props } = node;
  if (typeof props.onClick === "function") {
    return node as ReactElement<{ onClick: () => void }>;
  }
  // A function component (ServerErrorPage, Button): what it renders.
  if (typeof node.type === "function") {
    return findClickable((node.type as (p: unknown) => ReactNode)(props));
  }
  for (const value of Object.values(props)) {
    for (const child of Array.isArray(value) ? value : [value]) {
      if (isValidElement(child)) {
        try {
          return findClickable(child);
        } catch {}
      }
    }
  }
  throw new Error("no clickable element");
}

describe("ErrorPage", () => {
  it("Réessayer fetches the page again with retry, not reset (R6, error.md § retry)", () => {
    const retry = vi.fn();
    const reset = vi.fn();
    // Next passes both; the page must pick retry.
    const props = { error: new Error("down"), retry, reset };
    const tree = ErrorPage(props);
    findClickable(tree).props.onClick();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(reset).not.toHaveBeenCalled();
  });
});
