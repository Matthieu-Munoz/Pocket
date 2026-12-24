// The motion probe's in-page half (motion.probe.ts). Installed before any of
// the app's scripts, it samples every frame between start() and stop(): each
// element's box, what clips it, its effective opacity, its own text and its
// colours, and document.getAnimations(). stop() returns what changed in one
// frame with nothing moving it (a snap), and every animation that ran.
//
// It must stay self-contained: Playwright sends its source to the page.

export type ProbeEvent = {
  kind: "appear" | "vanish" | "swap" | "move" | "resize" | "color";
  /** ms after the input, and the frame's number since it. */
  t: number;
  frame: number;
  /** The frame's length; a long one can hide the start of a motion. */
  dt: number;
  el: string;
  where: string;
  text: string;
  box: string;
  detail: string;
  /** How many other elements did exactly the same thing. */
  others: number;
};

export type ProbeAnimation = {
  what: string;
  el: string;
  prop: string;
  duration: number;
  delay: number;
  easing: string;
  durationToken: string;
  easingToken: string;
  moves: boolean;
  infinite: boolean;
  t: number;
};

export type ProbeResult = {
  frames: number;
  longest: number;
  events: ProbeEvent[];
  animations: ProbeAnimation[];
  /** Boxes that moved over several frames (what reduced motion must not do). */
  glides: { el: string; where: string; travel: string; frames: number }[];
  scrolls: { el: string; by: number; frames: number }[];
  url: string;
};

