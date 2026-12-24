// Real components in Chromium, for what a static render can't show: a
// <dialog>'s showModal and close events, a popover's toggle and focus, the
// app's own CSS at a viewport width. The harness module is rendered by React
// from a Vite dev server; `globals.css` goes through Tailwind for the classes
// the given sources use. The emoji picker's browser test is the first of
// these (ui/add/emoji-picker.test.tsx).
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type Browser, chromium, type Page } from "@playwright/test";
import { compile } from "tailwindcss";
import { createViteServer } from "vitest/node";

const web = fileURLToPath(new URL("../../../", import.meta.url));

/**
 * next/image, next/link and next/navigation, for a browser without Next: the
 * page's own address, and `window.routes`, where the router was sent.
 */
const stubs: Record<string, string> = {
  "next/image": `import { createElement } from "react";
    export default function Image({ src, alt, width, height, className }) {
      return createElement("img", { src: src.src || src, alt, width, height, className });
    }`,
  "next/navigation": `
    const router = Object.fromEntries(["push", "replace", "back", "forward", "refresh", "prefetch"]
      .map((how) => [how, (to) => (window.routes ??= []).push([how, to])]));
    const search = new URLSearchParams(location.search);
    const stop = (why) => () => { throw new Error(why); };
    export const useRouter = () => router;
    export const usePathname = () => location.pathname;
    export const useSearchParams = () => search;
    export const useParams = () => ({});
    export const useSelectedLayoutSegments = () => [];
    export const useSelectedLayoutSegment = () => null;
    export const notFound = stop("NEXT_NOT_FOUND");
    export const redirect = stop("NEXT_REDIRECT");`,
  "next/link": `import { createElement } from "react";
    export default function Link({ href, prefetch, ...rest }) {
      return createElement("a", { href: String(href), ...rest });
    }`,
};

export type BrowserHarness = {
  /**
   * A fresh page on the harness, `?query`, at `width` (height 800); `before`
   * it loads anything.
   */
  open: (
    query: string,
    width?: number,
    before?: (page: Page) => Promise<unknown>,
  ) => Promise<Page>;
  close: () => Promise<void>;
};

/**
 * Serves `entry` (a module that renders into `#root`, reading its mode from
 * `location.search`) with the app's CSS for `sources` (paths from apps/web).
 */
export async function browserHarness({
  name,
  entry,
  sources,
  replace = {},
}: {
  name: string;
  entry: string;
  sources: readonly string[];
  /** Modules of ours the test plays itself, by their `@/` name. */
  replace?: Readonly<Record<string, string>>;
}): Promise<BrowserHarness> {
  const modules: Record<string, string> = { ...stubs };
  for (const [id, code] of Object.entries(replace))
    modules[id.replace(/^@/, resolve(web, "src"))] = code;
  const require = createRequire(resolve(web, "package.json"));
  /** In the page before its first render, as the app's is. */
  let css = "";
  const server = await createViteServer({
    root: web,
    configFile: false,
    appType: "custom",
    logLevel: "silent",
    cacheDir: resolve(web, `node_modules/.cache/vite-${name}`),
    server: { host: "127.0.0.1", port: 0, hmr: false },
    resolve: {
      alias: [{ find: /^@\//, replacement: `${resolve(web, "src")}/` }],
    },
    define: { "process.env.NODE_ENV": JSON.stringify("development") },
    optimizeDeps: {
      noDiscovery: true,
      include: [
        "react",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "react-dom",
        "react-dom/client",
      ],
    },
    plugins: [
      {
        name: `${name}-harness`,
        enforce: "pre",
        resolveId: (id) =>
          id === "virtual:harness" || id in modules ? `\0${id}` : null,
        load: (id) =>
          id === "\0virtual:harness"
            ? entry
            : (modules[id.replace("\0", "")] ?? null),
        configureServer: (vite) => {
          vite.middlewares.use((req, res, next) => {
            if (!req.url?.startsWith("/harness")) return next();
            res.setHeader("Content-Type", "text/html");
            res.end(
              `<!doctype html><html lang="fr"><head><style>${css}</style></head>` +
                '<body><div id="root"></div>' +
                '<script type="module" src="/@id/__x00__virtual:harness"></script></body></html>',
            );
          });
        },
      },
    ],
  });
  await server.listen();
  const address = server.httpServer?.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const origin = `http://127.0.0.1:${port}`;

  const load = async (id: string, base: string) => {
    const path = id.startsWith(".")
      ? resolve(base, id)
      : require.resolve(id === "tailwindcss" ? "tailwindcss/index.css" : id);
    const content = await readFile(path, "utf8");
    return { path, base: dirname(path), content };
  };
  const globals = resolve(web, "src/app/globals.css");
  const compiler = await compile(await readFile(globals, "utf8"), {
    base: dirname(globals),
    loadStylesheet: load,
  });
  const texts = await Promise.all(
    sources.map((file) => readFile(resolve(web, file), "utf8")),
  );
  css = compiler.build(texts.join(" ").split(/[\s"'`{}]+/));

  const browser: Browser = await chromium.launch();
  return {
    async open(query, width = 375, before) {
      const page = await browser.newPage({
        viewport: { width, height: 800 },
        reducedMotion: "reduce",
      });
      await before?.(page);
      await page.goto(`${origin}/harness?${query}`);
      await page.locator("#root > *").first().waitFor({ state: "attached" });
      return page;
    },
    async close() {
      await browser?.close();
      await server?.close();
    },
  };
}
