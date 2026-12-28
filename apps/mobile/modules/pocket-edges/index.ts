// A view that keeps Android's back gesture off its own room (the local
// `PocketEdges` module, android/…/PocketEdgesModule.kt): the tour's lines
// start 16 dp from the screen's edge, and a finger drawing across one from
// its start went back instead. A plain view on the web and in unit tests.
import { requireNativeView, requireOptionalNativeModule } from "expo";
import type { ComponentType } from "react";
import { View, type ViewProps } from "react-native";

export const KeepsEdges: ComponentType<ViewProps> = requireOptionalNativeModule(
  "PocketEdges",
)
  ? requireNativeView<ViewProps>("PocketEdges")
  : View;