export function installRecorder() {
  type Box = [number, number, number, number];
  type State = {
    raw: Box;
    /** Painted, unclipped and in the window. */
    seen: boolean;
    /** Laid out, not transparent, not clipped away: wherever the window is. */
    there: boolean;
    /** Has a box at all (display, visibility). */
    laid: boolean;
    painted: boolean;
    opacity: number;
    text: string;
    bg: string;
    fg: string;
  };
  type Frame = { t: number; dt: number };
  const w = window as unknown as { __probe?: unknown };
  if (w.__probe) return;

  const JUMP = 6;
  const GEOMETRY =
    /^(translate|transform|scale|rotate|width|height|inlineSize|blockSize|minHeight|maxHeight|minBlockSize|maxBlockSize|gridTemplateRows|gridTemplateColumns|top|left|right|bottom|inset|margin|padding|strokeDashoffset|clipPath|offset|flex|gap|borderRadius|borderWidth)/;
  const SKIP =
    /^(display|overlay|visibility|offset|composite|easing|computedOffset)$/;

  let on = false;
  let start = 0;
  let input = 0;
  let frames: Frame[] = [];
  let states = new Map<Element, State>();
  let raws: {
    kind: ProbeEvent["kind"];
    f: number;
    e: Element;
    detail: string;
    box: Box;
    el: string;
    where: string;
    text: string;
  }[] = [];
  let paths = new Map<
    Element,
    { f: number; d: Box; box: Box; covered: boolean; seen: boolean }[]
  >();
  let anims = new Map<Animation, ProbeAnimation>();
  let animatedAt = new WeakMap<Element, number>();
  let coloredAt = new WeakMap<Element, number>();
  let scrollers = new Map<Element, { x: number; y: number }>();
  let scrolls = new Map<Element, { by: number; frames: number }>();
  let viewTransitionAt = -1e9;
  // What an element was under, for once it is gone.
  const ups = new WeakMap<Element, Element>();
  const up = (el: Element) => el.parentElement ?? ups.get(el) ?? null;

  const describe = (el: Element) => {
    const data = [...el.attributes]
      .filter(
        (a) =>
          (a.name.startsWith("data-") && !a.name.startsWith("data-probe")) ||
          a.name === "role" ||
          a.name === "aria-label",
      )
      .slice(0, 4)
      .map((a) => `[${a.name}${a.value ? `="${a.value.slice(0, 40)}"` : ""}]`)
      .join("");
    const cls = (el.getAttribute("class") ?? "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 5)
      .join(".");
    return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ""}${data}`;
  };
  // The nearest ancestors somebody named: what to search the source for.
  const where = (el: Element) => {
    const out: string[] = [];
    for (
      let a = up(el);
      a && a !== document.body && out.length < 3;
      a = up(a)
    ) {
      const cls = (a.getAttribute("class") ?? "")
        .split(/\s+/)
        .find((c) => /^(obj-|cl-|m-|pocket-)|__|module/.test(c));
      const data = [...a.attributes].find(
        (x) => x.name.startsWith("data-") || x.name === "aria-label",
      );
      if (cls || data || /^(dialog|details|form|header|nav)$/i.test(a.tagName))
        out.push(
          `${a.tagName.toLowerCase()}${cls ? `.${cls}` : ""}${data ? `[${data.name}="${data.value.slice(0, 30)}"]` : ""}`,
        );
    }
    return out.join(" < ");
  };
  const textOf = (el: Element) =>
    (
      el.getAttribute("aria-label") ??
      (el as HTMLElement).innerText ??
      el.textContent ??
      ""
    )
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 60);
  const boxed = (b: Box) =>
    `${Math.round(b[2])}×${Math.round(b[3])}@${Math.round(b[0])},${Math.round(b[1])}`;

  let tokens: { durations: [string, number][]; easings: [string, string][] };
  let ruler: HTMLElement;
  const normal = (easing: string) => {
    ruler.style.transitionTimingFunction = easing;
    return getComputedStyle(ruler).transitionTimingFunction;
  };
  const readTokens = () => {
    ruler = document.createElement("i");
    ruler.style.display = "none";
    ruler.setAttribute("data-probe", "");
    document.documentElement.append(ruler);
    const root = getComputedStyle(document.documentElement);
    const names = [
      "spatial-fast",
      "spatial-default",
      "spatial-slow",
      "effects-fast",
      "effects-default",
      "effects-slow",
      "standard-spatial-fast",
      "standard-spatial-default",
      "standard-spatial-slow",
      "exit",
      "pot-projection",
      "loader-spin",
    ];
    tokens = { durations: [], easings: [] };
    for (const name of names) {
      const d = root.getPropertyValue(`--duration-${name}`).trim();
      if (d)
        tokens.durations.push([
          name,
          Number.parseFloat(d) * (/[^m]s$/.test(d) ? 1000 : 1),
        ]);
      for (const suffix of ["", "-fallback"]) {
        const e = root.getPropertyValue(`--easing-${name}${suffix}`).trim();
        if (e) tokens.easings.push([`${name}${suffix}`, normal(e)]);
      }
    }
    // Named by what they are for (M7, M12), not by a duration of their own.
    for (const name of [
      "budget-plan",
      "budget-slip-fall",
      "budget-slip-lift",
    ]) {
      const d = root.getPropertyValue(`--${name}`).trim();
      if (d)
        tokens.durations.push([
          name,
          Number.parseFloat(d) * (/[^m]s$/.test(d) ? 1000 : 1),
        ]);
    }
    const plan = root.getPropertyValue("--easing-budget-plan").trim();
    if (plan) tokens.easings.push(["budget-plan", normal(plan)]);
  };

  const isGeometry = (p: string) => GEOMETRY.test(p);

  // What began or ended since the last frame: on a loaded machine a whole
  // transition can run between two frames, and getAnimations never sees it.
  const between = new Set<Element>();
  const PAINT = /color|shadow|outline|border|fill|stroke/;
  for (const type of ["transitionrun", "transitionend", "animationstart"])
    window.addEventListener(
      type,
      (e) => {
        const t = e as TransitionEvent;
        if (!on || t.pseudoElement || !(t.target instanceof Element)) return;
        if (!PAINT.test(t.propertyName ?? "")) between.add(t.target);
      },
      { capture: true, passive: true },
    );

  function readAnimations(f: number, now: number) {
    for (const el of between) {
      // Taken off the page, or no longer drawn, as its exit began: that exit
      // was never seen.
      if (!el.isConnected || el.getClientRects().length === 0) continue;
      animatedAt.set(el, now);
      coloredAt.set(el, now);
    }
    between.clear();
    for (const a of document.getAnimations()) {
      const effect = a.effect as KeyframeEffect | null;
      const target = effect?.target;
      if (!effect || !target) continue;
      if (a.playState === "finished" || a.playState === "idle") continue;
      const timing = effect.getComputedTiming();
      const infinite = timing.iterations === Number.POSITIVE_INFINITY;
      const keyframes = effect.getKeyframes();
      const props = [
        ...new Set(keyframes.flatMap((k) => Object.keys(k))),
      ].filter((k) => !SKIP.test(k));
      const pseudo = effect.pseudoElement ?? "";
      if (pseudo.startsWith("::view-transition")) viewTransitionAt = now;
      // Changing for real: a rotate from 0 to 0 moves nothing.
      // (A transition only exists when its value changes.)
      const changing = props.filter((p) => {
        if ("transitionProperty" in a) return true;
        const values = keyframes
          .map((k) => (k as Record<string, unknown>)[p])
          .filter((v) => v !== undefined);
        return new Set(values.map(String)).size > 1 || values.length < 2;
      });
      if (!infinite && changing.length > 0) {
        if (
          changing.some((p) => p === "opacity" || isGeometry(p)) &&
          !pseudo.startsWith("::view-transition")
        ) {
          // A backdrop's fade doesn't cover what is in the dialog.
          if (!pseudo) animatedAt.set(target, now);
        }
        coloredAt.set(target, now);
      }
      if (anims.has(a) || changing.length === 0) continue;
      const own = effect.getTiming();
      const easing =
        own.easing && own.easing !== "linear"
          ? own.easing
          : String(keyframes[0]?.easing ?? "linear");
      const shown = normal(easing);
      const duration = Number(timing.duration);
      anims.set(a, {
        what:
          (a as CSSAnimation).animationName ??
          ((a as CSSTransition).transitionProperty ? "transition" : "waapi"),
        el: describe(target) + pseudo,
        prop: changing.join(","),
        duration: Math.round(duration * 10) / 10,
        delay: Math.round(Number(timing.delay)),
        easing: shown.length > 60 ? `${shown.slice(0, 57)}…` : shown,
        durationToken:
          tokens.durations
            .filter(([, ms]) => Math.abs(ms - duration) < 0.6)
            .map(([n]) => n)
            .join("|") || "none",
        easingToken:
          tokens.easings
            .filter(([, e]) => e === shown)
            .map(([n]) => n)
            .join("|") || "none",
        moves: changing.some(isGeometry),
        infinite,
        t: Math.round(now - (input || start)),
      });
    }
    void f;
  }

  const covered = (
    el: Element | null,
    now: number,
    within: number,
    map = animatedAt,
  ) => {
    if (now - viewTransitionAt < within) return true;
    for (let a = el; a; a = up(a))
      if (now - (map.get(a) ?? -1e9) < within) return true;
    return false;
  };

  function read(): Map<Element, State> {
    const out = new Map<Element, State>();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    type Ctx = { o: number; clip: Box | null; fixedClip: null };
    const visit = (el: Element, ctx: Ctx) => {
      // A closed <details> keeps its content's boxes, but nobody sees them.
      if (el.parentElement?.tagName === "DETAILS" && !el.checkVisibility())
        return;
      if (
        el.tagName === "SCRIPT" ||
        el.tagName === "STYLE" ||
        el.tagName === "NEXTJS-PORTAL" ||
        el.tagName === "TEMPLATE" ||
        el.hasAttribute("data-probe")
      )
        return;
      const s = getComputedStyle(el);
      if (s.display === "none") return;
      if (el.parentElement) ups.set(el, el.parentElement);
      const contents = s.display === "contents";
      const r = el.getBoundingClientRect();
      const raw: Box = [r.x, r.y, r.width, r.height];
      const top =
        el instanceof HTMLDialogElement ||
        (el.hasAttribute("popover") && el.matches(":popover-open"));
      const o = ctx.o * Number(s.opacity);
      const clip = top || s.position === "fixed" ? null : ctx.clip;
      let x0 = raw[0];
      let y0 = raw[1];
      let x1 = raw[0] + raw[2];
      let y1 = raw[1] + raw[3];
      if (clip) {
        x0 = Math.max(x0, clip[0]);
        y0 = Math.max(y0, clip[1]);
        x1 = Math.min(x1, clip[2]);
        y1 = Math.min(y1, clip[3]);
      }
      let text = "";
      for (const n of el.childNodes)
        if (n.nodeType === 3) text += n.nodeValue ?? "";
      text = text.trim();
      const svg = el.tagName.toLowerCase() === "svg";
      const clear = /^(transparent|rgba\(.*, 0\))$/;
      const painted =
        text !== "" ||
        svg ||
        el.tagName === "IMG" ||
        el.tagName === "INPUT" ||
        !clear.test(s.backgroundColor) ||
        s.backgroundImage !== "none" ||
        s.boxShadow !== "none" ||
        (Number.parseFloat(s.borderTopWidth) > 0 &&
          !clear.test(s.borderTopColor));
      const tiny = raw[2] <= 1.5 || raw[3] <= 1.5;
      const hidden = s.visibility === "hidden";
      const there =
        !contents && !hidden && !tiny && o > 0.08 && (x1 - x0) * (y1 - y0) > 16;
      out.set(el, {
        raw,
        laid: !tiny && !hidden && !contents,
        there,
        seen: there && painted && x1 > 0 && y1 > 0 && x0 < vw && y0 < vh,
        painted,
        opacity: o,
        text: text.replace(/\s+/g, " "),
        bg: s.backgroundColor,
        fg: s.color,
      });
      if (svg) return;
      let inner = clip;
      if (
        !contents &&
        (s.overflowX !== "visible" ||
          s.overflowY !== "visible" ||
          s.contain.includes("paint"))
      )
        inner = [x0, y0, x1, y1];
      for (const child of el.children)
        visit(child, { o, clip: inner, fixedClip: null });
    };
    if (document.body)
      visit(document.body, { o: 1, clip: null, fixedClip: null });
    return out;
  }

  const scrolledBy = (el: Element, moved: Map<Element, [number, number]>) => {
    let x = 0;
    let y = 0;
    for (let a: Element | null = el; a; a = a.parentElement) {
      const d = moved.get(a);
      if (d && a !== el) {
        x += d[0];
        y += d[1];
      }
    }
    return [x, y] as const;
  };

  function sample(f: number, now: number) {
    // Scrolls since the last frame.
    const moved = new Map<Element, [number, number]>();
    const root = document.scrollingElement ?? document.documentElement;
    const watched = new Set<Element>([root, ...scrollers.keys()]);
    for (const el of watched) {
      const was = scrollers.get(el);
      const at = { x: el.scrollLeft, y: el.scrollTop };
      scrollers.set(el, at);
      if (was && (was.x !== at.x || was.y !== at.y)) {
        moved.set(el === root ? document.documentElement : el, [
          at.x - was.x,
          at.y - was.y,
        ]);
        const s = scrolls.get(el) ?? { by: 0, frames: 0 };
        s.by += at.y - was.y + at.x - was.x;
        s.frames++;
        scrolls.set(el, s);
      }
    }
    readAnimations(f, now);
    const next = read();
    const appeared: Element[] = [];
    const vanished: Element[] = [];
    const prev = states;
    for (const [el, s] of next) {
      const p = prev.get(el);
      const scrolled = scrolledBy(el, moved);
      const inScroll = scrolled[0] !== 0 || scrolled[1] !== 0;
      // Outside the window or its scroller a frame ago is not an arrival.
      if (s.seen && !p?.there) {
        if (!inScroll && s.opacity > 0.55 && !covered(el, now, 40))
          appeared.push(el);
        continue;
      }
      if (!p) continue;
      if (!s.laid || !p.laid) continue;
      // Behind a scroll only what it doesn't explain counts.
      const d: Box = [
        s.raw[0] - p.raw[0] + scrolled[0],
        s.raw[1] - p.raw[1] + scrolled[1],
        s.raw[2] - p.raw[2],
        s.raw[3] - p.raw[3],
      ];
      // What sticks keeps its place under a scroll: no move either way.
      for (const i of [0, 1]) if (Math.abs(s.raw[i] - p.raw[i]) < 1) d[i] = 0;
      if (d.some((v) => Math.abs(v) > 0.5)) {
        const list = paths.get(el) ?? [];
        list.push({
          f,
          d,
          box: s.raw,
          covered: covered(el, now, 40),
          seen: s.seen && p.seen,
        });
        paths.set(el, list);
      }
      if (s.seen && p.seen) {
        if (
          s.text !== p.text &&
          p.text &&
          s.text &&
          !covered(el, now, 40) &&
          s.opacity > 0.55
        )
          raws.push({
            kind: "swap",
            f,
            e: el,
            detail: `“${p.text.slice(0, 30)}” → “${s.text.slice(0, 30)}”`,
            box: s.raw,
            el: describe(el),
            where: where(el),
            text: textOf(el),
          });
        const parent = el.parentElement;
        const pp = parent ? prev.get(parent) : undefined;
        const ps = parent ? next.get(parent) : undefined;
        const fg = s.fg !== p.fg && !(pp && ps && pp.fg !== ps.fg);
        const bg = s.bg !== p.bg;
        if ((fg || bg) && !covered(el, now, 40, coloredAt))
          raws.push({
            kind: "color",
            f,
            e: el,
            detail: [
              bg ? `background ${p.bg} → ${s.bg}` : "",
              fg ? `color ${p.fg} → ${s.fg}` : "",
            ]
              .filter(Boolean)
              .join("; "),
            box: s.raw,
            el: describe(el),
            where: where(el),
            text: textOf(el),
          });
      }
      if (!s.there && p.seen && !inScroll && p.opacity > 0.4) {
        // Hidden or clipped away in one frame.
        if (!covered(el, now, 90)) vanished.push(el);
      }
    }
    for (const [el, p] of prev)
      if (p.seen && !next.has(el) && p.opacity > 0.4 && !covered(el, now, 90)) {
        // A removed parent keeps its own history: walk what it was under.
        vanished.push(el);
      }
    // A remount: the same words in the same place are not a change.
    const key = (b: Box, el: Element) =>
      `${el.tagName}:${Math.round(b[0] / 3)}:${Math.round(b[1] / 3)}:${Math.round(b[3] / 3)}`;
    const gone = new Map<string, Element>();
    for (const el of vanished) {
      const p = prev.get(el);
      if (p) gone.set(key(p.raw, el), el);
    }
    const matched = new Set<Element>();
    const swaps: [Element, Element][] = [];
    for (const el of appeared) {
      const s = next.get(el);
      const old = s && gone.get(key(s.raw, el));
      const was = old && prev.get(old);
      if (!s || !old || !was) continue;
      if (was.text === s.text && was.bg === s.bg) {
        matched.add(el);
        matched.add(old);
      } else if (was.text && s.text) {
        swaps.push([old, el]);
        matched.add(el);
        matched.add(old);
      }
    }
    for (const [old, el] of swaps) {
      const s = next.get(el) as State;
      raws.push({
        kind: "swap",
        f,
        e: el,
        detail: `“${prev.get(old)?.text.slice(0, 30)}” → “${s.text.slice(0, 30)}” (remounted)`,
        box: s.raw,
        el: describe(el),
        where: where(el),
        text: textOf(el),
      });
    }
    const roots = (list: Element[]) => {
      const set = new Set(list);
      return list.filter((el) => {
        for (let a = up(el); a; a = up(a)) if (set.has(a)) return false;
        return true;
      });
    };
    for (const el of roots(appeared.filter((e) => !matched.has(e)))) {
      const s = next.get(el) as State;
      raws.push({
        kind: "appear",
        f,
        e: el,
        detail: `opacity ${s.opacity.toFixed(2)} on its first frame`,
        box: s.raw,
        el: describe(el),
        where: where(el),
        text: textOf(el),
      });
    }
    // A removed row whose copy fades where it stood (RowFades) is leaving.
    const copies = new Set(
      [...next]
        .filter(([el]) => el.hasAttribute("data-row-out"))
        .map(([el, s]) => key(s.raw, el)),
    );
    for (const el of roots(vanished.filter((e) => !matched.has(e)))) {
      if (copies.has(key((prev.get(el) as State).raw, el))) continue;
      const p = prev.get(el) as State;
      raws.push({
        kind: "vanish",
        f,
        e: el,
        detail: `opacity ${p.opacity.toFixed(2)} on its last frame`,
        box: p.raw,
        el: describe(el),
        where: where(el),
        text: textOf(el),
      });
    }
    states = next;
  }

  let last = 0;
  const tick = () => {
    if (!on) return;
    const now = performance.now();
    const f = frames.length;
    frames.push({ t: now, dt: now - last });
    last = now;
    sample(f, now);
    requestAnimationFrame(tick);
  };

  const noteInput = () => {
    if (on && !input) input = performance.now();
  };
  for (const type of ["pointerdown", "keydown", "popstate", "input"])
    window.addEventListener(type, noteInput, { capture: true });
  // Any scroller that moves is watched from then on.
  window.addEventListener(
    "scroll",
    (e) => {
      const t = e.target;
      if (on && t instanceof Element && !scrollers.has(t))
        scrollers.set(t, { x: t.scrollLeft, y: t.scrollTop });
    },
    { capture: true, passive: true },
  );

  const api = {
    start() {
      if (!ruler?.isConnected) readTokens();
      frames = [];
      raws = [];
      paths = new Map();
      anims = new Map();
      animatedAt = new WeakMap();
      coloredAt = new WeakMap();
      scrollers = new Map();
      scrolls = new Map();
      viewTransitionAt = -1e9;
      input = 0;
      for (const el of document.querySelectorAll("*"))
        if (
          el.scrollHeight > el.clientHeight + 1 ||
          el.scrollWidth > el.clientWidth + 1
        ) {
          const o = getComputedStyle(el);
          if (/auto|scroll|hidden/.test(o.overflowY + o.overflowX))
            scrollers.set(el, { x: el.scrollLeft, y: el.scrollTop });
        }
      start = performance.now();
      last = start;
      on = true;
      states = read();
      requestAnimationFrame(tick);
    },
    /** ms since the input (0 before it). */
    since: () => (input ? performance.now() - input : 0),
    /** The mouse's next move is the input: a hover. */
    onMove: () =>
      window.addEventListener("pointermove", noteInput, {
        capture: true,
        once: true,
      }),
    stop(): ProbeResult {
      on = false;
      const t0 = input || start;
      const first = frames.findIndex((x) => x.t >= t0);
      const at = (f: number) => ({
        t: Math.round((frames[f]?.t ?? 0) - t0),
        frame: f - Math.max(0, first) + 1,
        dt: Math.round(frames[f]?.dt ?? 0),
      });
      const events: ProbeEvent[] = [];
      const glides: ProbeResult["glides"] = [];
      // One frame that did most of an element's travel is a jump.
      const jumps: {
        e: Element;
        f: number;
        d: Box;
        box: Box;
        share: number;
        covered: boolean;
      }[] = [];
      for (const [e, path] of paths) {
        for (const axes of [
          [0, 1],
          [2, 3],
        ]) {
          const step = (d: Box) =>
            Math.max(Math.abs(d[axes[0]]), Math.abs(d[axes[1]]));
          const total = path.reduce((sum, p) => sum + step(p.d), 0);
          if (total <= JUMP) continue;
          if (!path.some((p) => p.seen)) continue;
          const big = path.reduce((a, b) => (step(b.d) > step(a.d) ? b : a));
          if (!big.seen) continue;
          const size = step(big.d);
          const share = size / total;
          const allowed = Math.min(
            0.9,
            0.45 * Math.max(1, (frames[big.f]?.dt ?? 17) / 17),
          );
          const count = path.filter((p) => step(p.d) > 0.5).length;
          if (size > JUMP && (count < 3 || share > allowed)) {
            if (big.covered && count >= 3 && (frames[big.f]?.dt ?? 0) > 34)
              continue;
            const d: Box = [0, 0, 0, 0];
            d[axes[0]] = big.d[axes[0]];
            d[axes[1]] = big.d[axes[1]];
            jumps.push({
              e,
              f: big.f,
              d,
              box: big.box,
              share,
              covered: big.covered,
            });
          } else if (
            count >= 4 &&
            axes[0] === 0 &&
            !e.parentElement?.closest("[data-probe]")
          )
            glides.push({
              el: describe(e),
              where: where(e),
              travel: `${Math.round(total)}px`,
              frames: count,
            });
        }
      }
      // The same jump by a parent and its children, or by a list's rows.
      const groups = new Map<string, typeof jumps>();
      for (const j of jumps) {
        const k = `${j.f}:${j.d.map((v) => Math.round(v / 2)).join()}`;
        groups.set(k, [...(groups.get(k) ?? []), j]);
      }
      for (const list of groups.values()) {
        const painted = list.find((j) => states.get(j.e)?.seen) ?? list[0];
        const j = painted;
        const resize = j.d[2] !== 0 || j.d[3] !== 0;
        events.push({
          kind: resize ? "resize" : "move",
          ...at(j.f),
          el: describe(j.e),
          where: where(j.e),
          text: textOf(j.e),
          box: boxed(j.box),
          detail: `${j.d
            .map((v, i) =>
              Math.abs(v) > 0.5
                ? `${["x", "y", "w", "h"][i]} ${v > 0 ? "+" : ""}${Math.round(v)}`
                : "",
            )
            .filter(Boolean)
            .join(
              ", ",
            )} px, ${Math.round(j.share * 100)} % of its travel${j.covered ? ", an animation on it" : ""}`,
          others: list.length - 1,
        });
      }
      const seen = new Map<string, ProbeEvent>();
      for (const r of raws) {
        const k = `${r.kind}:${r.f}:${r.el}:${r.kind === "color" ? r.detail : ""}`;
        const same = seen.get(k);
        if (same) {
          same.others++;
          continue;
        }
        const event: ProbeEvent = {
          kind: r.kind,
          ...at(r.f),
          el: r.el,
          where: r.where,
          text: r.text,
          box: boxed(r.box),
          detail: r.detail,
          others: 0,
        };
        seen.set(k, event);
        events.push(event);
      }
      events.sort((a, b) => a.t - b.t);
      const byLook = new Map<string, ProbeAnimation & { n: number }>();
      for (const a of anims.values()) {
        const k = [a.what, a.prop, a.duration, a.easing, a.el].join();
        if (!byLook.has(k)) byLook.set(k, { ...a, n: 1 });
      }
      return {
        frames: frames.length - Math.max(0, first),
        longest: Math.round(
          Math.max(0, ...frames.slice(Math.max(1, first)).map((x) => x.dt)),
        ),
        events,
        animations: [...byLook.values()],
        glides: glides.slice(0, 12),
        scrolls: [...scrolls]
          .map(([el, s]) => ({
            el: describe(el),
            by: Math.round(s.by),
            frames: s.frames,
          }))
          .filter((s) => s.by !== 0),
        url: location.pathname + location.search,
      };
    },
  };
  w.__probe = api;
  // A page that loads while the probe is on: record its first frames.
  try {
    if (sessionStorage.getItem("__probe-load") === "1") {
      const begin = () => {
        if (!document.body || !document.head?.querySelector("link,style"))
          return requestAnimationFrame(begin);
        api.start();
        input = performance.now();
      };
      begin();
    }
  } catch {}
}
