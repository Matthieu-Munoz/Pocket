"use client";

import type { Id, Transaction } from "@pocket/shared";
import {
  lazy,
  type MouseEvent,
  type ReactNode,
  Suspense,
  useCallback,
  useState,
} from "react";

export type OperationMenuOptions = {
  /** The line, account or pot whose page this is: the menu leads nowhere there. */
  hide?: Id;
  /** Runs an action that a form open on operation `id` must allow first. */
  leave?: (id: Id, proceed: () => void) => void;
  /** The screen's own way to delete a row; else the menu deletes it, with _Annuler_. */
  onDelete?: (tx: Transaction) => void | Promise<void>;
  /** An operation this menu wrote, or put back with _Annuler_. */
  onWritten?: (tx: Transaction) => void;
};

/** Ahead of the press, so the menu opens with the connection gone too. */
export const loadOperationMenu = () =>
  import("./operation-menu").then(({ OperationMenu }) => ({
    default: OperationMenu,
  }));
const OperationMenu = lazy(loadOperationMenu);

type Ask = {
  id: Id;
  at: { clientX: number; clientY: number; currentTarget: HTMLElement };
};

/**
 * The menu of the operation rows on a screen: `open` on a row's
 * `onContextMenu` (a right click, a hold, the keyboard's menu key), `menu`
 * once, outside the list. The operation's own page has the same one behind
 * its ⋮.
 */
export function useOperationMenu(options: OperationMenuOptions = {}): {
  open: (id: Id, event: MouseEvent<HTMLElement>) => void;
  menu: ReactNode;
} {
  const [ask, setAsk] = useState<Ask | null>(null);
  const open = useCallback((id: Id, event: MouseEvent<HTMLElement>) => {
    // Every operation has a menu: the browser's own stays away at once,
    // before the menu is loaded.
    event.preventDefault();
    const { clientX, clientY, currentTarget } = event;
    setAsk({ id, at: { clientX, clientY, currentTarget } });
  }, []);
  return {
    open,
    menu: ask ? (
      <Suspense fallback={null}>
        <OperationMenu ask={ask} options={options} />
      </Suspense>
    ) : null,
  };
}
