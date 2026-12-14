// Tests only: a component that reads or writes the local store, rendered
// with `renderToStaticMarkup`, inside a store's provider. Effects don't run
// in a static render, so no store opens: the screen reads `opening` and its
// writes would be refused.
import type { Id } from "@pocket/shared";
import type { ReactNode } from "react";
import { LocalDataProvider } from "./local-data";

export function WithLocalStore({ children }: { children: ReactNode }) {
  return (
    <LocalDataProvider
      pocketId={"01939a00-0000-7000-8000-0000000000aa" as Id}
      deviceId={"01939a00-0000-7000-8000-0000000000bb" as Id}
      devKey={null}
      pinnedToday={null}
    >
      {children}
    </LocalDataProvider>
  );
}
