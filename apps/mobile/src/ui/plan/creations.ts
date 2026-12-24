// _Nouveau groupe_, _Nouvelle poche_, _Nouveau compte_ at the end of a form's
// picker (patterns § Pickers): its editor opens over the draft, which stays
// as it is, and what was made there comes back chosen. Cancelled, nothing is.
import type { AccountKind, Id } from "@pocket/shared";
import { router, useIsFocused } from "expo-router";
import { useEffect, useRef } from "react";
import { openNewAccount, openNewPot } from "../accounts/routes";
import { settle } from "../settle";
import type { Create } from "./create-option";
import { localApi as api } from "./pocket-store";

type Kind = "group" | "pot" | "account";
type Made = { id: Id; archivedAt: string | null };
const live: Record<Kind, () => Promise<readonly Made[]>> = {
  group: async () => (await api.groupsList()).groups,
  pot: async () => (await api.potsList()).pots,
  account: async () => (await api.accountsList()).accounts,
};

export function useCreations() {
  const focused = useIsFocused();
  const asked = useRef<{
    kind: Kind;
    had: Set<Id>;
    then: (id: string) => void;
    left: boolean;
  } | null>(null);
  useEffect(() => {
    const ask = asked.current;
    if (!ask) return;
    if (!focused) {
      ask.left = true;
      return;
    }
    if (!ask.left) return;
    asked.current = null;
    settle(live[ask.kind](), {
      done: (rows) => {
        const made = rows.filter((r) => !r.archivedAt && !ask.had.has(r.id));
        // Another device's may have come in meanwhile: then the person picks.
        if (made.length === 1 && made[0]) ask.then(made[0].id);
      },
    });
  }, [focused]);
  const create =
    (kind: Kind, open: () => void): Create =>
    (then) =>
      settle(live[kind](), {
        done: (rows) => {
          asked.current = {
            kind,
            had: new Set(rows.map((r) => r.id)),
            then,
            left: false,
          };
          open();
        },
      });
  const account = (type: AccountKind) =>
    create("account", () => openNewAccount(type));
  return {
    group: create("group", () =>
      router.push({ pathname: "/plan/group/[id]", params: { id: "new" } }),
    ),
    pot: create("pot", () => openNewPot()),
    account: account("current"),
    /** An account pots can live in. */
    savings: account("savings"),
  };
}
