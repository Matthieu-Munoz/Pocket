// The motion probe's driver: one interaction at a time on a real page, the
// recorder (recorder.ts) running from just before the input to ~600 ms after.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { CDPSession, Locator, Page, TestInfo } from "@playwright/test";
import { test as base, expect } from "../fixtures";
import { installRecorder, type ProbeResult } from "./recorder";

export const SIZES = {
  "390": { width: 390, height: 844 },
  "1280": { width: 1280, height: 800 },
} as const;
export type Size = keyof typeof SIZES;
export type Motion = "normal" | "reduced";
export type Mode = { size: Size; motion: Motion };

export const MODES: Mode[] = [
  { size: "390", motion: "normal" },
  { size: "1280", motion: "normal" },
  { size: "390", motion: "reduced" },
  { size: "1280", motion: "reduced" },
];

export type Recorded = ProbeResult & {
  name: string;
  screen: string;
  mode: Mode;
  /** Back, refresh: an arrival here is a finding. */
  quiet?: boolean;
  /** The interaction couldn't be driven: why. */
  failed?: string;
  /** PROBE_CHECK: the page reads the same after it as before. */
  idle?: boolean;
};

// PROBE_ONLY="delete|previous month": the interactions recorded.
const ONLY = process.env.PROBE_ONLY?.toLowerCase().split("|");
const wanted = (screen: string, name: string) =>
  !ONLY ||
  ONLY.some((only) => `${screen} ${name}`.toLowerCase().includes(only));
// PROBE_RATE=0.25: the browser's animations at a quarter speed, to tell a
// late frame from a snap. (What the app times itself keeps its pace.)
const RATE = Number(process.env.PROBE_RATE) || 1;
const SHOTS = process.env.PROBE_SHOTS;
// PROBE_CHECK=1: whether each interaction reaches something, for the script
// itself: the report lists those that leave the page as it was.
const CHECK = Boolean(process.env.PROBE_CHECK);

type Options = {
  /** Where on the target, when something lies over its middle. */
  at?: { x: number; y: number };
  /** How long to record after the input, ms (600). */
  for?: number;
  quiet?: boolean;
};

export class Probe {
  private cdp: CDPSession | null = null;
  private parts = 0;
  constructor(
    readonly page: Page,
    readonly screen: string,
    readonly mode: Mode,
    readonly out: Recorded[] = [],
    /** This test's share of the screen's parts: every `of`th, from `nth`. */
    readonly share = { nth: 0, of: 1 },
  ) {}

  async setup() {
    await this.page.addInitScript(installRecorder);
    await this.page.setViewportSize(SIZES[this.mode.size]);
    await this.page.emulateMedia({
      reducedMotion: this.mode.motion === "reduced" ? "reduce" : null,
      colorScheme: "light",
    });
    this.page.setDefaultTimeout(5_000);
    this.page.setDefaultNavigationTimeout(30_000);
    this.cdp = await this.page.context().newCDPSession(this.page);
    if (RATE !== 1) {
      await this.cdp.send("Animation.enable");
      await this.cdp.send("Animation.setPlaybackRate", { playbackRate: RATE });
    }
  }

  get compact() {
    return this.mode.size === "390";
  }

  /** Opens a page and waits until its store has synced and nothing moves. */
  async open(url: string) {
    await this.page.goto(url);
    await this.settle(true);
  }

  async settle(loaded = false) {
    const { page } = this;
    if (loaded)
      await page
        .waitForFunction(
          () => {
            const el = document.querySelector("[data-local-store]");
            return (
              !el ||
              (el.getAttribute("data-local-store") !== "opening" &&
                el.getAttribute("data-local-sync") !== "syncing" &&
                !document.body.innerText.includes("Chargement…"))
            );
          },
          null,
          { timeout: 8_000 },
        )
        .catch(() => {});
    await page
      .evaluate(async () => {
        await document.fonts.ready;
        const frame = () => new Promise((r) => requestAnimationFrame(r));
        for (let quiet = 0, n = 0; quiet < 3 && n < 60; n++) {
          await frame();
          const running = document
            .getAnimations()
            .some(
              (a) =>
                a.effect?.getTiming().iterations !== Infinity &&
                a.playState === "running",
            );
          quiet = running ? 0 : quiet + 1;
        }
      })
      .catch(() => {});
  }

