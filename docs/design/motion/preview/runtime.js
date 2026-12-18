"use strict";

const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;

const catalogue = JSON.parse($("#catalog").textContent);
const { groups, records, components, tokens: T } = catalogue;
const specs = new Map(),
  phases = new Map();
for (const [index, group] of groups.entries()) {
  group.index = index;
  group.name = group.title;
  group.list = group.items;
  for (const spec of group.list) {
    Object.assign(spec, {
      platform: spec.scope,
      names: spec.components.join(" "),
      group,
      uses: [],
    });
    specs.set(spec.id, spec);
    phases.set(spec.id, spec.states.join(","));
  }
}
for (const row of records) {
  row.spec = specs.get(row.preview);
  row.current = row.outcome;
  row.platform = row.web === "n/a" ? "a" : row.android === "n/a" ? "w" : "";
  row.spec.uses.push(row);
}
const paths = {
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  map: "M3 4h6v5H3z M15 15h6v5h-6z M6 9v6q0 2.5 3 2.5h6 M15 4h6v5h-6z M9 6.5h6",
  play: "M7 4.5v15l12-7.5z",
  demos: "M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2 M10 8v8l6-4z",
  pointer:
    "M8.5 12V5a1.7 1.7 0 0 1 3.4 0v6-2a1.6 1.6 0 0 1 3.2 0v2-1a1.6 1.6 0 1 1 3.2 0v2a1.5 1.5 0 0 1 3 0v3a7 7 0 0 1-7 7c-5 0-6-2-10.2-7.6-1.6-2.2 1-3.7 2.4-2.4l2 2z M5 7H2 M5.5 3 4 1.5",
  spark:
    "M10 3q.7 8.3 8 9-7.3.8-8 9-.7-8.2-8-9 7.3-.7 8-9z M19 2v6 M16 5h6 M19 16v5 M16.5 18.5h5",
  route: "M3 10 21 3l-7 18-3-8z",
  layers: "M2 8l10-5 10 5-10 5z M2 12l10 5 10-5 M2 16l10 5 10-5",
  motion: "M3 7h6M3 12h3M3 17h6 M22 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0",
  down: "M6 9l6 6 6-6",
  pause: "M8 5v14M16 5v14",
  loop: "M20 9V8a3 3 0 0 0-3-3H4l3-3M4 5l3 3 M4 15v1a3 3 0 0 0 3 3h13l-3 3m3-3-3-3",
  moon: "M20.7 14a9 9 0 0 1-11-11 9.2 9.2 0 1 0 11 11z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  hamburger: "M3 6h18M3 12h18M3 18h18",
  expand: "M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7",
  replay: "M4 10a8.3 8.3 0 1 1 1.3 7M4 4v6h6",
  reset: "M4 8V3m0 5h5M4 8a9 9 0 1 1-.5 7M12 8v5l3 1.5",
  stop: "M5 5h14v14H5z",
};
function icon(name, size = 21) {
  if (!paths[name])
    return (
      '<span aria-hidden="true" class="sym" style="--sz:' +
      size +
      'px">' +
      name +
      "</span>"
    );
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" width="' +
    size +
    '" height="' +
    size +
    '" fill="' +
    (["play", "stop"].includes(name) ? "currentColor" : "none") +
    '" stroke="currentColor" stroke-width="' +
    (name === "pause" ? 3 : 1.9) +
    '" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
const I = icon,
  tick =
    '<svg class="tickSvg" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9.5 18 20 6" pathLength="1"/></svg>';
const btn = (label, cls = "text", extra = "") =>
  '<button class="' + cls + '" ' + extra + ">" + label + "</button>";
const base = (label, cls = "", extra = "") =>
  btn('<span class="face">' + label + "</span>", "base " + cls, extra);
const fab = (cls = "") =>
  base(
    '<i class="rim"></i>' + I("add", 32),
    "fab " + cls,
    'aria-label="Ajouter une dépense"',
  );
const round = (i, name, cls = "") =>
  btn(I(i), "round circle " + cls, 'aria-label="' + name + '"');
const box = (inner, cls = "") =>
  '<div class="box ' + cls + '">' + inner + "</div>";
const avatar = (i, color = "") =>
  '<span class="avatar ' + color + '">' + I(i) + "</span>";
const caption = (a, b) => "<div><b>" + a + "</b><small>" + b + "</small></div>";
const line = (i, title, n, color = "", sub = "") =>
  '<div class="row">' +
  avatar(i, color) +
  '<div style="flex:1">' +
  title +
  (sub ? "<small>" + sub + "</small>" : "") +
  '</div><b class="num">' +
  n +
  "</b></div>";
const money = (c) =>
  (c < 0 ? "−" : "") +
  Math.trunc(Math.abs(c) / 100).toLocaleString("fr-FR") +
  "," +
  String(Math.abs(c) % 100).padStart(2, "0") +
  " €";
const times = catalogue.curves;
const css = getComputedStyle(root);
const curves = {
  spin: { name: "linear", ms: T.spin, ease: "linear" },
  drop: { name: "coin drop", ms: 950, ease: "ease-in" },
};
for (const [id, name] of Object.entries(times)) {
  const read = (k) => css.getPropertyValue("--" + k + "-" + name).trim();
  const ease = read("easing");
  curves[id] = {
    name,
    ms: Number.parseInt(read("duration"), 10),
    ease: CSS.supports("animation-timing-function", ease)
      ? ease
      : css.getPropertyValue("--easing-" + name + "-fallback").trim(),
  };
}
let reduced = matchMedia("(prefers-reduced-motion: reduce)").matches,
  paused = false,
  looping = false,
  speed = 1,
  platform = "",
  currentView = 0,
  last = null,
  queue = 0,
  replayGroup = null;
const active = new Set(),
  widgets = new Set();
const seconds = (s) =>
  s.id === "header" || s.id === "headerQuiet"
    ? "Scroll-linked"
    : s.curve === "spin"
      ? "1 s / turn"
      : (s.durationMs ?? curves[s.curve].ms) + " ms";
const humanPlatform = (p) =>
  p === "w" ? "Web" : p === "a" ? "Android" : "Web & Android";
const normalize = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const byPlatform = (p) => !platform || !p || platform === p;

// Animation clocks use the same timeline as visible effects, including gaps
// between steps. Reset cancels every clock attached to the specimen.
function animate(el, frames, duration, easing = "linear", delay = 0) {
  const anim = el.animate(frames, {
    duration,
    easing,
    delay,
    fill: "backwards",
  });
  anim.playbackRate = speed;
  if (paused) anim.pause();
  active.add(anim);
  const done = () => active.delete(anim);
  anim.finished.then(done, done);
  return anim;
}
function makeWidget(host, spec) {
  const stage = $(".stage", host),
    play = $(".replay", host);
  let generation = 0,
    cycle = 0,
    run,
    synthetic = false,
    clocks = new Set(),
    cleanups = [],
    destroyed = false;
  const widget = {
    host,
    spec,
    play: playDemo,
    reset,
    destroy,
    stopLoop: () => cycle++,
  };
  widgets.add(widget);
  function cancel() {
    generation++;
    cleanups.forEach((f) => f());
    cleanups = [];
    for (const a of clocks) a.cancel();
    clocks.clear();
    host.classList.remove("playing");
  }
  function reset() {
    cycle++;
    cancel();
    host.classList.remove("used");
    stage.innerHTML = '<div lang="fr" class="demo"></div>';
    const el = stage.firstElementChild,
      token = generation;
    const valid = () => !destroyed && generation === token;
    const q = (s) => $(s, el),
      all = (s) => $$(s, el);
    const add = (a) => {
      clocks.add(a);
      const done = () => clocks.delete(a);
      a.finished.then(done, done);
      return a;
    };
    const wait = async (ms) => {
      if (!valid()) return false;
      const a = add(animate(stage, [{}, {}], ms));
      try {
        await a.finished;
        return valid();
      } catch {
        return false;
      }
    };
    const after = (ms, fn) =>
      wait(ms).then((ok) => {
        if (ok) fn();
      });
    const motion = (
      node,
      frames,
      curve = "standard",
      delay = 0,
      ms,
      keep = false,
    ) => {
      if (!node || !valid()) return;
      const c = curves[curve];
      if (reduced && !keep) {
        frames = [{ opacity: 0.55 }, { opacity: 1 }];
        ms = curves.exit.ms;
        delay = 0;
        curve = "fade";
      }
      if (reduced && keep && curve !== "slowFx") {
        ms = Math.min(ms || curves.exit.ms, curves.exit.ms);
        delay = 0;
      }
      return add(animate(node, frames, ms ?? c.ms, curves[curve].ease, delay));
    };
    // Read the painted value before cancelling a previous flight. An interrupted
    // fill, indicator or gesture must continue from where the user left it.
    const settle = (node, target, curve = "standard", delay = 0) => {
      const style = getComputedStyle(node),
        from = {};
      for (const key in target) from[key] = style[key];
      node
        .getAnimations()
        .filter((a) => a.isSettle)
        .forEach((a) => a.cancel());
      Object.assign(node.style, target);
      if (reduced || Object.keys(target).every((k) => target[k] === from[k]))
        return;
      const flight = motion(
        node,
        [from, target],
        curve,
        delay,
        spec.durationMs,
      );
      if (flight) flight.isSettle = true;
      return flight;
    };
    // Hold the final frame until the owner removes the surface. Otherwise a
    // completed exit can flash its initial state while the next step paints.
    const depart = (node, to = {}, duration = curves.exit.ms) => {
      const style = getComputedStyle(node),
        from = { opacity: style.opacity };
      if (reduced) to = {};
      for (const key in to) from[key] = style[key];
      const a = motion(
        node,
        [from, { ...to, opacity: 0 }],
        "exit",
        0,
        duration,
        true,
      );
      if (a) a.effect.updateTiming({ fill: "both" });
      return a;
    };
    const soften = (node) =>
      motion(
        node,
        [{ opacity: 0.64 }, { opacity: 1 }],
        "fade",
        0,
        curves.fade.ms,
        true,
      );
    const enter = (node, y = 8, delay = 0) =>
      motion(
        node,
        [
          { transform: "translateY(" + y + "px)", opacity: 0 },
          { transform: "translateY(0)", opacity: 1 },
        ],
        "standard",
        delay,
      );
    const fade = (node) =>
      motion(
        node,
        [{ opacity: 0 }, { opacity: 1 }],
        "fade",
        0,
        reduced ? curves.exit.ms : curves.fade.ms,
        true,
      );
    const pop = (node) =>
      motion(
        node,
        [
          { transform: "scale(.64)", opacity: 0 },
          { transform: "scale(1)", opacity: 1 },
        ],
        "fast",
      );
    const ink = (node) =>
      motion(
        node,
        [
          { strokeDasharray: "1", strokeDashoffset: 1 },
          { strokeDasharray: "1", strokeDashoffset: 0 },
        ],
        "fade",
      );
    const spin = (node, n = 1) => {
      if (!reduced)
        motion(
          node,
          [
            { transform: "rotate(0deg)" },
            { transform: "rotate(" + n * 360 + "deg)" },
          ],
          "spin",
          0,
          T.spin * n,
        );
    };
    function show(html, cls = "") {
      el.className = "demo " + cls;
      el.innerHTML = html;
      return el;
    }
    const center = (html) => show(html, "center");
    const click = (selector = "button") => {
      const target = typeof selector === "string" ? q(selector) : selector;
      if (valid() && target) {
        synthetic = true;
        try {
          target.click();
        } finally {
          synthetic = false;
        }
      }
    };
    const script =
      (...steps) =>
      async () => {
        const seq = cycle;
        for (const s of steps) {
          if (!valid() || seq !== cycle) return;
          if (typeof s === "number") {
            if (!(await wait(s))) return;
          } else if (typeof s === "function") s();
          else click(s);
        }
      };
    const on = (node, event, handler, opts) => {
      node.addEventListener(event, handler, opts);
      cleanups.push(() => node.removeEventListener(event, handler, opts));
    };
    const ctx = {
      el,
      q,
      all,
      valid,
      cleanup: (fn) => cleanups.push(fn),
      show,
      center,
      motion,
      settle,
      depart,
      soften,
      enter,
      fade,
      ink,
      pop,
      spin,
      script,
      click,
      wait,
      after,
      on,
      spec,
      host,
      synthetic: () => synthetic,
    };
    run = spec.group.index === 10 ? flow(ctx) : example(ctx);
    if (typeof run !== "function") throw Error("Missing replay " + spec.id);
    // Keep press handlers local. Replacing the demo also retires its events.
    const lift = (b, down) => {
      if (!b || (down && b.disabled)) return;
      const face = $(".face,.keyFace", b) || b;
      const start = getComputedStyle(face).transform;
      b.classList.toggle("down", down);
      const end = down ? "translateY(" + T.press + "px)" : "translateY(0)";
      face
        .getAnimations()
        .filter((a) => a.isTravel)
        .forEach((a) => a.cancel());
      face.style.transform = end;
      if (!reduced) {
        const a = motion(
          face,
          [{ transform: start }, { transform: end }],
          "base",
        );
        if (a) a.isTravel = true;
      }
    };
    let held = null;
    const release = () => {
      lift(held, false);
      held = null;
    };
    on(el, "pointerdown", (e) => {
      held = e.target.closest(".base,.key");
      lift(held, true);
    });
    on(el, "pointermove", (e) => {
      if (held) {
        const r = held.getBoundingClientRect();
        if (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        )
          release();
      }
    });
    for (const ev of ["pointerup", "pointercancel", "pointerleave", "keyup"])
      on(el, ev, release);
    on(el, "focusout", (e) => {
      if (held === e.target) release();
    });
    on(el, "keydown", (e) => {
      if (!e.repeat && [" ", "Enter"].includes(e.key)) {
        held = e.target.closest(".base,.key");
        lift(held, true);
      }
    });
    on(
      el,
      "click",
      (e) => {
        const b = e.target.closest(".base,.key");
        if (!b) return;
        // Enter can disable or replace its own target before keyup is delivered.
        const keyboard = held === b && e.detail === 0;
        if (keyboard) release();
        if ((!synthetic && !keyboard) || reduced) return;
        motion(
          $(".face,.keyFace", b) || b,
          [
            { translate: "0 0" },
            { translate: "0 " + T.press + "px", offset: 0.37 },
            { translate: "0 0" },
          ],
          "base",
          0,
          230,
        );
      },
      true,
    );
  }
  function destroy() {
    destroyed = true;
    cancel();
    widgets.delete(widget);
    if (last === widget) last = null;
  }
  async function playDemo(batch = false) {
    if (destroyed) return;
    if (!batch) {
      stopQueue();
      setPaused(false);
      if (last && last !== widget) last.stopLoop();
      last = widget;
    }
    for (;;) {
      reset();
      const seq = cycle;
      host.classList.add("used", "playing");
      await run();
      if (destroyed || cycle !== seq) return;
      host.classList.remove("playing");
      if (!looping || batch || last !== widget) return;
    }
  }
  play.onclick = () => playDemo();
  $(".reset", host).onclick = () => {
    stopQueue();
    reset();
    if (last === widget) last = null;
  };
  function interrupt(e) {
    host.classList.add("used");
    if (e.isTrusted) {
      cycle++;
      host.classList.remove("playing");
      stopQueue();
      if (last === widget) last = null;
    }
  }
  stage.addEventListener("pointerdown", interrupt, true);
  stage.addEventListener("keydown", interrupt, true);
  reset();
  return widget;
}
function drawDigits(ctx, holder, before, after, quiet = false) {
  const { motion } = ctx,
    old = money(before),
    text = money(after);
  // A second change can arrive while a column is still rolling. Preserve
  // its sub-digit position, including when undo reverses the roll.
  const interrupted = $$(".digit", holder).map((n) => {
    const strip = $("i", n);
    if (!strip) return null;
    return {
      pair: strip.dataset.pair,
      offset: getComputedStyle(strip).transform,
    };
  });
  holder.setAttribute("aria-label", text);
  holder.innerHTML = '<span class="marker"></span>';
  let place = 0;
  const positions = [];
  for (let i = text.length - 1; i >= 0; i--)
    if (/\d/.test(text[i])) positions[i] = place++;
  for (let i = 0; i < text.length; i++) {
    const prev = old[old.length - text.length + i],
      ch = text[i];
    const column = document.createElement("span");
    column.className = "digit";
    column.setAttribute("aria-hidden", "true");
    column.textContent = ch;
    holder.append(column);
    if (
      quiet ||
      reduced ||
      prev === ch ||
      !/[0-9]/.test(ch) ||
      !/[0-9]/.test(prev || "")
    )
      continue;
    const strip = document.createElement("i");
    // Only the committed digit belongs in the text, even during slow playback.
    // The adjoining outgoing digit is painted on the same two-line strip.
    const up = before < after;
    strip.textContent = ch;
    strip.dataset.previous = prev;
    strip.dataset.pair = up ? prev + ch : ch + prev;
    strip.className = up ? "rollUp" : "rollDown";
    column.replaceChildren(strip);
    strip.style.transform = up ? "translateY(-50%)" : "none";
    const prior = interrupted[i],
      reverse = prior?.pair === strip.dataset.pair;
    const start = reverse
      ? prior.offset
      : up
        ? "translateY(0)"
        : "translateY(-50%)";
    const a = motion(
      strip,
      [{ transform: start }, { transform: strip.style.transform }],
      "medium",
      reverse ? 0 : Math.min(positions[i], T.cap - 1) * T.digit,
    );
    if (a)
      a.onfinish = () => {
        column.textContent = ch;
      };
  }
  if (reduced || quiet) ctx.soften(holder);
  else
    motion(
      $(".marker", holder),
      [{ scale: "1.045 1" }, { scale: "1 1" }],
      "base",
    );
}
const hero = (value = 78565) =>
  '<div class="hero"><div>Reste à dépenser</div><div class="amountText" role="img" aria-label="' +
  money(value) +
  '"><span class="marker"></span>' +
  money(value) +
  "</div></div>";
const snack = (text, action = "Annuler") =>
  '<div class="snackbar" role="status"><span>' +
  text +
  "</span>" +
  btn(action) +
  "</div>";
const food = () => line("shopping_cart", "Courses", "4,20 €", "green");
const handoff = (el) => {
  const node = $("button:not(:disabled),input", el);
  if (node) node.focus({ preventScroll: true });
};
function drag(ctx, n, axis, move, end) {
  let x,
    y,
    id,
    claimed = false,
    cancel = false;
  n.style.touchAction = axis === "x" ? "pan-y" : "pan-x";
  n.onpointerdown = (e) => {
    if (id != null) {
      cancel = true;
      move(0);
      return;
    }
    if (e.button !== 0) return;
    x = e.clientX;
    y = e.clientY;
    id = e.pointerId;
    cancel = false;
    claimed = false;
    if (!e.target.closest("button") || e.target.closest("button") === n)
      n.setPointerCapture(id);
    else id = null;
  };
  n.onpointermove = (e) => {
    if (id !== e.pointerId || cancel) return;
    const [d, other] =
      axis === "x"
        ? [e.clientX - x, e.clientY - y]
        : [e.clientY - y, e.clientX - x];
    if (!claimed) {
      if (axis === "x" && !["month", "back", "pager"].includes(ctx.spec.id)) {
        if (d <= -16 && -d >= 2 * Math.abs(other)) claimed = true;
        else if (Math.abs(other) >= 8 || Math.abs(d) >= 16) cancel = true;
      } else if (Math.abs(d) > 7 && Math.abs(d) >= Math.abs(other))
        claimed = true;
      else if (Math.abs(other) > 8) cancel = true;
    }
    if (claimed) move(d);
  };
  n.onpointerup = n.onpointercancel = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    if (claimed || cancel || e.type === "pointercancel") {
      const d = axis === "x" ? e.clientX - x : e.clientY - y;
      end(e.type === "pointercancel" || cancel ? 0 : d);
      const swallow = (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
      };
      n.addEventListener("click", swallow, { once: true, capture: true });
      setTimeout(() => n.removeEventListener("click", swallow, true), 0);
    }
  };
}

