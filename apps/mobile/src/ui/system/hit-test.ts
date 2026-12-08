// A model of how React Native 0.88 finds the view a touch lands on, on
// Android (ReactAndroid `TouchTargetHelper.findTouchTargetView`), so the
// controls' 48dp targets can be checked without a device. What it keeps:
// - a view group rejects a touch outside its own box when it clips
//   (`overflow: "hidden"`), before it looks at any child's hitSlop;
// - a view group that doesn't clip still rejects a touch outside its box and
//   outside its overflow inset (the layout boxes of its descendants; hitSlop
//   is not layout, so it never widens a parent);
// - children are tried last to first, then the view itself, with its hitSlop.
// The responder is the nearest pressable on the path to the view hit.

export type Insets = {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
};

export type HitBox = {
  /** Set on a pressable: the name the hit test returns. */
  id?: string;
  /** Position relative to the parent's box, in dp. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** `overflow: "hidden"`. */
  clips?: boolean;
  hitSlop?: Insets;
  children?: HitBox[];
};

type Rect = { left: number; top: number; right: number; bottom: number };

function inBox(box: HitBox, x: number, y: number): boolean {
  const s = box.hitSlop ?? {};
  return (
    x >= -(s.left ?? 0) &&
    x < box.width + (s.right ?? 0) &&
    y >= -(s.top ?? 0) &&
    y < box.height + (s.bottom ?? 0)
  );
}

/** The box plus every descendant's layout box, relative to the box. */
function overflowRect(box: HitBox): Rect {
  const rect = { left: 0, top: 0, right: box.width, bottom: box.height };
  for (const child of box.children ?? []) {
    const inner = overflowRect(child);
    rect.left = Math.min(rect.left, child.x + inner.left);
    rect.top = Math.min(rect.top, child.y + inner.top);
    rect.right = Math.max(rect.right, child.x + inner.right);
    rect.bottom = Math.max(rect.bottom, child.y + inner.bottom);
  }
  return rect;
}

function find(box: HitBox, x: number, y: number): HitBox[] | null {
  const children = box.children ?? [];
  if (children.length > 0) {
    if (!inBox(box, x, y)) {
      if (box.clips) return null;
      const r = overflowRect(box);
      if (x < r.left || x >= r.right || y < r.top || y >= r.bottom) {
        return null;
      }
    }
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i] as HitBox;
      const path = find(child, x - child.x, y - child.y);
      if (path) return [box, ...path];
    }
  }
  return inBox(box, x, y) ? [box] : null;
}

/** The pressable a touch at (x, y) in `root`'s box reaches, or null. */
export function hitTest(root: HitBox, x: number, y: number): string | null {
  const path = find(root, x, y);
  if (!path) return null;
  for (let i = path.length - 1; i >= 0; i--) {
    const id = path[i]?.id;
    if (id) return id;
  }
  return null;
}
