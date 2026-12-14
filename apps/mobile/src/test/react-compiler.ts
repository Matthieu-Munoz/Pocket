// Test only: a module compiled with the React Compiler, as the app's build
// compiles it (app.json's `experiments.reactCompiler`, through
// babel-preset-expo), then run against stand-ins for its imports. Vitest
// doesn't run the compiler, so a hook whose memo is keyed wrongly passes
// its plain tests and still shows stale figures on the phone; this runs the
// compiled hook the way React would, render after render.
//
// `hookRenders` is the one component instance the hook lives in: React's
// memo cache (`c(n)` from react/compiler-runtime) kept across renders, and
// the hooks it calls answered at once (`useSyncExternalStore` reads the
// snapshot, `useMemo` runs its factory, effects don't run).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const local = createRequire(import.meta.url);
const fromExpo = createRequire(local.resolve("expo/package.json"));
const fromPreset = createRequire(
  fromExpo.resolve("babel-preset-expo/package.json"),
);

type Babel = {
  transformSync(
    code: string,
    options: Record<string, unknown>,
  ): { code?: string | null } | null;
};

/** The file's code as the React Compiler leaves it, in CommonJS. */
export function compiled(file: string): string {
  const babel = fromPreset("@babel/core") as Babel;
  const out = babel.transformSync(readFileSync(file, "utf8"), {
    filename: file,
    babelrc: false,
    configFile: false,
    presets: [fromPreset.resolve("@babel/preset-typescript")],
    plugins: [
      [fromPreset.resolve("babel-plugin-react-compiler"), { target: "19" }],
      fromPreset.resolve("@babel/plugin-transform-modules-commonjs"),
    ],
  });
  if (!out?.code) throw new Error(`react-compiler: nothing out of ${file}`);
  return out.code;
}

const SENTINEL = Symbol.for("react.memo_cache_sentinel");

/**
 * Loads `file` compiled, its imports answered from `modules` (React and the
 * compiler's runtime are given here). `render` calls one of its hooks as one
 * component instance would: each call a new render over the same memo cache.
 */
export function hookRenders<M>(
  file: string,
  modules: Record<string, unknown>,
): { module: M; render<T>(hook: () => T): T; code: string } {
  let cache: unknown[] | null = null;
  const react = {
    useEffect: () => {},
    useLayoutEffect: () => {},
    useMemo: <T>(factory: () => T) => factory(),
    useCallback: <T>(fn: T) => fn,
    useRef: <T>(current: T) => ({ current }),
    useSyncExternalStore: <T>(_subscribe: unknown, get: () => T) => get(),
  };
  const runtime = {
    c: (size: number) => {
      cache ??= Array.from({ length: size }, () => SENTINEL);
      return cache;
    },
  };
  const all: Record<string, unknown> = {
    react,
    "react/compiler-runtime": runtime,
    ...modules,
  };
  const code = compiled(file);
  const module = { exports: {} as Record<string, unknown> };
  const require = (id: string) => {
    if (id in all) return all[id];
    throw new Error(`react-compiler: no stand-in for ${id}`);
  };
  new Function("require", "module", "exports", code)(
    require,
    module,
    module.exports,
  );
  return {
    module: module.exports as M,
    render: (hook) => hook(),
    code,
  };
}
