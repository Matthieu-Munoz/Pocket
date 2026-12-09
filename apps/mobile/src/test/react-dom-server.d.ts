// The one react-dom entry the component tests use (`native-host.tsx`); the
// app has no `@types/react-dom` (react-dom is only Expo's web dependency).
declare module "react-dom/server" {
  import type { ReactNode } from "react";
  export function renderToStaticMarkup(element: ReactNode): string;
}