/* EXAMPLES */
const tall = new Set(
  "expand pager radio keypad validate search select months menu sheet dialog rail header arrival detail balance ink bar over chart year insert remove filter auto highlight reorder skeleton progress code unlock pocketPages headerQuiet holdAdd slip pocketClose objectPress lineOpen readDay laterLevel".split(
    " ",
  ),
);
const groupIcons = ["grid", "map", "demos"],
  views = ["Library", "Interaction map", "Connected demos"];
const query = $("#query"),
  results = $("#results"),
  inspector = $("#inspector"),
  details = $("#details");
const lib = groups.slice(0, -1),
  flows = groups.at(-1);
const widgetsByNode = new WeakMap();
let inspectWidget,
  selectedGroup = -1,
  noticeTimer,
  queryFrame;
function notice(message) {
  $("#notice").textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($("#notice").textContent = ""), 2100);
}
function uiBtn(cls, glyph, label) {
  return btn(
    I(glyph, cls === "replay" ? 19 : 16),
    "ico " + cls,
    'title="' + label + '" aria-label="' + label + '"',
  );
}
function stageMarkup(s, tint) {
  return (
    '<div class="stage t' +
    tint +
    (tall.has(s.id) ? " tall" : "") +
    (s.group === flows ? " flowStage" : "") +
    '"></div>'
  );
}
const palette = [0, 1, 2, 5, 3, 4, 2, 3, 5, 1, 0, 4];
function card(s, i) {
  const flow = s.group === flows;
  const n = palette[(s.group.index * 6 + i) % palette.length];
  const info = flow
    ? s.trigger
    : seconds(s) +
      "  ·  " +
      (s.platform ? humanPlatform(s.platform) : s.trigger);
  return (
    '<article class="card" id="sample-' +
    s.id +
    '" data-id="' +
    s.id +
    '" aria-label="' +
    s.title +
    '">' +
    stageMarkup(s, n) +
    '<div class="corner">' +
    uiBtn("reset", "reset", "Reset " + s.title) +
    uiBtn("inspect", "expand", "Inspect " + s.title) +
    "</div>" +
    '<div class="caption"><div><h3>' +
    btn(s.title, "inspect") +
    "</h3><p>" +
    info +
    "</p></div>" +
    uiBtn("replay", "replay", "Replay " + s.title) +
    "</div></article>"
  );
}
function setPaused(value) {
  paused = value;
  root.classList.toggle("paused", paused);
  active.forEach((a) => {
    if (paused) a.pause();
    else a.play();
  });
  syncTools();
}
function setReduced(v) {
  reduced = v;
  root.classList.toggle("reduce", v);
  $("#reduce").setAttribute("aria-checked", v);
  if (widgets.size) {
    stopQueue();
    setPaused(false);
    last = null;
    widgets.forEach((w) => w.reset());
    notice(v ? "Reduced motion on" : "Full motion on");
  }
}
function syncTools() {
  const toggle = (selector, glyph, label, active) => {
    $$(selector).forEach((b) => {
      b.innerHTML = I(glyph, 19);
      b.title = label;
      b.setAttribute("aria-label", label);
      if (active !== undefined) b.setAttribute("aria-pressed", active);
    });
  };
  toggle(
    "#pause,.pauseLocal",
    paused ? "play" : "pause",
    paused ? "Resume playback" : "Pause playback",
  );
  toggle("#loop,.loopLocal", "loop", "Loop the last replay", looping);
  toggle(
    "#theme",
    root.classList.contains("dark") ? "sun" : "moon",
    root.classList.contains("dark") ? "Use light theme" : "Use dark theme",
  );
  $("#speedText").textContent = speed + "×";
  $("#speed").value = String(speed);
  if ($(".speedLocal")) {
    $(".speedLocal").textContent = speed + "×";
    $(".speedLocal").setAttribute(
      "aria-label",
      speed + "× · Change playback speed",
    );
  }
}
function setSpeed(n) {
  speed = n;
  for (const a of active) a.updatePlaybackRate(n);
  syncTools();
}
function toggleLoop() {
  looping = !looping;
  syncTools();
  if (looping && last && !last.host.classList.contains("playing")) last.play();
  else if (looping && !last) {
    if (inspectWidget) inspectWidget.play();
    else notice("Choose Replay to loop an example");
  } else if (!looping && !inspectWidget) notice("Loop off");
}
function stopQueue() {
  queue++;
  replayGroup = null;
  $$(".playSet[aria-pressed=true]").forEach((b) => {
    b.setAttribute("aria-pressed", "false");
    b.innerHTML = I("play", 14) + "Play all";
  });
}
async function playBatch(button) {
  const stop = replayGroup === button;
  stopQueue();
  setPaused(false);
  const items = $$(".card", button.closest(".collection")).map((n) =>
    widgetsByNode.get(n),
  );
  if (stop) {
    items.forEach((w) => w.reset());
    return;
  }
  replayGroup = button;
  const token = queue;
  if (last) {
    last.stopLoop();
    last = null;
  }
  looping = false;
  syncTools();
  button.innerHTML = I("stop", 13) + "Stop";
  button.setAttribute("aria-pressed", "true");
  await Promise.all(items.map((w) => w.play(true)));
  if (token === queue) stopQueue();
}
function searchFor(s) {
  return [
    s.title,
    s.group.name,
    s.trigger,
    s.names,
    s.proposal,
    phases.get(s.id),
    s.id,
    s.curve,
    curves[s.curve].name,
    s.status,
    s.uses
      .map((a) =>
        [a.id, a.components.join(" "), a.action, a.screen, a.current].join(" "),
      )
      .join(" "),
  ].join(" ");
}
function matches(text) {
  const n = normalize(text);
  return normalize(query.value)
    .split(" ")
    .every((k) => n.includes(k));
}
function matching(g) {
  return g.list.filter((s) => byPlatform(s.platform) && matches(searchFor(s)));
}
function selectedRecords() {
  return records.filter(
    (r) =>
      byPlatform(r.platform) &&
      matches(
        [
          r.id,
          r.status,
          r.components.join(" "),
          r.response,
          curves[r.spec.curve].name,
          r.screen,
          r.action,
          r.current,
          r.spec.title,
          r.spec.names,
          r.spec.proposal,
          r.spec.group.name,
        ].join(" "),
      ),
  );
}
function renderNav() {
  $("#views").innerHTML = views
    .map((v, i) =>
      btn(
        I(groupIcons[i], 19) + v,
        "",
        'data-view="' +
          i +
          '"' +
          (i === currentView ? ' aria-current="page"' : ""),
      ),
    )
    .join("");
  $("#families").innerHTML =
    "<h2>Collections</h2>" +
    lib
      .map((g, i) =>
        btn(
          I(g.icon, 19) +
            g.name +
            "<small>" +
            g.list.filter((s) => byPlatform(s.platform)).length +
            "</small>",
          "",
          'data-group="' +
            i +
            '"' +
            (i === selectedGroup && currentView === 0
              ? ' aria-current="location"'
              : ""),
        ),
      )
      .join("");
}
// Shared patterns have different triggers on the screens that use them.
function proposalFor(r) {
  return r.context || r.response;
}
function updateMap(list) {
  const screens = [...new Set(list.map((a) => a.screen))];
  results.innerHTML = screens
    .map((name) => {
      const rows = list.filter((a) => a.screen === name);
      return (
        '<section class="recipe"><h2>' +
        name +
        ' <span class="count">' +
        rows.length +
        '</span></h2><div class="record legend" aria-hidden="true"><div>Trigger</div><div>Current feedback</div><div>Motion decision</div><div>Preview</div></div>' +
        rows
          .map(
            (r) =>
              '<div class="record"><div><b>' +
              r.action +
              "</b><small>" +
              humanPlatform(r.platform) +
              '</small></div><span data-prefix="Current">' +
              r.current +
              '</span><span data-prefix="Proposal">' +
              proposalFor(r) +
              "</span>" +
              btn(
                I("play", 13) + r.spec.title,
                "inspect",
                'data-preview="' + r.spec.id + '" data-row="' + r.id + '"',
              ) +
              "</div>",
          )
          .join("") +
        "</section>"
      );
    })
    .join("");
}
function render() {
  stopQueue();
  last = null;
  for (const w of [...widgets]) if (w !== inspectWidget) w.destroy();
  const map = currentView === 1,
    flowsView = currentView === 2;
  selectedGroup = -1;
  renderNav();
  $("h1").textContent = currentView ? views[currentView] : "Motion library";
  query.placeholder = map
    ? "Search screens and actions…"
    : flowsView
      ? "Search connected demos…"
      : "Search components…";
  let count = 0;
  if (map) {
    const list = selectedRecords();
    count = list.length;
    updateMap(list);
    $("#subtitle").textContent =
      count +
      " actions across " +
      new Set(list.map((r) => r.screen)).size +
      " areas. Choose a preview to inspect its motion decision.";
  } else {
    results.innerHTML = (flowsView ? [flows] : lib)
      .map((g) => {
        const list = matching(g);
        count += list.length;
        if (!list.length) return "";
        return (
          '<section class="collection" id="collection-' +
          g.index +
          '">' +
          (flowsView
            ? ""
            : '<div class="groupTitle"><h2>' +
              g.name +
              '</h2><span class="count">' +
              list.length +
              '</span><div class="line"></div>' +
              btn(
                I("play", 14) + "Play all",
                "playSet",
                'aria-label="Play all ' + g.name + '" aria-pressed="false"',
              ) +
              "</div>") +
          '<div class="grid ' +
          (flowsView ? "flowGrid" : "") +
          '">' +
          list.map((s) => card(s, g.list.indexOf(s))).join("") +
          "</div></section>"
        );
      })
      .join("");
    $("#subtitle").textContent = flowsView
      ? "Replay the flows with sample data. Quick Add rolls an illustrative balance. In Pocket the forecast only rolls when it changes."
      : count +
        " interactive " +
        (count === 1 ? "example" : "examples") +
        " across " +
        $$(".collection").length +
        " " +
        ($$(".collection").length === 1 ? "collection" : "collections") +
        ". Tap a control or replay its motion.";
    $$(".card", results).forEach((node) =>
      widgetsByNode.set(node, makeWidget(node, specs.get(node.dataset.id))),
    );
  }
  if (!count) {
    results.innerHTML =
      '<div class="noResults"><h2>No matches</h2><p>Try a different search or platform.</p>' +
      btn("Clear filters", "clearFilters") +
      "</div>";
    $(".clearFilters").onclick = () => {
      query.value = "";
      $("#platform").value = "";
      setPlatform();
      query.focus();
    };
  }
  window.scrollTo(0, 0);
}
let scrollFrame = 0;
window.addEventListener(
  "scroll",
  () => {
    if (scrollFrame || currentView || query.value) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      if (currentView || query.value) return;
      const top = $("#tools").getBoundingClientRect().bottom + 60;
      const seen = $$(".collection")
        .filter((n) => n.getBoundingClientRect().top <= top)
        .at(-1);
      const current =
        window.scrollY + innerHeight >=
        document.documentElement.scrollHeight - 4
          ? 9
          : seen
            ? Number(seen.id.split("-")[1])
            : -1;
      if (current === selectedGroup) return;
      selectedGroup = current;
      $$("#families button").forEach((b) => {
        if (Number(b.dataset.group) === current)
          b.setAttribute("aria-current", "location");
        else b.removeAttribute("aria-current");
      });
    });
  },
  { passive: true },
);