  /** Records `act`; what it does before its first input isn't counted. */
  async run(name: string, act: () => Promise<unknown>, options: Options = {}) {
    if (!wanted(this.screen, name)) {
      // Still played: the next interactions start from where it leaves.
      await act();
      await this.settle();
      return;
    }
    const { page } = this;
    const before = CHECK ? await this.reads() : null;
    const stopFilm = await this.film(name);
    await page.evaluate(() =>
      (window as unknown as { __probe: { start(): void } }).__probe.start(),
    );
    const base = {
      name,
      screen: this.screen,
      mode: this.mode,
      quiet: options.quiet,
    };
    try {
      await act();
      const wait = (options.for ?? 600) / RATE;
      await page.waitForFunction(
        (ms) =>
          (
            window as unknown as { __probe: { since(): number } }
          ).__probe.since() >= ms,
        wait,
        { timeout: wait + 12_000, polling: 50 },
      );
      const result = await page.evaluate(() =>
        (
          window as unknown as { __probe: { stop(): ProbeResult } }
        ).__probe.stop(),
      );
      this.out.push({ ...base, ...result });
    } catch (error) {
      this.miss(name, error);
      throw error;
    } finally {
      await stopFilm();
    }
    await this.settle();
    const last = this.out.at(-1);
    if (last && before !== null) {
      last.idle = before === (await this.reads());
      if (last.idle) this.keep(name, before);
    }
  }

  /** What the page says: its address, its tree, its fields. */
  private async reads(): Promise<string> {
    const tree = await this.page.locator("body").ariaSnapshot();
    return `${this.page.url()}\n${tree}`;
  }

  /** `act` when `target` is there; when it isn't, the report says so. */
  async when(name: string, target: Locator, act: () => Promise<unknown>) {
    if (await target.count()) await act();
    else this.miss(name, "not on screen: skipped");
  }

