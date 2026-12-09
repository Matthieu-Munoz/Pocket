# Pocket rebrand: design

Date: 8 December 2026. Status: draft for the owner's approval.

## Intent

Phase 1 shipped the first screens (Plan, login, setup, the `/kit` gallery). Looking at them, the owner finds that Pocket has no personality:

- the logo and the two brand colors (_Encre_ `#3A47E7`, _Surligneur_ `#FFE255`) barely appear;
- every component looks poor and sad;
- forms and inputs look dated and very disappointing.

The owner wants a major rebrand: a design system with real character, carried through the design docs, the tokens, the spec, the "Pocket" design-system artifact, and the components and screens of both apps.

The cause is in the system itself, not in the build. [01-direction.md](../../design/01-direction.md) rations color on purpose: _Encre_ only on tappable things, _Surligneur_ only on "the one thing", near-achromatic neutrals (D5), the wordmark never in color. It also puts personality outside components: "Native first" (principle 6) makes every system component a stock Material 3 component with Pocket's colors, so the text field is M3's filled field (grey well, underline, square top corners). "Pages, not cards", "quiet until touched" and "no illustrations" flatten things further. The build followed the book faithfully. The book has to change.

## The direction (chosen)

**A · Cahier à fond, with B's tactility.** The _cahier_ idea stays: planned in pencil, real in ink, actions in blue ink, the one thing that matters marked with a yellow highlighter. What changes is that the idea is now drawn boldly, not only implied. The brand colors and the pocket shape show up everywhere they mean something, and the things you press have a physical press-down feel.

