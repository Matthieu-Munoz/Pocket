"use client";
// A tag's menu in Activité: a right click on the tag among the search's
// ideas, or the ⋮ beside a search that names it. What it opens and writes
// comes on press (`tag-actions.tsx`).
import { TAG_MENU, type Tag, type TagAction } from "@pocket/shared";
import {
  lazy,
  type MouseEvent,
  type ReactNode,
  Suspense,
  useRef,
  useState,
} from "react";
import type { IconName } from "@/ui/system/icon-names";
import { Menu, type MenuHandle } from "@/ui/system/menu";

export const loadTagActions = () =>
  import("./tag-actions").then(({ TagActions }) => ({ default: TagActions }));
const TagActions = lazy(loadTagActions);

const ICONS: Record<TagAction, IconName> = { rename: "edit", delete: "delete" };

const items = (choose: (action: TagAction) => void) =>
  TAG_MENU.map(({ kind, label }) => ({
    label,
    icon: ICONS[kind],
    destructive: kind === "delete",
    onSelect: () => choose(kind),
  }));

export type TagAsk = { tag: Tag; action: TagAction };
/**
 * The name the tag had, and the one it has now: null once deleted. An
 * _Annuler_ says it too, the other way round.
 */
export type TagChanged = (was: string, name: string | null) => void;

/**
 * `open` on a tag's `onContextMenu`, `trigger` its ⋮, `menu` once on the
 * screen. `leave` asks before a delete, which closes what is open beside the
 * search; a rename keeps it, and the form follows (`retagged`).
 */
export function useTagMenu({
  onChanged,
  leave,
}: {
  onChanged: TagChanged;
  leave: (proceed: () => void) => void;
}): {
  open: (tag: Tag, event: MouseEvent<HTMLElement>) => void;
  trigger: (tag: Tag) => ReactNode;
  menu: ReactNode;
} {
  // _Annuler_ may come long after: it tells the screen as it is then.
  const latest = useRef(onChanged);
  latest.current = onChanged;
  const handle = useRef<MenuHandle>(null);
  const pointed = useRef<Tag | null>(null);
  const [ask, setAsk] = useState<TagAsk | null>(null);
  const choose = (tag: Tag, action: TagAction) => {
    const go = () => setAsk({ tag, action });
    if (action === "delete") leave(go);
    else go();
  };
  return {
    open: (tag, event) => {
      pointed.current = tag;
      handle.current?.openAt(event);
    },
    trigger: (tag) => <Menu items={items((action) => choose(tag, action))} />,
    menu: (
      <>
        <Menu
          contextOnly
          ref={handle}
          label="Plus d’actions"
          items={items((action) => {
            if (pointed.current) choose(pointed.current, action);
          })}
        />
        {ask ? (
          <Suspense fallback={null}>
            <TagActions
              ask={ask}
              onChanged={(was, name) => latest.current(was, name)}
            />
          </Suspense>
        ) : null}
      </>
    ),
  };
}