  /** The page's own frames as pictures, for the ones the report flags. */
  private async film(name: string): Promise<() => Promise<void>> {
    if (!SHOTS || !this.cdp) return async () => {};
    const { cdp } = this;
    const dir = path.join(
      SHOTS === "1" ? "node_modules/.cache/motion-probe/shots" : SHOTS,
      `${this.screen}-${name}-${this.mode.size}-${this.mode.motion}`.replace(
        /[^\p{L}\p{N}]+/gu,
        "-",
      ),
    );
    mkdirSync(dir, { recursive: true });
    const shots: { at: number; data: string }[] = [];
    const onFrame = (f: {
      data: string;
      sessionId: number;
      metadata: { timestamp?: number };
    }) => {
      shots.push({ at: (f.metadata.timestamp ?? 0) * 1000, data: f.data });
      cdp
        .send("Page.screencastFrameAck", { sessionId: f.sessionId })
        .catch(() => {});
    };
    cdp.on("Page.screencastFrame", onFrame);
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 70 });
    return async () => {
      await cdp.send("Page.stopScreencast").catch(() => {});
      cdp.off("Page.screencastFrame", onFrame);
      const t0 = shots[0]?.at ?? 0;
      shots.forEach((s, i) => {
        writeFileSync(
          path.join(
            dir,
            `${String(i).padStart(3, "0")}-${Math.round(s.at - t0)}ms.jpg`,
          ),
          Buffer.from(s.data, "base64"),
        );
      });
    };
  }

  /** A click with the pointer already resting on the target. */
  async tap(name: string, target: Locator, options: Options = {}) {
    const at = await this.aim(target, options.at);
    await this.run(
      name,
      async () => {
        await this.page.mouse.down();
        await this.page.mouse.up();
      },
      options,
    );
    return at;
  }

  /** A second click before the first one's motion ends. */
  async tapTwice(name: string, target: Locator, gap = 70) {
    await this.aim(target);
    await this.run(
      name,
      async () => {
        await this.page.mouse.down();
        await this.page.mouse.up();
        await this.page.waitForTimeout(gap / RATE);
        await this.page.mouse.down();
        await this.page.mouse.up();
      },
      { for: 800 },
    );
  }

  /** A finger held `ms` on it, then lifted. */
  async hold(name: string, target: Locator, ms = 700) {
    await this.page.mouse.move(0, 0);
    await this.page.waitForTimeout(400);
    await this.settle();
    const box = await target.boundingBox();
    if (!box || !this.cdp) throw new Error("nothing to hold");
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const { cdp } = this;
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    try {
      await this.run(
        name,
        async () => {
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [at],
          });
          await this.page.waitForTimeout(ms);
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchEnd",
            touchPoints: [],
          });
        },
        { for: ms + 600 },
      );
    } finally {
      await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    }
  }

  /** The mouse comes over it from the page's corner, and stays. */
  async hover(name: string, target: Locator, options: Options = {}) {
    await this.page.mouse.move(0, 0);
    await this.page.waitForTimeout(400);
    await this.settle();
    const box = await target.boundingBox();
    if (!box) throw new Error("nothing to hover");
    await this.run(
      name,
      async () => {
        await this.page.evaluate(() =>
          (
            window as unknown as { __probe: { onMove(): void } }
          ).__probe.onMove(),
        );
        await this.page.mouse.move(
          box.x + box.width / 2,
          box.y + box.height / 2,
        );
      },
      { for: 900, ...options },
    );
  }

  async key(name: string, key: string, options: Options = {}) {
    await this.run(name, () => this.page.keyboard.press(key), options);
  }

  async type(name: string, target: Locator, text: string) {
    await target.focus();
    await this.settle();
    await this.run(name, () => this.page.keyboard.type(text));
  }

  async back(name: string) {
    await this.run(name, () => this.page.evaluate(() => history.back()), {
      quiet: true,
      for: 700,
    });
  }

  /** A document load, from its first styled frame. */
  async load(name: string, url: string, options: Options = {}) {
    const { page } = this;
    if (!wanted(this.screen, name)) {
      await this.open(url);
      return;
    }
    await page.evaluate(() => sessionStorage.setItem("__probe-load", "1"));
    try {
      await page.goto(url, { waitUntil: "commit" });
      await page.waitForFunction(
        () =>
          (
            window as unknown as { __probe?: { since(): number } }
          ).__probe?.since() !== 0,
        null,
        { polling: 50 },
      );
      await page.waitForTimeout(options.for ?? 1800);
      const result = await page.evaluate(() =>
        (
          window as unknown as { __probe: { stop(): ProbeResult } }
        ).__probe.stop(),
      );
      this.out.push({
        name,
        screen: this.screen,
        mode: this.mode,
        quiet: options.quiet,
        ...result,
      });
    } catch (error) {
      this.miss(name, error);
    }
    await page.evaluate(() => sessionStorage.removeItem("__probe-load"));
    await this.settle(true);
  }

  private async aim(target: Locator, position?: { x: number; y: number }) {
    let el = target.filter({ visible: true }).first();
    // A radio or a checkbox only a screen reader sees: its label is pressed.
    if (
      await el.evaluate(
        (e) =>
          e instanceof HTMLInputElement &&
          e.offsetWidth <= 1 &&
          e.closest("label") !== null,
      )
    )
      el = el.locator("xpath=ancestor::label[1]");
    await el.scrollIntoViewIfNeeded();
    await el.hover({ position });
    await this.page.waitForTimeout(120);
    await this.settle();
    return el;
  }

  miss(name: string, error: unknown) {
    this.out.push({
      name,
      screen: this.screen,
      mode: this.mode,
      failed: String(error).split("\n").slice(0, 3).join(" ").slice(0, 300),
      frames: 0,
      longest: 0,
      events: [],
      animations: [],
      glides: [],
      scrolls: [],
      url: "",
    });
  }

  /**
   * A chain of interactions that stands on its own: when one step can't be
   * driven, the rest of the chain is skipped and said so, not the screen's.
   */
  async part(name: string, url: string | null, steps: () => Promise<void>) {
    if (this.parts++ % this.share.of !== this.share.nth) return;
    try {
      if (url) await this.open(url);
      await steps();
    } catch (error) {
      const last = this.out.at(-1);
      if (!last?.failed) this.miss(`${name} (driving)`, error);
      this.keep(name, `${error}\n\n${await this.reads().catch(() => "")}`);
    }
  }

  /** What was on screen instead: PROBE_MISSES=1. */
  private keep(name: string, text: string) {
    if (!process.env.PROBE_MISSES) return;
    const dir = "node_modules/.cache/motion-probe/misses";
    mkdirSync(dir, { recursive: true });
    const file = `${this.screen}-${name}-${this.mode.size}-${this.mode.motion}`;
    writeFileSync(
      path.join(dir, `${file.replace(/[^\p{L}\p{N}]+/gu, "-")}.txt`),
      text,
    );
  }

  async save(info: TestInfo) {
    await info.attach("probe", {
      body: JSON.stringify(this.out),
      contentType: "application/json",
    });
  }
}

/**
 * One test per mode: `screen · size · motion`; a long screen in `shares`
 * tests that run side by side: `screen 2/4 · size · motion`.
 */
export function screen(
  name: string,
  play: (probe: Probe, page: Page) => Promise<void>,
  shares = 1,
) {
  for (const mode of MODES)
    for (let nth = 0; nth < shares; nth++) {
      const share = shares > 1 ? ` ${nth + 1}/${shares}` : "";
      base(
        `${name}${share} · ${mode.size} · ${mode.motion}`,
        async ({ page }, info) => {
          const probe = new Probe(page, name.replace(/ @\w+/g, ""), mode, [], {
            nth,
            of: shares,
          });
          await probe.setup();
          try {
            await play(probe, page);
          } finally {
            await probe.save(info);
          }
        },
      );
    }
}

export { base as test, expect };
