// Add (screens/add.md): a full-screen route over the current screen, opened
// by the Add button, the launcher shortcut (`pocket://ajouter`) and, in edit
// mode, a transaction's _Modifier_ (`/add?edit=<id>`). Query parameters
// pre-fill it as on the web: `type`, `from`, `line`, `edit`, `pot`
// (_Payer avec cette poche_, also `pocket://ajouter?pot=<id>`), `refund`
// (_Rembourser_: the purchase paid back), `date` (a past month's last);
// `from` is the account of an expense
// or an income too. Made with `addPath` (shared);
// `via=shortcut` marks the launcher shortcut, `share=<id>` a text shared to Pocket.
import type { Id } from "@pocket/shared";
import { Stack, useLocalSearchParams } from "expo-router";
import { type AddParams, AddScreen } from "@/ui/add/AddScreen";
import { SHORTCUT_VIA } from "@/ui/add/deep-link";
import type { AddType } from "@/ui/add/draft";
import { useReducedMotion } from "@/ui/system/useReducedMotion";

const TYPES: readonly AddType[] = ["expense", "income", "transfer"];

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default function AddRoute() {
  const raw = useLocalSearchParams<{
    type?: string;
    from?: string;
    line?: string;
    edit?: string;
    pot?: string;
    refund?: string;
    date?: string;
    via?: string;
    share?: string;
  }>();
  const reducedMotion = useReducedMotion();
  const type = one(raw.type);
  const params: AddParams = {
    type: TYPES.includes(type as AddType) ? (type as AddType) : undefined,
    from: one(raw.from) as Id | undefined,
    line: one(raw.line) as Id | undefined,
    edit: one(raw.edit) as Id | undefined,
    pot: one(raw.pot) as Id | undefined,
    refund: one(raw.refund) as Id | undefined,
    date: one(raw.date),
    via: one(raw.via) === SHORTCUT_VIA ? "shortcut" : undefined,
    share: one(raw.share),
  };
  return (
    <>
      {/* Swipe down does nothing (add.md § Interactions); reduced motion: a fade. */}
      <Stack.Screen
        options={{
          gestureEnabled: false,
          animation: reducedMotion ? "fade" : "fade_from_bottom",
        }}
      />
      <AddScreen params={params} />
    </>
  );
}
