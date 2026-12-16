# Web implementation references

Use [generated curves](../../../../packages/tokens/css/tokens.css) and the existing [shared CSS](../../../../apps/web/src/app/globals.css). Movement opts in under `prefers-reduced-motion: no-preference`. Preserve opacity and color transitions in reduced mode. No blanket timing reset and no web haptics.

- [Press](../../../../apps/web/src/ui/system/press.ts), [key handling](../../../../apps/web/src/ui/system/press-key.ts) and [tests](../../../../apps/web/e2e/press.spec.ts) own release and cancellation. Move the face only. Preserve click targets, Enter, Space, blur and drag-off handling.
- [Arrival](../../../../apps/web/src/ui/system/screen-arrival-logic.ts) and [change tests](../../../../apps/web/e2e/changes.spec.ts) distinguish navigation from history traversal, sync and data replacement. Keep first-frame interaction, scroll restoration and existing routes. Wide selection changes fade the pane. Compact screens retain their existing page or modal.
- [Own changes](../../../../apps/web/src/ui/pocket/own-change.ts), [hero](../../../../apps/web/src/ui/home/hero-motion-logic.ts) and [pages](../../../../apps/web/src/ui/home/home-pages.tsx) separate local feedback from background changes. Hidden cards update silently. Keep the budget still during account paging.
- [Date](../../../../apps/web/src/ui/system/date-field.tsx), dialog, popover and native file selection retain native behavior. Preserve Escape, return focus and the browser Back stack. Respect compact, medium and expanded layouts.
- Keep the outgoing element inert and remove superseded effects. Capture the painted value before cancelling a Web Animation. Cancel on unmount and preference changes. Never introduce a second animation on a parent-owned property.

Use the existing dev-only `/kit` and targeted `pnpm --filter @pocket/web e2e press.spec.ts`, `changes.spec.ts`, `bars.spec.ts` and `home-pages.spec.ts` as applicable. Inspect the active installed Next guide per [web instructions](../../../../apps/web/AGENTS.md).