function platformText(s) {
  return (
    s.note || humanPlatform(s.scope) + ". Android cues are illustrated only."
  );
}
function timing(s) {
  return [seconds(s), curves[s.curve].name, s.timing]
    .filter(Boolean)
    .join(" · ");
}
function jump(hash) {
  if (!hash) return;
  const row = records.find((r) => hash === "#interaction-" + r.id);
  const s = row?.spec || specs.get(hash.slice(8));
  if (!s || (!row && !hash.startsWith("#sample-"))) return;
  if (row?.platform || s.scope) {
    $("#platform").value = row?.platform || s.scope;
    setPlatform();
  }
  inspect(s, row);
}
window.addEventListener("hashchange", () => jump(location.hash));
function inspect(s, row) {
  inspectWidget?.destroy();
  const hash = row ? "#interaction-" + row.id : "#sample-" + s.id;
  if (location.hash !== hash) history.replaceState(null, "", hash);

  stopQueue();
  if (last) {
    last.stopLoop();
    last = null;
  }
  const contextual = row && ![row.web, row.android].includes("custom");
  $("#inspectorTitle").textContent = contextual
    ? "Related example · " + s.title
    : s.title;
  const uses = s.uses.filter((a) => byPlatform(a.platform));
  const controls =
    '<div class="inspectControls">' +
    btn(I("replay", 18) + "Replay", "ico replay") +
    uiBtn("reset", "reset", "Reset example") +
    uiBtn("pauseLocal", "pause", "Pause playback") +
    btn(speed + "×", "ico speedLocal", 'title="Change playback speed"') +
    uiBtn("loopLocal", "loop", "Loop preview") +
    "</div>";
  details.innerHTML =
    stageMarkup(s, 0) +
    controls +
    '<div class="facts"><div><h3>Motion reference</h3><p>' +
    (row ? row.response : s.proposal) +
    '</p><a class="reference" href="' +
    hash +
    '">' +
    (row?.id || s.id) +
    "</a></div><dl>" +
    [
      ["Design", row?.status || s.status],
      ["Trigger", row?.action || s.trigger],
      ...(row
        ? [
            ...(row.response.includes(row.outcome)
              ? []
              : [["Outcome", row.outcome]]),
            ["Owners", row.ownership],
            ["Evidence", row.progress],
            ["Access", row.access],
            ["Interruption", row.interrupt],
            ["Guide", '<a href="' + row.guide + '">' + row.guide + "</a>"],
          ]
        : []),
      [
        "States",
        phases
          .get(s.id)
          .replaceAll(",", " → ")
          .replace(/(\d)\.(\d)/g, "$1,$2"),
      ],
      [contextual ? "Sample timing" : "Timing", timing(s)],
      ["Platform", platformText(s)],
      [
        "Haptics",
        (row?.platform || s.platform) === "w" ||
        platform === "w" ||
        (row?.haptic || s.haptic) === "none"
          ? "None"
          : "Android · " +
            (row?.haptic || s.haptic).replaceAll("_", " ").toLowerCase(),
      ],
      ["Reduced", row?.reduced || s.reduced],
      [
        "Components",
        (row || s).components
          .map(
            (name) =>
              '<a href="' + components[name].guide + '">' + name + "</a>",
          )
          .join(", ") || row.screen,
      ],
      [
        "Catalogue",
        '<a href="06-motion-haptics.md#component-index">Chapter 06</a> · <a href="motion/coverage.md#sample-' +
          s.id +
          '">Coverage</a>',
      ],
    ]
      .map(([k, v]) => "<dt>" + k + "</dt><dd>" + v + "</dd>")
      .join("") +
    "</dl>" +
    (uses.length
      ? "<details><summary>Interactions · " +
        uses.length +
        " " +
        (uses.length === 1 ? "action" : "actions") +
        "</summary><ul>" +
        uses
          .map(
            (a) =>
              '<li><a href="#interaction-' +
              a.id +
              '">' +
              a.screen +
              " · " +
              a.action +
              "</a><br>" +
              a.progress +
              " · " +
              a.current +
              "</li>",
          )
          .join("") +
        "</ul></details>"
      : "") +
    "</div>";
  inspector.showModal();
  inspector.scrollTop = 0;
  inspectWidget = makeWidget(details, s);
  $(".pauseLocal").onclick = () => setPaused(!paused);
  $(".speedLocal").onclick = () =>
    setSpeed(speed === 1 ? 0.5 : speed === 0.5 ? 0.25 : 1);
  $(".loopLocal").onclick = toggleLoop;
  syncTools();
}
function changeView(i) {
  currentView = i;
  query.value = "";
  closeMenu();
  render();
}
function setPlatform() {
  platform = $("#platform").value;
  $("#platformText").textContent = platform
    ? humanPlatform(platform)
    : "All platforms";
  render();
}
function closeMenu() {
  const wasOpen = $("#rail").classList.contains("open");
  $("#rail").classList.remove("open");
  $(".veil").hidden = true;
  $("#openNav").setAttribute("aria-expanded", "false");
  $("#page").inert = false;
  if (wasOpen) $("#openNav").focus({ preventScroll: true });
}
$("#openNav").onclick = () => {
  $("#rail").classList.add("open");
  $(".veil").hidden = false;
  $("#page").inert = true;
  $("#openNav").setAttribute("aria-expanded", "true");
  $("#closeNav").focus();
};
$("#closeNav").onclick = $(".veil").onclick = closeMenu;
$("#dismiss").onclick = () => inspector.close();
inspector.onclose = () => {
  if (/^#(sample|interaction)-/.test(location.hash))
    history.replaceState(null, "", location.href.split("#")[0]);
  inspectWidget?.destroy();
  inspectWidget = null;
  details.innerHTML = "";
  setPaused(false);
};
inspector.onclick = (e) => {
  if (e.target === inspector) {
    const r = inspector.getBoundingClientRect();
    if (
      e.clientY < r.top ||
      e.clientY > r.bottom ||
      e.clientX < r.left ||
      e.clientX > r.right
    )
      inspector.close();
  }
};
$("#rail").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.view != null) changeView(+b.dataset.view);
  if (b.dataset.group != null) {
    const n = +b.dataset.group;
    if (currentView || query.value) changeView(0);
    closeMenu();
    selectedGroup = n;
    renderNav();
    const target = $("#collection-" + n);
    if (target) {
      target.scrollIntoView({ block: "start" });
      $(".playSet", target).focus({ preventScroll: true });
    }
  }
});
results.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.classList.contains("inspect")) {
    inspect(
      specs.get(b.dataset.preview || b.closest(".card").dataset.id),
      records.find((r) => r.id === b.dataset.row),
    );
    if (
      b.dataset.preview &&
      !reduced &&
      !["none", "native", "inherited"].includes(
        records.find((r) => r.id === b.dataset.row)?.[
          platform === "a" ? "android" : "web"
        ],
      )
    )
      inspectWidget.play();
  }
  if (b.classList.contains("playSet")) playBatch(b);
});
$$("[data-glyph]").forEach((b) => {
  b.innerHTML = I(b.dataset.glyph, b.dataset.glyph === "down" ? 15 : 20);
  if (b.ariaLabel) b.title = b.ariaLabel;
});
$("#pause").onclick = () => setPaused(!paused);
$("#loop").onclick = toggleLoop;
$("#reduce").onclick = () => setReduced(!reduced);
$("#theme").onclick = () => {
  root.classList.toggle("dark");
  syncTools();
};
$("#speed").onchange = (e) => setSpeed(Number(e.target.value));
$("#platform").onchange = setPlatform;
query.oninput = () => {
  cancelAnimationFrame(queryFrame);
  queryFrame = requestAnimationFrame(render);
};
document.addEventListener("keydown", (e) => {
  if (inspector.open) return;
  if (e.key === "Escape") {
    if ($("#rail").classList.contains("open")) closeMenu();
    else if (e.target === query) {
      query.value = "";
      render();
      query.blur();
    }
  }
  if (
    e.key === "/" &&
    !e.ctrlKey &&
    !e.metaKey &&
    !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
  ) {
    e.preventDefault();
    query.focus();
    query.select();
  }
});
matchMedia("(max-width:930px)").addEventListener("change", closeMenu);
matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", (e) =>
  setReduced(e.matches),
);
$("#illustration").onclick = () => {
  const coin = $(".coinArt"),
    pouch = $(".pouchArt");
  [coin, pouch].forEach((n) => n.getAnimations().forEach((a) => a.cancel()));
  if (reduced) {
    animate(coin, [{ opacity: 0.5 }, { opacity: 1 }], curves.exit.ms);
    return;
  }
  animate(
    coin,
    [
      { translate: "0 0" },
      { translate: "37px 38px", opacity: 1, offset: 0.34 },
      { translate: "41px 48px", opacity: 0, offset: 0.4 },
      { translate: "-155px 10px", opacity: 0, offset: 0.41 },
      { translate: "-102px 17px", opacity: 1, offset: 0.56 },
      { translate: "-72px 39px", offset: 0.72 },
      { translate: "0 0" },
    ],
    1230,
    "ease-in-out",
  );
  animate(
    pouch,
    [{ translate: "0 0" }, { translate: "0 6px" }, { translate: "0 0" }],
    340,
    curves.fast.ease,
    350,
  );
};
root.classList.toggle(
  "dark",
  matchMedia("(prefers-color-scheme: dark)").matches,
);
setReduced(reduced);
syncTools();
render();
jump(location.hash);
