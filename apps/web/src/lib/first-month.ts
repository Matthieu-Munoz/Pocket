// The last step's data and its figure (`beginPreview`, `beginResult`; owner
// round 4, E2). `@pocket/shared`'s commands barrel doesn't list their file
// yet, so they come from it by path: this module is the only one to change
// once `packages/shared/src/commands/index.ts` exports "./first-month".
export {
  type BeginStep,
  beginPreview,
  beginResult,
} from "../../../../packages/shared/src/commands/first-month";
