// expo-router's navigation as the mode's flows use it (nav.ts holds the rules).
import { router } from "expo-router";
import type { ModeNav } from "./nav";

export const appNav: ModeNav = {
  canDismiss: () => router.canDismiss(),
  dismissAll: () => router.dismissAll(),
  dismissTo: (href) => router.dismissTo(href as never),
  replace: (href) => router.replace(href as never),
};
