---

name: pocket-motion-authoring
description: Use when a Pocket UI interaction is missing or ambiguous, or when adding, modifying, reconciling, reviewing or retiring motion rules, preview specimens, coverage or implementation evidence.
---

# Maintain the Pocket catalogue

Run `graphify query "<affected area>"` first. Use `pocket-motion` alongside this skill for a UI change. Follow the [authoring guide](../../../docs/design/motion/README.md) and [schema](../../../docs/design/motion/schema.json).

1. Compare screen requirements, component, patterns, chapter 06, generated tokens and both implementations. Resolve ownership before adding a sample. Existing workflows and resting visuals are fixed. Preserve the difference between an illustrative preview and actual product state.
2. Search `pnpm motion:find <subject>`. Reuse an existing preview for a new application of the same behavior. Write a new interaction under `docs/design/motion/interactions/` with a stable ID. Register components, screen hosts, tests and a reason for inherited, native, still or inapplicable feedback. Keep previous IDs on rename or retirement.
3. Document cause, phases, result, interruption, reduced form, speech, focus and Android semantic event. For example, a computed amount uses the quiet fade in `controls.result.update`. A new user-visible outcome needs its own entry even when it shares that fade.
4. For a new design add a proposed specimen and offline renderer. Default its interactions to proposed until the design is approved. Record that decision. A static native handoff never needs a decorative replacement. Keep `visibility` a study without a production use.
5. Add a failing validation or browser test first. Edit canonical inputs. Run `pnpm motion:build`, `pnpm motion:check` and `pnpm motion:test`. Review generated links, the standalone file with network disabled and its normal and reduced playback. Commit generated outputs with their inputs. Never edit generated artifacts directly.
6. Record implementation evidence separately for each platform. Require test, visual and reduced evidence plus Android device evidence before `verified`. See [the review protocol](../../../docs/design/motion/references/review.md). A screenshot or preview replay alone is insufficient.
