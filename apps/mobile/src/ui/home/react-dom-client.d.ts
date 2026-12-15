// The react-dom client entry `live-render.ts` uses (test only); the app has
// no `@types/react-dom` (react-dom is only Expo's web dependency).
declare module "react-dom/client" {
  import type { ReactNode } from "react";
  export type Root = { render(element: ReactNode): void; unmount(): void };
  export function createRoot(container: Element): Root;
}
