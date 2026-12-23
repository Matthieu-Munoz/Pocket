"use client";
// A subscription's menu at the pointer (a right click, a hold, the
// keyboard's menu key): what its open row offers, from the shared
// `subscriptionActions`. Fetched by the press: the page doesn't carry it.
import type {
  SubscriptionAction,
  SubscriptionActionKind,
} from "@pocket/shared";
import { useEffect, useRef } from "react";
import type { IconName } from "@/ui/system/icon-names";
import { Menu, type MenuHandle, type MenuPointerEvent } from "@/ui/system/menu";

const ICONS: Record<SubscriptionActionKind, IconName> = {
  trial: "visibility_off",
  resume: "autorenew",
  price: "payments",
  edit: "edit",
  operations: "receipt_long",
};

export type RowMenuAsk = {
  name: string;
  at: MenuPointerEvent;
  actions: SubscriptionAction[];
  /** Where an action leads; the others run `act`. */
  href: (kind: SubscriptionActionKind) => string | undefined;
  act: (kind: SubscriptionActionKind) => void;
};

export default function RowMenu({ ask }: { ask: RowMenuAsk }) {
  const menu = useRef<MenuHandle>(null);
  useEffect(() => {
    menu.current?.openAt(ask.at);
  }, [ask]);
  return (
    <Menu
      contextOnly
      ref={menu}
      label={ask.name}
      items={ask.actions.map(({ kind, label }) => {
        const href = ask.href(kind);
        return {
          label,
          icon: ICONS[kind],
          ...(href ? { href } : { onSelect: () => ask.act(kind) }),
        };
      })}
    />
  );
}