Reference mockup ([2026-12-08-rebrand-mockup.html](2026-12-08-rebrand-mockup.html), column A; the hero swipe in it is superseded by [The hero](#the-hero)): a page tinted with _Encre_; a pocket-shaped _Encre_ card holding _Reste à dépenser_ in white with a yellow swipe; white rounded fields with the label above and a thick blue focus border plus halo; a pill _Enregistrer_ button. To this, B adds a solid "base" under the primary buttons and keypad keys, which they press down into.

### Personality

The four words stay (**calm, exact, warm, light**) and a fifth is added: **bold**. Calm still rules out alarms, red for money, nagging, confetti and streaks. Bold means the brand is visible on every screen: blue surfaces, yellow marks, pocket shapes, big numbers, buttons that feel like objects.

### Principles, rewritten

| #   | Old                                                                 | New                                                                                                                                                                                                                                                                                                                |
| --- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Pages, not cards                                                    | **Pages with objects.** The page is still the base (no dashboard grid of identical cards), but things that hold money (the hero, pots) are drawn as objects: _Encre_ or white, pocket-shaped or large-cornered.                                                                                                    |
| 2   | One number first                                                    | Unchanged.                                                                                                                                                                                                                                                                                                         |
| 3   | Planned is pencil, real is ink                                      | Unchanged. This is the one rule the rebrand must not weaken.                                                                                                                                                                                                                                                       |
| 4   | Color means something: blue acts, yellow points, groups, no judging | **Color is the brand, and still means something.** _Encre_ is Pocket's color: it fills brand surfaces and every action. _Surligneur_ marks attention and _now_. Groups identify. Still nothing judges: no red or green for money.                                                                                  |
| 5   | Overspending is information, not an alarm                           | Unchanged.                                                                                                                                                                                                                                                                                                         |
| 6   | Native first: Material 3 components, themed                         | **Pocket's own controls, native infrastructure.** Everything you type into or press (fields, buttons, chips, selection controls, keypad) is Pocket's own component on both platforms. Containers and system UI (dialogs, sheets, menus, date pickers, snackbars, app bars, navigation) stay native and are themed. |
| 7   | Quiet until touched                                                 | **Quiet until touched, then physical.** Nothing moves by itself (the motion rules of 8 December 2026 stand). When you press something, it presses down.                                                                                                                                                            |
| 8   | French, properly                                                    | Unchanged.                                                                                                                                                                                                                                                                                                         |

## Goals

1. **Color.** The page is tinted with _Encre_ rather than grey. _Encre_ is used as a brand surface. _Surligneur_ is used generously for attention and "now". Group colors are fuller. Dark mode is a deep blue-tinted ink, not grey-black.
2. **The pocket shape** becomes the signature form.
3. **Forms rebuilt**: label above, rounded white field, visible border, a strong focus state, large amounts. They should be the best-looking part of the app, not the worst.
4. **Tactility**: primary buttons, the Add button and keypad keys sit on a solid base and press down into it.
5. **One system on both platforms**: the same controls look and behave the same on Android and web, built as Pocket components on both.
6. **Everything documented**: the design docs, `tokens.json`, the generated `@pocket/tokens`, the design-system artifact and the `/kit` gallery all show the new system. Phase 2's UI lanes build on it.

## Non-goals

- **No logo redesign.** The pocket mark, the highlighter bar and the wordmark's drawing stay. They get used more, and in color.
- **No new typeface.** Google Sans Flex stays the only family.
- **No change to what Pocket does.** No feature, flow, navigation structure, information architecture or copy changes. [09-content.md](../../design/09-content.md) is untouched, apart from any string a new component strictly needs.
- **No mascot, illustrations or photos.** Empty states get a pocket-shape composition (see below), not drawings.
- **No in-app theme switch**, and dynamic color (Material You) stays off.

## Anti-goals (failure even if it works)

- **Blue everywhere means blue is no longer a cue.** If people can't tell a brand surface from a button, the rebrand failed. Buttons are always pills (or the pocket FAB) with an ink base. Brand surfaces are large, never pill-shaped, never have a base, and at most one appears per screen.
- **Pencil and ink become hard to tell apart.** On every new surface (tinted page, _Encre_ card, white field, dark ink), planned amounts must still read as pencil (slanted, lighter) and real amounts as ink (upright, full strength).
- **A trend look.** Thick black outlines everywhere, hard shadows on cards, rotated stickers: that is B in full, and it was declined. The hard edge lives only under things you press.
- **Slower entry.** The press-down must never delay input. A tap acts on release, as [10-accessibility.md](../../design/10-accessibility.md) requires (cancel by sliding off), and never waits for the animation to finish.
- **Contrast regressions.** Every text and control pair still meets [10-accessibility.md](../../design/10-accessibility.md), in light, dark and both high-contrast schemes, enforced by a contrast test the rebrand adds (see Accessibility).
- **The two apps drift.** A control that looks one way on Android and another on web is a defect.

## Approaches considered

### Visual direction (owner's choice)

| Direction                      | What it is                                                                                                                           | Trade-off                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| **A · Cahier à fond** (chosen) | The existing notebook concept drawn boldly: tinted page, _Encre_ surfaces, pocket shapes, highlighter used generously, modern fields | Lots of character while staying calm for daily use; continues the spec and copy as they are   |
| B · Poche pop                  | Thick ink outlines, hard offset shadows, yellow blocks, chunky pressable buttons                                                     | The most personality and fun, but the loudest; tiring several times a day; a trend that dates |
| C · Encre de nuit              | Deep navy base, yellow numbers, pill fields, premium fintech feel                                                                    | Polished, but closest to banking apps; loses the light page; dark becomes the default         |

The owner chose **A with B's tactility**: the press-down base on things you press, nothing else from B.

### Controls on Android (call made in brainstorming)

| Option                                                                  | Trade-off                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Keep Expo UI (Jetpack Compose) controls and restyle them                | Native behavior for free, but Expo UI's Compose controls expose colors and a few shapes, not anatomy: no label above the field, no custom border and halo, no press-down base. The forms would stay the M3 forms the owner rejected.                    |
| **Pocket's own React Native controls; native containers stay** (chosen) | The fields and buttons can look exactly as designed and match the web. Costs: we own focus, IME, autofill, accessibility and press handling ourselves. Dialogs, sheets, menus, date pickers, snackbars, app bars and navigation stay native and themed. |
| Everything custom (including dialogs, sheets, navigation)               | Full control, but a large rebuild of things the owner didn't complain about, and it loses predictive back and native system behavior.                                                                                                                   |

## The system

Values given here are targets. Exact hex values come from regenerating the palettes ([02-color.md § Regenerating](../../design/02-color.md#regenerating)) and must pass the contrast tests. The builder may adjust tones to pass, but not change the intent.

### Color

**Palettes**

| Palette               | Change                                                                                                                                                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Encre (primary)       | Unchanged: hue 282, chroma 74, key `#3A47E7`.                                                                                                                                                                              |
| Graphite (secondary)  | Unchanged (pencil).                                                                                                                                                                                                        |
| Surligneur (tertiary) | Unchanged: key `#FFE255`.                                                                                                                                                                                                  |
| Papier (neutral)      | **Moves to Encre's hue (282) with a visible tint**, chroma about 6 to 8 (was 220 / 2.5). Light page target close to `#F4F3FF` (the mockup used `#F2F1FF`); dark page a deep ink navy close to `#0F1130`. Replaces D5.      |
| Papier variante       | Same hue move, chroma about 10 to 12, so outlines and pencil text read as blue-grey ink, not grey.                                                                                                                         |
| Groseille (error)     | Unchanged; still only for form and system errors.                                                                                                                                                                          |
| Group colors          | Same ten names and hues. Each gets a stronger **fill** tone for large areas (pot tiles, avatars, chart series), alongside the existing soft container tone. Light and dark values regenerated against the tinted neutrals. |

**New Pocket tokens** (names indicative; the builder names them in the `pocket.*` layer and maps them to roles where possible):

| Token                                 | Light                                                   | Dark                                                                  | Used for                                                                             |
| ------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `pocket.brand` / `pocket.onBrand`     | `#3A47E7` / white                                       | an _Encre_ tone that holds white text at ≥ 4.5:1 (around T30) / white | Brand surfaces (below)                                                               |
| `pocket.brandPencil`                  | white at reduced strength                               | same                                                                  | Secondary text and pencil amounts on a brand surface; must stay ≥ 4.5:1              |
| `pocket.field` / `pocket.fieldBorder` | white / `outline`                                       | `surfaceContainer` / `outline`                                        | Field fill and resting border (border ≥ 3:1 against both fill and page: WCAG 1.4.11) |
| `pocket.focusHalo`                    | `primaryContainer`                                      | `primaryContainer`                                                    | The soft ring outside a focused field's border                                       |
| `pocket.pressBase`                    | _Encre_ T20 under primary; `outline` under neutral keys | matching dark tones                                                   | The solid base under pressable objects                                               |

The old `pocket.object` token (D13) is replaced by `pocket.field` for fields and by the brand or white object surface for pots.

**Brand surfaces (_Encre_ filled areas).** At most **one per screen**, never pill-shaped, never with a press base:

- the Home hero card (pocket-shaped, see Shape);
- the login screen's top half (wordmark and pocket mark on _Encre_; retired with login on 8 December 2026);
- the splash screen background (replaces the page color).

The web sidebar is **not** a brand surface: it would sit on every page, next to the Home hero card and above the _Encre_ Add button. Its header shows the wordmark in _Encre_ with the pocket mark, on the sidebar's tinted surface. (Call made after review.)

Selected chips and segments use `primaryContainer`, which is lighter: a selection, not a brand surface.

**Surligneur, generous but meaningful.** The highlighter marks **attention** or **now**, never status, never a button:

- the full swipe behind the hero number ([The hero](#the-hero));
- the active navigation item: a yellow pill indicator in place of `secondaryContainer`, on the bar, rail and web sidebar;
- the current month and today, wherever they appear (month switcher, year grid, date pickers through the theme);
- a short swipe under each screen's large title (the first word, like a student marking a heading), on top-level screens only;
- figures that just changed because of something the person did (the number that settles), for the length of the motion only;
- search matches, auto-logged entries, setup's current step (as today).

The D21 rule stands: on small text in lists, the highlighter is a text-box fill, not a swipe.

### Typography

Google Sans Flex stays. Changes:

- **Display and headline roles** take the hero's softness: `ROND 100`, weight +50 over M3 defaults, so titles carry the brand's roundness. Title, body and label roles keep `ROND 0` (crisp words).
- **Amounts in fields** use the amount styles (`ROND 60`, tabular figures) at `headlineSmall` size for the main amount of a form, `titleLarge` elsewhere.
- **Field labels** use `labelLarge` at weight 500 in `onSurface`, above the field (not floating inside it).
- Pencil and ink number styles are unchanged.

### Shape

- **The pocket shape becomes the signature form.** It goes on things that hold money or put money in:
  - the Home hero card (an _Encre_ pocket: flat top with a 16dp corner, a rounded bottom whose curve is shallow enough to hold three lines of content; the builder draws it from the arch, not a literal half-circle);
  - pot tiles and pot avatars (as today);
  - the Add button: the FAB on Android and the web's Add button, an _Encre_ pocket with the yellow bar across its top, i.e. the app icon as a button;
  - empty states: a large pocket in the context's color (a group color, or _Encre_) with one Material Symbol inside, in place of today's lone 40dp icon;
  - the login screen and splash: the mark itself.
- **Not on line or account avatars.** They stay circles, so pots stay recognisable as pockets. (Call made while writing this; in brainstorming "group avatars" was mentioned. Keeping circles preserves the pot/line distinction from [05-shape-elevation.md](../../design/05-shape-elevation.md).)
- **Fields**: `corner.medium` (12dp). **Buttons**: `corner.full` (pill). **Keypad keys**: `corner.large` (16dp) squares, which read better as keys than circles under a press base. **Chips**: `corner.small` (8dp), unchanged.
- **Pressable objects get a base**: a solid shape the same size as the object, offset 3dp down (`size.pressDepth`, new), in `pocket.pressBase`. No blur, no spread: a hard edge, only under pressable things. Cards, sheets and dialogs keep the soft elevation of [05-shape-elevation.md](../../design/05-shape-elevation.md).
- The M3 Expressive shape morph on press (full to medium) is **replaced** by the press-down on buttons and keys. Toggle and segmented selection keep their shape change. (Call made while writing this: morph and press-down together read as two different gestures.)

### The hero

Owner's choice (8 December 2026, after review): **ink digits on a full yellow swipe, on the _Encre_ pocket card.** The image is the app icon restated with the number in it: blue pocket, yellow mark, ink figure.

- **Card:** the _Encre_ pocket (`pocket.brand`), the screen's one brand surface. _Reste à dépenser_ above the number and the date or subline below, in `pocket.onBrand` / `pocket.brandPencil`.
- **Swipe:** a full highlighter block behind the whole number, covering the digits' full height with a little padding and overhang, tilted about −2°, with slightly irregular corners so it reads as drawn by hand. It is _Surligneur_ in every scheme, from the fixed roles (`tertiaryFixed`), not the dark scheme's olive `tertiaryContainer`, so the image is the same in light and dark.
- **Digits:** upright ink on the swipe (`onTertiaryFixed`; around 13:1 on `#FFE255`), in the hero type style as today (`ROND 100`, `wdth 110`, tabular). No part of a digit sits on the blue: the swipe must always be wider and taller than the number, including at the largest text size and for the longest amount in the example world.
- **High contrast:** the high-contrast fixed roles, same layout.
- **Motion:** unchanged. The number settles (digit wheels) inside the swipe; the swipe grows with the number's width using the standard scheme (no overshoot); on arrival the swipe draws in left to right once.

This supersedes the hero geometry in [pocket-components.md § Hero amount](../../design/components/pocket-components.md#hero-amount) (stroke over the lower half of the digits) and the hero exception in [02-color.md § The Pocket layer](../../design/02-color.md#the-pocket-layer).

### Components

**Text fields** (web and Android, Pocket components):

- Label above, `labelLarge` 500 `onSurface`; optional pencil-colored "(facultatif)" after it as today.
- Field: 52dp tall (48dp minimum touch), `corner.medium`, `pocket.field` fill, 1.5dp `pocket.fieldBorder`.
- Hover (web): border `onSurfaceVariant`.
- Focus: 2dp `primary` border plus a 4dp `pocket.focusHalo` ring outside; label turns `primary`; the caret is `primary`.
- Error: 2dp `error` border, error icon at the end, message below in `error` with the icon (never color alone). The label stays `onSurface`.
- Disabled: `surfaceContainer` fill, no border, 38% text.
- Supporting text below in `onSurfaceVariant`. Placeholder hints only as today (never instead of a label).
- Amount fields: value right-aligned in the amount style, `€` suffix in pencil, sized as in Typography.
- The same anatomy for selects/dropdown triggers, the date field, search (search is a pill), and multi-line notes.

**Buttons:**

| Variant     | Look                                                                 | Base                  |
| ----------- | -------------------------------------------------------------------- | --------------------- |
| Primary     | _Encre_ pill, white `labelLarge` 500                                 | _Encre_ T20 base, 3dp |
| Secondary   | White pill (`pocket.field`), 1.5dp `primary` border, `primary` label | `primary` base, 3dp   |
| Tonal       | `primaryContainer` pill, `onPrimaryContainer` label                  | none                  |
| Text        | `primary` label, no container                                        | none                  |
| Icon button | Unchanged anatomy, themed; standard icon buttons have no base        | none                  |
| Add (FAB)   | The _Encre_ pocket with the yellow bar and a white `add` symbol      | ink base, 3dp         |

Heights are as today (`size.button`). One primary button per view, as today.

**Dialog and sheet actions stay as they are** on both platforms: text buttons, with destructive actions as `error` text buttons, inside native dialogs and sheets on Android and their web equivalents. No Pocket button is hosted inside a native container. (Call made after review: it keeps Android dialogs native and the two platforms matched.)

**Press-down behavior** (buttons with a base and keypad keys): on press, the object moves down 3dp onto its base (the base stays put and disappears under it), with a haptic as defined in [06-motion-haptics.md](../../design/06-motion-haptics.md). On release it springs back with the `fast spatial` spring, standard scheme (no overshoot). The action fires on release, as today, with no delay; sliding off cancels. Reduced motion: the pressed position shows instantly, with no travel. Disabled: no base, flat.

**Keypad:** white keys (`pocket.field`) with an `outline`-toned base, the amount digits in the amount style; the save key is primary (_Encre_ with the _Encre_ T20 base). The digit-wheel motion is unchanged.

**Selection controls:** checkbox, radio and switch become Pocket components on Android (to match the web), themed in _Encre_: checked = _Encre_ fill with a white mark; the switch track is _Encre_ when on, with a white thumb. No base (they toggle, they don't press).

**Chips and segmented buttons:** Pocket components on both platforms. Unselected: white fill, 1.5dp `outlineVariant` border. Selected: `primaryContainer` fill and a check icon. No base.

**The control set the rebrand delivers** (call made after review). The rebrand builds every shared control, on both platforms, in each app's `ui/system`, so the wave 2b lanes only use them and never build controls in parallel:

- the press-base primitive and the pocket-shape primitive;
- buttons (primary, secondary, tonal, text), icon buttons, the pocket Add button (FAB on Android, sidebar and page button on web);
- text field, amount field, select trigger, date field trigger, search field, multi-line notes;
- chips, segmented buttons, checkbox, radio, switch;
- the empty-state pocket composition.

The **keypad** stays with the Add lanes (it is a Pocket component of one screen), built on the press-base primitive and the key tokens this rebrand defines.

**Stays native and themed (Android):** dialogs, modal bottom sheets, menus and dropdown lists, date and time pickers, snackbars, top app bars, the navigation bar and rail, the loading indicator, pull to refresh, tooltips, badges. Their colors come from the regenerated role map. The active-indicator color of the navigation bar and rail becomes `tertiaryContainer` (yellow), if Expo UI allows that override; if not, that is a reported gap to settle (see "Left to the builder").

**Pocket components restyled** ([pocket-components.md](../../design/components/pocket-components.md)): the hero amount (now inside the _Encre_ pocket card); pot tiles (pocket-shaped object, stronger group fill); line and transaction rows (group avatar fills stronger, nothing else); empty states (pocket composition); month switcher (current month highlighted); setup progress (current step highlighted, as today); month and plan summaries (white objects on the tinted page where they are things you act on).

### Iconography and brand assets

- **Wordmark**: may now be drawn in _Encre_ on the page, or in white on a brand surface. On a brand surface, the pocket mark beside it keeps its yellow bar. The rule "never in Encre" is removed (blue no longer means only "tappable": a wordmark is clearly not a button).
- **App icon**: unchanged.
- **Splash**: background becomes _Encre_ (light) and the deep ink page color (dark); the white pocket in the middle, open (without its yellow bar: the animated splash closes it), placed where the app icon's mark would be. The assets are regenerated with `pnpm brand`. On Android the static splash hands over to the animated splash below on its first frame.
- **Favicon**: unchanged.
- **Material Symbols Rounded**: unchanged (weight 400, 500 in navigation, fill on selection).

### Motion and haptics

[06-motion-haptics.md](../../design/06-motion-haptics.md) and the motion spec of 8 December 2026 stand, with three edits: the press-down replaces shape morphing on buttons with a base and on keypad keys; the focus halo fades in over `fast effects`; the highlighter swipe under titles draws in left to right once, as part of screen arrival (never replayed for changes the person didn't cause).

### The animated splash (Android)

The splash is also the loader. Its first frame is the static splash exactly (the open pocket, same size, position and background), so the hand-over from the native splash can't be seen. The native splash goes as soon as the app starts, onto a window background that draws the same picture (`apps/mobile/plugins/splash-handoff.js`): Android drops a native splash the app doesn't take over within 2 s, which showed black until the app's code was running (always in a development build).

**The loop (2.2 s, repeats while the app loads).** The mark starts open: the white pocket without its yellow bar.

| Time        | What happens                                                                                                                                                                                       |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0–0.15 s    | A Surligneur coin (a circle about 0.35 of the bar's length) fades in above the pocket's opening.                                                                                                   |
| 0.15–0.75 s | The coin falls with gravity (ease-in) through the opening and disappears behind the pocket's front edge (the pocket is drawn over it, so nothing is clipped).                                      |
| 0.6 s       | The bar starts drawing in from the left at its −4° tilt. Its leading edge reaches the coin's path only after the coin's top is below the opening: **the coin is always in before the bar closes**. |
| 0.75–0.95 s | The coin lands: the pocket dips about 3 units and springs back with one small overshoot.                                                                                                           |
| 0.95 s      | The bar is fully drawn. The mark is the app icon's mark.                                                                                                                                           |
| 1.6–1.9 s   | The bar wipes away to the right (its left end follows its right end), and the loop starts again.                                                                                                   |

The drawing area leaves room under the pocket for the dip and the spring, so the pocket's bottom is never cut, at any moment and on any screen size.

**The first drop always plays** (0–0.95 s): every launch shows the coin dropping in and the bar closing once, even when the app is ready sooner (owner's call, 9 December 2026: the static splash is the open pocket, so the mark is never left open).

**Ready.** When the app is ready (its first screen has what it needs; since login was retired on 8 December 2026 nothing is read first, so today the splash leaves right after the first drop, and Home's first data will gate it in Phase 3), the loop fast-forwards to "coin in, bar closed" within 200 ms from wherever it is (a coin in flight finishes its fall faster; a bar mid-wipe draws back in). Beyond the first drop, startup is never held back to finish a loop.

**Exit.** The background then shrinks into the next screen's brand surface (`expressive.spatialDefault`): Home's hero card once Home exists (it was the login screen's Encre top half until login was retired). Until a screen has a brand surface the splash cross-fades out (`standard.effectsDefault`). The mark moves and scales with the surface it shrinks into, or fades with it.

**Skipped.** Opened from the Add shortcut (`pocket://ajouter`), there is no animated splash: the keypad draws over the splash picture as soon as it renders and keeps its 1.5 s budget.

**Reduced motion.** The open pocket shows still, as the static splash left it (no coin, no bar drawing in, no dip, no wipe), and the splash cross-fades out when ready.

No haptics and no sound. Android only (the web has no splash). The loop is the one exception to principle 7 (_quiet until touched_): it moves by itself because it says the app is working, and it lasts only as long as the wait (and at least the first drop).

### Accessibility

No color-contrast test exists yet (`apps/mobile/src/ui/contrast.test.ts` tests high-contrast detection, not ratios). The rebrand adds one in `packages/tokens`, over the four schemes, covering at least: text on the tinted page, `onBrand` and `brandPencil` on `pocket.brand`, field border against field and page (≥ 3:1), focus halo plus border against page (the border alone carries the 3:1), ink and pencil amounts on every surface they appear on, the yellow active indicator's label and icon. In high contrast, brand surfaces fall back to the high-contrast `primary` and the halo is removed (the 2dp border carries focus). The Pocket controls built on Android expose the same accessibility roles, states and labels as the native ones they replace, and keep autofill hints on login.

## What changes, by area

| Area                      | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/design/`            | README (paragraph, quick reference, principles, status); 01-direction (personality, boldness, principles, avoid list, decisions log: new entries superseding D5, D13 and the "never in Encre" wordmark rule, plus one per call in this document); 02-color; 03-typography; 05-shape-elevation; 06-motion-haptics; 07-iconography; 10-accessibility; 11-platforms (native vs Pocket table); components/system-components.md (fields, buttons, chips, segmented buttons and selection controls move to Pocket-built, or the file is split); components/pocket-components.md; screens/* and patterns.md wherever a wireframe or rule mentions the old field, button, surfaces or highlighter rules |
| `docs/design/tokens.json` | Regenerated palettes and roles (four schemes), new Pocket tokens, new sizes (`pressDepth`, field height), corner changes for keys                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `docs/spec/`              | 04-v1-scope's line about visual design points at the rebranded system; nothing else mentions the look                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Design-system artifact    | The "Pocket" design-system page ([link](https://claude.ai/artifact/XR18s1gsEdNVsJTwsG9UpY)): tokens, components, the Home preview and the motion cards rebuilt on the new system, light and dark                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `packages/tokens`         | Regenerated from `tokens.json`; tests updated                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `apps/web`                | `globals.css`; every `src/ui/system/*` component; `src/ui/pocket/*`; the Plan, login and setup screens; the `/kit` gallery                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `apps/mobile`             | Theme and role map; `Button`, `TextField` and new Pocket controls replacing Expo UI ones; `Screen`; Plan components; login; splash assets                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Phase 2 plan and roadmap  | Wave 2b (web-add, web-activity, mobile-add, mobile-activity) starts after the rebrand lands; their lane text points to Pocket controls instead of Expo UI chips, segmented buttons and fields. Wave 2a (engine, API, mobile data) carries on: it has no UI.                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `.claude/agents/`         | Lane and reviewer agents: any "native first / Material 3 component" instruction updated to the new principle 6                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

## Constraints

- All values through `tokens.json` and `@pocket/tokens`; never a one-off hex in a component ([11-platforms.md](../../design/11-platforms.md)).
- Money is integer cents; no red near money ([CLAUDE.md](../../../CLAUDE.md), D7).
- Read `apps/web/AGENTS.md` and `apps/mobile/AGENTS.md` before touching each app. Add Expo packages with `npx expo install` only.
- The pocket shape on Android needs vector drawing: the rebrand adds `react-native-svg` (`npx expo install react-native-svg`) as its first mobile step, before any lane starts, so no lane waits on it. Any other new dependency is reported, not assumed. (Call made after review.)
- CI runs locally: `pnpm verify` (Playwright E2E included) must pass before merging. No GitHub Actions.
- The one example world stays: Thursday 10 December 2026, _Reste à dépenser_ 785,65 €.
- The rebrand lands on its own branch from `phase-2` and merges before wave 2b starts.

## Left to the builder

- Exact tones after regeneration, as long as they meet the targets and pass the contrast tests.
- Token names in the `pocket.*` layer and how the press base is implemented on each platform (a sibling view, a border, a shadow without blur).
- The exact curve of the hero's pocket card.
- Whether `system-components.md` is split into "Pocket controls" and "Native containers" or edited in place.
- Order of work and how it is split into lanes, provided docs and tokens land before any component, and both apps' controls change in the same phase.
- If an Expo UI native container can't take a needed override (the yellow navigation indicator, a themed date picker), report it with the closest themed fallback. Don't rebuild the container.
