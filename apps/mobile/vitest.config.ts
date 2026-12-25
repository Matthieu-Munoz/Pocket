import { defineConfig } from "vitest/config";

// Unit tests for the app's pure modules (theme map, fonts, the data store and
// queue) and the local config plugins, and component tests (`*.test.tsx`)
// that render with React Native's host components replaced by recorders
// (`src/test/native-host.tsx`). Node environment: no renderer, no native
// modules; tests mock the Expo modules they touch.
const src = decodeURIComponent(new URL("./src/", import.meta.url).pathname);
const web = decodeURIComponent(new URL("../web/", import.meta.url).pathname);

export default defineConfig({
  plugins: [
    {
      // `@/` is this app's, or the web app's in its own files: the server's
      // routes run here too (`src/test/server.ts`), where `connection()`,
      // outside a Next request, resolves at once.
      name: "app-paths",
      enforce: "pre",
      resolveId(id, importer) {
        const own = !importer?.startsWith(web);
        if (id.startsWith("@/"))
          return this.resolve(
            `${own ? src : `${web}src/`}${id.slice(2)}`,
            importer,
          );
        if (id === "server-only") return "\0server-only";
        return !own && id === "next/server" ? "\0next-server" : null;
      },
      load: (id) =>
        id === "\0server-only"
          ? "export {};"
          : id === "\0next-server"
            ? "export const connection = async () => {};"
            : null,
    },
  ],
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    setupFiles: ["src/test/setup.ts"],
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "plugins/**/*.test.ts"],
    // As the web and db: the bench and exhaustive tests take seconds, and
    // more while other lanes' checks share the machine.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
