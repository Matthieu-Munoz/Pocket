// Activité and Ajouter themselves in a browser, over the example world
// (screens-world.testing.ts) and the browser's own history: for what happens
// between two screens, which no part on its own shows. Next is stood in for
// by its navigation hooks only: Add's slot over the page it was opened from.
import { readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  type Browser,
  type BrowserType,
  chromium,
  type Page,
  webkit,
} from "@playwright/test";
import { compile } from "tailwindcss";
import { createViteServer } from "vitest/node";

const web = fileURLToPath(new URL("../../../", import.meta.url));
const WORLD = "/src/ui/activity/screens-world.testing.ts";

const stubs: Record<string, string> = {
  "next/image": `import { createElement } from "react";
    export default function Image({ src, alt, width, height, className }) {
      return createElement("img", { src: src.src || src, alt, width, height, className });
    }`,
  "next/navigation": `import { useSyncExternalStore } from "react";
    const subs = new Set();
    const tell = () => subs.forEach((f) => f());
    addEventListener("popstate", tell);
    for (const how of ["pushState", "replaceState"]) {
      const set = history[how].bind(history);
      history[how] = (...to) => { set(...to); tell(); };
    }
    const sub = (f) => { subs.add(f); return () => subs.delete(f); };
    const router = {
      back: () => history.back(), forward: () => history.forward(),
      push: (to) => history.pushState(null, "", to),
      replace: (to) => history.replaceState(null, "", to),
      prefetch() {}, refresh() {},
    };
    export const useRouter = () => router;
    export const usePathname = () => useSyncExternalStore(sub, () => location.pathname);
    export const useSearchParams = () => new URLSearchParams(useSyncExternalStore(sub, () => location.search));
    export const useSelectedLayoutSegments = () => [];
    export const useSelectedLayoutSegment = () => null;
    export const redirect = () => {};
    export const notFound = () => {};`,
  "next/link": `import { createElement } from "react";
    import { useRouter } from "next/navigation";
    export const useLinkStatus = () => ({ pending: false });
    export default function Link({ href, prefetch, replace, scroll, ...rest }) {
      const router = useRouter();
      return createElement("a", { href: String(href), ...rest, onClick: (e) => {
        rest.onClick?.(e);
        if (e.defaultPrevented) return;
        e.preventDefault();
        router[replace ? "replace" : "push"](String(href));
      } });
    }`,
};

const ENTRY = `
  import { createElement as h, useRef } from "react";
  import { createRoot } from "react-dom/client";
  import { usePathname, useSearchParams } from "next/navigation";
  import { addBundle } from "@pocket/shared";
  import { ActivityScreen } from "@/app/(app)/activity/activity-screen";
  import { useBundle, today } from "@/local/react";
  import { activityOnStore } from "@/ui/activity/activity-local";
  import { parseActivityQuery } from "@/ui/activity/query";
  import { addDataFrom } from "@/ui/add/add-local";
  import { AddScreen } from "@/ui/add/add-screen";
  import { LeaveGuardProvider } from "@/ui/pocket/leave-guard";
  import { SnackbarProvider } from "@/ui/system/snackbar";

  function Activity() {
    // Under Add, the page keeps the URL it had.
    const path = usePathname();
    const search = useSearchParams().toString();
    const kept = useRef(search);
    if (path === "/activity") kept.current = search;
    const params = {};
    new URLSearchParams(kept.current).forEach((v, k) => { (params[k] ??= []).push(v); });
    const query = parseActivityQuery(params);
    const data = useBundle((s) => activityOnStore(s, query, today), [kept.current]);
    return h(ActivityScreen, { query, data });
  }
  function Add() {
    const data = useBundle((s) => addDataFrom(addBundle(s, { today })), []);
    return h(AddScreen, { data, params: {}, container: "dialog" });
  }
  function App() {
    const path = usePathname();
    return h("main", null,
      path === "/plan" ? h("h1", null, "Plan") : h(Activity),
      path === "/add" ? h(Add) : null);
  }
  createRoot(document.getElementById("root")).render(
    h(SnackbarProvider, null, h(LeaveGuardProvider, null, h(App))));
`;

export type Screens = {
  open: (
    path: string,
    options?: { width?: number; reduced?: boolean },
  ) => Promise<Page>;
  close: () => Promise<void>;
};

const engines: Record<string, BrowserType> = { chromium, webkit };

export async function screens(
  name: string,
  engine: "chromium" | "webkit" = "chromium",
): Promise<Screens> {
  const require = createRequire(resolve(web, "package.json"));
  const server = await createViteServer({
    root: web,
    configFile: false,
    appType: "custom",
    logLevel: "silent",
    cacheDir: resolve(web, `node_modules/.cache/vite-${name}-${engine}`),
    server: { host: "127.0.0.1", port: 0, hmr: false },
    resolve: {
      alias: [
        {
          find: /^@\/(?!local\/react$)/,
          replacement: `${resolve(web, "src")}/`,
        },
      ],
    },
    define: {
      "process.env.NODE_ENV": JSON.stringify("development"),
      "process.env": "{}",
    },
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
        name: "screens",
        enforce: "pre",
        resolveId: (id, from) =>
          id === "@/local/react" ||
          (id === "./react" && from?.includes("/src/local/"))
            ? resolve(web, `.${WORLD}`)
            : id === "virtual:screens" || id in stubs
              ? `\0${id}`
              : null,
        load: (id) =>
          id === "\0virtual:screens"
            ? ENTRY
            : (stubs[id.replace("\0", "")] ?? null),
        configureServer: (vite) => {
          vite.middlewares.use((req, res, next) => {
            if (!/^\/(add|activity|plan)\b/.test(req.url ?? "")) return next();
            res.setHeader("Content-Type", "text/html");
            res.end(
              '<!doctype html><html lang="fr"><body><div id="root"></div>' +
                '<script type="module" src="/@id/__x00__virtual:screens"></script></body></html>',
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
    return { path, base: dirname(path), content: await readFile(path, "utf8") };
  };
  const globals = resolve(web, "src/app/globals.css");
  const compiler = await compile(await readFile(globals, "utf8"), {
    base: dirname(globals),
    loadStylesheet: load,
  });
  const folders = [
    ...["activity", "add", "emoji", "home", "objects", "pocket", "system"].map(
      (f) => `src/ui/${f}`,
    ),
    "src/app/(app)/activity",
  ];
  const texts = await Promise.all(
    folders.map(async (folder) => {
      const files = await readdir(resolve(web, folder)).catch(() => []);
      return Promise.all(
        files
          .filter((f) => /\.tsx?$/.test(f) && !/\.test/.test(f))
          .map((f) => readFile(resolve(web, folder, f), "utf8")),
      );
    }),
  );
  const css = compiler.build(
    texts
      .flat()
      .join(" ")
      .split(/[\s"'`{}]+/),
  );

  const browser: Browser = await (engines[engine] ?? chromium).launch();
  return {
    async open(path, { width = 1280, reduced = false } = {}) {
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        reducedMotion: reduced ? "reduce" : "no-preference",
      });
      await page.goto(origin + path);
      await page.addStyleTag({ content: css });
      await page.locator("main > *").first().waitFor({ state: "attached" });
      await page.waitForTimeout(400);
      return page;
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}
