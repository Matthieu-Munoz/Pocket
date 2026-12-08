# Pocket motion: design

Date: 8 December 2026. Status: approved 8 December 2026 and implemented. Historical: [06-motion-haptics.md](../../design/06-motion-haptics.md) and `tokens.json` are the current source of truth and differ from this note in places.

## Intent

The owner wants Pocket to feel alive: every touch, every state change and every move between screens gets a crafted response, drawn from Pocket's own design book (`docs/design/`, the _cahier_ direction) and from Google's Material 3 Expressive motion system. The design system ([artifact](https://claude.ai/artifact/XR18s1gsEdNVsJTwsG9UpY), source in `docs/design/`) must document all of it so the app can be built from it, and must let the owner _see_ and _feel_ the motion, not only read about it.

The owner chose **level 1, quiet**: richer reactions, still quiet until touched. Motion answers what the person did; nothing moves while they aren't acting.

## Goals

1. A complete motion catalogue: for every component and pattern in the design system, what moves, how (token), when, what it pairs with (haptic), and what it becomes under reduced motion. No component left without a motion line.
2. Adopt the Material 3 Expressive pieces that fit Pocket: spring tokens (already in), shape morphing on press and selection, the expanding navigation indicator, icon fill and morph changes, the morphing loading indicator, enter/exit for every container, list choreography, predictive back.
3. One shared **screen arrival** pattern: when a screen's content is new to the eye, it arrives with a short top-down stagger; bars and charts draw in.
4. Web motion that matches Android: spring curves as CSS `linear()` easing generated from the same spring tokens.
5. In the design system: shared motion CSS so every existing card reacts to hover, press and focus by itself, and a new **Motion** group of playable cards.

## Non-goals

- No celebrations, confetti, streaks or "earned moments" (that was level 2, declined).
- No idle or ambient motion: no breathing hero, no looping illustrations, no shimmer, no auto-playing charts on a timer.
- No app code. This changes `docs/design/`, the design-system artifact and its tooling only; building it in `apps/` is later work.
- No new component families (no FAB menu, no wavy progress, no floating toolbar: [system-components.md](../../design/components/system-components.md) already rules them out).

## Anti-goals (failure even if it works)

- Motion that slows the five-second expense entry, or makes input wait. Every animation is interruptible and retargets; a tap during a transition acts at once.
- Motion that misstates money: a number or bar that overshoots its true value. Numbers and bars keep the **standard** (no overshoot) scheme, with **one named exception** (owner's decision, 8 December 2026): the digit wheels of the hero roll (_the number settles_) and of digits typed on Add keep the expressive spring's small overshoot. A wheel may pass its digit by a fraction of a glyph for under 0.1 s; the value it lands on is exact. No other number and no bar overshoots.
- Motion that plays when the person did nothing. **Rule (owner's decision, 8 December 2026):** motion with movement (rolls, slides, staggers, growing bars, height changes) only answers what the person did in this session on this device. Changes they didn't cause (a sync, an edit from the other device, a bill logged automatically, a day rolling over) show as a **quiet cross-fade in place** (effects default): changed values, new rows and removed rows fade, the layout settles without moving, nothing rolls, nothing staggers. Arrival never replays for them.
- Alarm motion: no shake on error, no flashing, no red pulses ("Calm" pillar). Errors stay text, icon and the `REJECT` haptic.
- A design system that loops or autoplays: the cards play only when pressed, like the app.

## Constraints

- Direction ([01-direction.md](../../design/01-direction.md)): pillar **Calm**; principle 7 **Quiet until touched**. Principle 7's wording ("nothing moves by itself except the one signature moment and progress indicators") is updated to name screen arrival as a response to navigating, without changing its meaning.
- The signature moment (_the number settles_, [06-motion-haptics.md](../../design/06-motion-haptics.md)) stays the one multi-step choreography tied to a result. Arrival is a single shared pattern, not a per-screen show.
- Budgets: a reaction to a touch starts within one frame; arrival finishes within 400 ms; the signature within 700 ms, counted from the moment the Add screen has finished collapsing into the FAB (the collapse itself follows the container transform's spring, about 500 ms; the steps then play in order over an uncovered hero; my call); anything leaving takes 150 ms or less (exits are faster than entrances).
- Existing decisions stand: springs and their values; standard scheme for numbers and bars; no skeleton shimmer; no wavy indicators; one extended FAB that collapses on scroll; haptics only through the platform's semantic constants.
- Reduced motion (Android _Remove animations_, `prefers-reduced-motion`): every entry in the catalogue names its reduced form. Default: moves become 150 ms cross-fades, shape morphs on press stay without overshoot, arrival becomes a single 150 ms fade of the whole content.
- Design-system platform: tokens.json families are lists of plain CSS values (≤200 chars each, no `var()`), ≤12 extra families; each `preview.html` is one root element plus one `<script>`; previews load tokens.css and bundle.css; `api/`, `tokens.css` and `manifest.json` are generated by the page.
- Writing rules from the repo: French UI copy with Pocket's typography (U+00A0 before €, U+202F thousands, ’ apostrophe); money in integer cents in any example data; Biome-clean Markdown in `docs/`; commits only when asked, branch first.

## Approaches

1. **Motion spec and shared CSS, plus a Motion group** (chosen). Rewrite the motion spec as a full catalogue; add web spring curves and choreography tokens; put shared reactions in `bundle.css` so all 58 existing cards react to hover, press and focus without rewriting them; add about 8 playable Motion cards (each with _Rejouer_, none looping); give each component's README one Motion line that points to the catalogue. Trade-off: about 8 new cards and a larger shared stylesheet to maintain.
2. **Motion inside every component card.** Each of the 58 cards gets its own animated demo and motion section. Most complete per component, but it touches every card, makes them heavier and drifts easily. Rejected for churn and drift.
3. **Documentation only.** Spec text and tokens, no animation in the design system. Cheapest, but the owner can't judge the feel, which is the point. Rejected.

The owner picked approach 1 on 8 December 2026.

## The design

### 1. Tokens

Source of truth stays `docs/design/tokens.json` → `motion`; `build_tokens.py` writes the artifact's `tokens.json`.

- **Springs** (unchanged): expressive and standard, spatial and effects, fast / default / slow.
- **Web curves** (new values for the existing `easing-*` tokens): CSS `linear()` generated from each spring (mass 1, the token's damping and stiffness), sampled so the value fits 200 characters, with the matching `duration-*` set to the time the spring settles within 1 % of its travel (the curve ends exactly on 1, so the cut is invisible; my call, and it keeps arrival inside 400 ms). Add `easing-standard-spatial-*` for the no-overshoot set (numbers, bars). The old `cubic-bezier()` values move to the spec as the fallback for browsers without `linear()`.
- **Choreography tokens** (new families, names fixed here, values the builder's within the ranges):
  - `stagger-list` 20 ms (rows arriving), `stagger-digit` 30 ms (hero roll), `stagger-menu` 15 ms (menu items), `stagger-cap` 8 (items after the eighth arrive with the eighth).
  - `offset-shared-axis` 30 px, `offset-arrive` 8 px, `offset-snackbar` 16 px.
  - `scale-dialog-enter` 0.96, `scale-tooltip-enter` 0.8, `scale-predictive-back` 0.9, `scale-swipe-threshold` 1.2.

### 2. The catalogue (rewritten `06-motion-haptics.md`)

Organised by what causes the motion. Each entry: trigger, what moves, token, Android implementation note, web note, haptic, reduced form.

1. **Touch reactions** (every interactive component)
   - State layers (existing values) on hover, focus, press, drag; Android ripple from the touch point; web state layer, plus an M3 ripple from the pointer on buttons, chips, list rows and nav items.
   - **Press shape morph** (Expressive): buttons, icon buttons, FAB, keypad keys, segmented buttons and chips tighten their corners while pressed (full → `corner-medium` for round shapes; one step down the corner scale for others), spatial fast, back on release.
   - **Selection shape morph**: a selected toggle icon button would go from round to `corner-medium` (v1 has none, per system-components; documented for when one is added); the navigation bar/rail indicator pill grows from the centre to its full width (spatial fast) while the icon fills (`FILL` 0 → 1, effects default) and its weight rises 400 → 500; a selected segment's check enters by widening the segment (spatial fast).
   - **Focus ring** (web): grows outward from the element's edge to 2 px, then settles (spatial fast), as Material Web does. Inset rings grow inward.
   - Controls: switch thumb grows while pressed and slides with overshoot (spatial fast), its icon cross-fades; checkbox check path draws (effects default); radio dot scales from 0 (spatial fast); chip select fills (effects fast) and its leading icon cross-fades to `check`; text field label floats and shrinks (spatial default) while the active indicator thickens (effects fast); slider-like drags follow the finger 1:1 and only spring on release.
   - Icon changes: two-state icons cross-fade with a 90° rotation when the meaning flips (`add` ↔ `close`, `visibility` ↔ `visibility_off`); `expand_more` rotates 180°; filled ↔ outlined uses the variable `FILL` axis on web.
2. **Containers entering and leaving**: dialog (web: fade + scale from `scale-dialog-enter`, spatial default; Android native), bottom sheet (slides up following the finger, scrim fades, spatial slow), menu (expands from its anchor: vertical scale 0.8 → 1 + fade, items fade in with `stagger-menu`), plain and rich tooltip (fade + scale from `scale-tooltip-enter`), snackbar (rises `offset-snackbar` + fade; leaves by fading), Home banner (height opens and pushes content down, spatial default; closes by collapsing), search (Android: the `search` icon button expands into the search view by container transform; web: the always-visible field gains focus and its results panel opens below it, spatial default), FAB (collapses to 56 on scroll down and expands on scroll up, spatial default; the label fades before the width shrinks).
3. **Moving between screens**: the existing table (fade through for top-level destinations, container transform FAB → Add, shared axis X for months and Plan's segments, stack push into details) plus: predictive back in full (the screen scales to `scale-predictive-back`, its corners round to `corner-extra-large`, it follows the finger, the previous screen shows behind; commit or cancel springs); web uses the View Transitions API for list-detail and page changes, with the same patterns and a plain swap where unsupported; top app bar: medium flexible collapses with the scroll (scroll-linked, not timed) and its container colour changes when content scrolls under it (effects default).
4. **Screen arrival** (new, shared): plays on forward navigation, top-level tab change, first load after a skeleton, and app start. Never on back navigation, refresh, sync or any data update. Content rises `offset-arrive` and fades in, top to bottom, `stagger-list` apart, capped at `stagger-cap`, with the standard spatial default (no bounce on text). In the same pass: progress bars grow from zero to their value (standard), the Home hero's highlighter swipes in (the hero digits do not roll on arrival), report charts grow from the baseline, pot tiles fill. Content is interactive from the first frame. When month switching (shared axis X) applies, it replaces arrival.
5. **Data changing in place** (movement only for the person's own actions; everything else is the quiet cross-fade from the anti-goals): the signature (_the number settles_, after the person logs, edits, deletes or validates something; a sync that changes _Reste à dépenser_ cross-fades the hero instead of rolling it); other amounts cross-fade to the new value with a 4 px move in the direction of change (effects default + standard spatial fast); bars resize with the standard spring and overspend stripes slide in from the plan mark (existing); list insert (height opens then content fades in), delete (fade then height collapses; undo reverses), reorder (the lifted row rises to elevation 2, others move aside with spatial default; on web via FLIP), filter changes (rows leaving fade, remaining rows move to their new place, new rows arrive with `stagger-list`); group expand/collapse (existing); pencil → ink when a planned amount becomes real (existing); auto-logged highlight (existing: the row cross-fades in with its `highlight` background, which holds 2 s then fades; no movement); badges scale in from 0 when they appear (spatial fast) and cross-fade when the count changes; the sync status icon cross-fades between states and its in-progress icon turns slowly only while a sync runs.
6. **Loading**: unchanged thresholds; the `LoadingIndicator`'s seven-shape morph and rotation specified for web as SVG (and as CSS for the contained variant used in pull to refresh); skeleton → content cross-fades straight into the arrival pattern; the button progress arc for a pending save.
7. **Haptics**: the existing table, with each catalogue entry naming its pair; no new haptics on navigation, scrolling or arrival.
8. **Reduced motion**: one line per entry.

### 3. Shared motion CSS (`components/bundle.css`)

A motion layer every preview already loads:

- Press morphs, focus ring grow, state layer timings and the selected-indicator styles, keyed to the classes the cards already use (`.sl`, `.ring-inset`, button, chip, segment, nav item, keypad key classes), using the `duration-*` and `easing-*` tokens.
- Reusable enter/exit keyframes and classes for the Motion cards: `arrive` (with a `--i` index for the stagger), `dialog-in/out`, `sheet-in/out`, `menu-in` (with item stagger), `tooltip-in`, `snackbar-in/out`, `banner-open/close`, `collapse`, `bar-grow`, `highlight-swipe`, `digit-roll`, `fill-axis`.
- Reduced motion: the existing global rule (every transition forced to 1 ms with `!important`) is replaced: it would also kill the 150 ms reduced cross-fades. Moves, scales and staggers are switched off under `prefers-reduced-motion: reduce` and the specified reduced forms apply.
- Existing cards change only where a card's local CSS blocks the shared reaction (the same kind of fix as the SegmentedButtons focus-ring fix in the audit).

Selection and toggling (a switch that flips when clicked, a chip that selects) are demonstrated in the Motion cards, not wired into the 58 existing cards: those stay static state sheets. (Builder's call to revisit if a shared script proves trivial.)

### 4. Motion group (new cards, `group="Motion"`)

Each card: English labels like the other cards, French UI strings, a _Rejouer_ text button per demo (French, `primary`), a _Mouvement réduit_ switch that replays the demo in its reduced form, nothing playing until pressed, and a README in the same shape as the other components (Use it, Provide, Anatomy and tokens, States, Accessibility, Do / Don't, Spec link).

1. **MotionTokens**: each spring plotted (value over time) with a dot running the curve on _Rejouer_; expressive vs standard side by side; the web `linear()` and its duration.
2. **ScreenTransitions**: container transform FAB → Add and back, fade through between tabs, shared axis X between months, stack push, predictive back (scrubbable with a range input).
3. **ScreenArrival**: Home arriving (rows staggering, bars growing, highlighter swipe), skeleton → content, and the same screen on back navigation (no arrival) for contrast.
4. **ShapeMorph**: press morphs (button, icon button, FAB, keypad key, chip, segment), toggle icon button selection, navigation bar indicator and icon fill.
5. **ControlsMotion**: switch, checkbox, radio, chip select, text field focus and label, icon swaps.
6. **Containers**: dialog, bottom sheet, menu, tooltip, snackbar, Home banner, FAB collapse on scroll.
7. **ListMotion**: insert, delete with undo, reorder, group expand, filter.
8. **DataChange**: the number settles, an amount changing in a row, bar growth and overspend, pencil → ink, the auto-logged highlight, badge and sync icon.
9. **Loading**: the morphing loading indicator, the contained one, button progress, the skeleton rules.

### 5. Where the words go

- `docs/design/06-motion-haptics.md`: the catalogue (section 2), replacing the current file's structure while keeping its decisions.
- `docs/design/01-direction.md`: principle 7 reworded to include arrival; README design-book summary line updated.
- `docs/design/tokens.json`: section 1.
- `docs/design/components/*.md` and `screens/*.md`: the ~143 scattered motion mentions are reconciled with the catalogue: each component keeps a one-line **Motion** entry that links to its catalogue entry instead of restating values; contradictions are resolved in favour of the catalogue.
- Artifact: `tokens.json` (via `build_tokens.py`), `bundle.css`, the brand book's Motion section, one Motion line in each component README, the 9 new cards, the index's `lastChange`.

## Left to the builder

- Exact `linear()` sampling, settle thresholds and resulting durations.
- Keyframe details, card layouts and heights, demo content (from the example data in `screens/README.md`).
- The exact class hooks in `bundle.css`, and any minimal fixes in existing cards to let shared reactions through.
- How web predictive back is demonstrated (a range input is suggested).
- The ripple implementation on web (CSS with a pointer-position custom property set by the card's script is suggested).

## Verification

- Every card renders in light, dark, light-hc and dark-hc with no clipped content (`tools/render.py`, `tools/measure.py`), passes `tools/lint.py`, and its demos play on _Rejouer_ and in reduced form.
- Nothing in the artifact animates on load.
- `biome check docs` is clean; local CI (`pnpm verify`) passes before any merge.
- The catalogue has an entry for every component card in the artifact (checked by a script listing card names against catalogue entries).

## Calls made after the builder check

- The 700 ms signature budget starts once Add has collapsed into the FAB.
- Web durations use the 1 % settle point.
- Where `system-components.md` disagrees with this design on a value (menus, checkbox), the catalogue wins and the component spec is updated.
- The toggle icon button's selection morph is documented for later; v1 has no toggle icon button.
- Search follows the platforms' actual entry points (Android icon → search view; web field always visible).
- The global reduced-motion rule in `bundle.css` is replaced by scoped reduced forms.
