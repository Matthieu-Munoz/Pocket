# Pocket motion

[Play offline](../motion-library.html) · [Chapter 06](../06-motion-haptics.md) · [Approved backlog and owners](coverage.md) · [Review a change](references/review.md) · [Adoption record](references/certification.md) · [Production batches](references/production-integration.md)

Every Pocket UI change on web and Android requires a motion decision, including new screens, static feedback, platform handoffs, changes to shared controls and visual reviews. Admin is outside this scope.

## Start here

1. Run `graphify query "the relevant screen and component"` before source exploration. Follow [the project rules](../../../CLAUDE.md).
2. Read [pocket-motion](../../../.agents/skills/pocket-motion/SKILL.md). Run `pnpm motion:find ResultStrip`, or search for a screen, action, owner path or ID. Inspect the interaction in the library at normal and reduced motion.
3. Preserve the active product and screen contract. Read [web](references/web.md), [Android](references/android.md), [accessibility](references/accessibility.md), [haptics](references/haptics.md) and [connected workflows](references/flows.md). Trace the actual shared primitive and its screen host.
4. Reuse an approved interaction, extend the catalogue first or explicitly record native, inherited or still feedback. An unknown design waits for approval. A similar preview does not grant it.
5. [Record the decision](references/review.md) in the same change. The gate checks file revisions independently of the current branch.

## Sources and precedence

Screen and product docs define workflows, final UI, money, focus, history, wording and outcomes. Motion may answer an existing action inside its existing bounds. [Tokens](../tokens.json) own values. [Principles](principles.md) supply global constraints and the chapter source. Its relative links are rendered from chapter 06. A specific interaction refines its sample. Superseded plans, previews and private design boards provide context only.

- `areas.json` maps the 18 areas to guides, hosts and starting tests. A route, overlay or screen can share an area. Check the [screen inventory](../screens/README.md) and the component guides when adding one.
- `specimens/*.json` hold the reusable samples and `flows.json` the four connected demonstrations. Each includes ID, scope (empty for shared, w or a), status, components, trigger, states, response, primary curve, specific reduced behavior and Android cue. The primary curve describes one phase. Follow chapter 06 for effects, exits and phase combinations.
- `interactions/<area>.json` uses [schema.json](schema.json). IDs survive renames and reordering. Scope is explicit per platform. Implementation is unverified until demonstrated. The status, components, reduced form and haptic inherit from the specimen unless overridden. The resolver combines those with the outcome, accessibility, interruption, ownership and tests. Inspect the resulting entry with `motion:find` and in coverage.
- `components.json` maps stable names to rules, source files and sections. `coverage/legacy.json` preserves the original inventory from `f92f4ed5`. `coverage/surfaces.json` records file review revisions. Baseline means prior code awaiting review. It grants no implementation verification.
- `preview/` contains the offline shell, original embedded fonts and notices, playback runtime and examples. The renderer reads shared timing values at build time. The apps must never import preview code or fixtures.

## Add or change behavior

Use [pocket-motion-authoring](../../../.agents/skills/pocket-motion-authoring/SKILL.md). Start from the screen's interaction table. Check input, hold, release, scroll takeover, cancellation, repeat, empty/loading/error, retry, undo, permission refusal, navigation back and remote changes where applicable. Keep distinct triggers separate when their outcomes differ.

For an existing primitive add an interaction with a stable `area.subject.action` ID. Set web and Android to `custom`, `inherited`, `native`, `none` or `n/a`. State the reason and resulting behavior in context. Set only applicable implementation keys. Add any component, guide, access, interruption or cue overrides. A still or inherited treatment may link a related example for context. Never animate it just to fill the index.

For a new design add a proposed sample in a collection, implement the corresponding offline example, add interaction records with matching status, register owners and tests, then review. Use `study` for exploration. Require a recorded design decision before promotion. On retirement retain the old ID and its link, mark it `retired` and give a reason in `gap` and any replacement ID in `replacement`. Never reuse IDs. Record principle changes in [the decisions log](../01-direction.md#design-decisions-log).

Run `pnpm motion:build`, `pnpm motion:check` and `pnpm motion:test`. Commit sources and the generated chapter, coverage report and HTML together. The build never approves a design, updates evidence or edits an app. Refresh Graphify after documentation changes per project rules.
