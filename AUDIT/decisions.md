# Decisions

Every significant decision this round made on its own, since the owner asked for full autonomy ("Decide yourself from the design system, codebase patterns and UI/UX best practice; log every significant decision"). Newest last. Each says what, why, and what it means for the owner.

## D1. The locked prototypes win over any redesign

The prototypes in `docs/design/prototypes` are the owner's rulings. Screens are polished toward them, never away from them. A screen without a locked prototype may be redesigned within the design system, and each such redesign is logged here.

## D2. Rapports, Clôture and Point de la semaine are not rebuilt to their locks in this round

The three prototypes were locked on 17 December, but the app still runs their earlier designs on both platforms (map, [app-map.md](app-map.md)). Building them is not polish:

- Clôture needs a closed month to store two amounts (the share between a pot and next month), and Point de la semaine needs _Laisser hors plan_ remembered: both are data model changes, which this round doesn't make (no schema or business-logic change beyond what a UI fix needs).
- Rapports has two questions the owner left open (Android, and a line for surprises), and the README says to ask before building them.
- The motions their locks list were not approved.

So each is a redesign phase of its own, on the owner's word. This round still fixes defects on the screens as they are (functional bugs, accessibility, tokens, overflow, states), without moving them further from the lock. Logged as deferred in [findings.md](findings.md).

## D3. No schema, contract or engine change

Money stays integer cents, figures stay as computed. A finding whose fix needs a schema, route or engine change is deferred with that reason.

## D4. Motions

Motions not yet approved stay as they are unless they are a defect. Every touched UI file gets its motion receipt (`pnpm motion:record`), and the round ends with a Motion report.

## D5. Branch and round name

The work is on `polish-audit`, cut from `main` at `03e204f2`. The swarm scripts call a named round's base `<round>-round` and its lanes `<round>/<lane>`, and git can't hold a branch `polish-audit` beside `polish-audit/<lane>`. So the round is named `polish`, and `refs/heads/polish-round` is a symbolic ref to `polish-audit` for the duration, removed at the end. Nothing is pushed, merged, deployed or published.

## D6. The design system already has one source of truth

`docs/design/tokens.json` (colours generated from `packages/tokens/scripts/palette.ts`) → `packages/tokens` → web CSS and Android theme, checked by `pnpm verify`. The round doesn't create another. It removes values that bypass it (see the token findings) and extends the checks that already exist (`tokens-usage.test.ts`, `kit-literals.test.ts`) only where a fix makes a folder clean, so the drift can't come back.

## D7. Baseline

`pnpm verify` on `03e204f2`, in a clean worktree, passed before any change: E2E 437 passed, 1 skipped. Any failure later is a regression of this round.

## D8. The locks' segment and month colours keep their values, with a contrast exemption

Wave A0 turned the colours the locks draw outside the palette (Plan's bar segments and their future versions, the month bars and levels, the lock's rule) into palette roles, so they come from tokens like everything else. In standard light and dark, `planSegmentSavings` (1.9:1 on the brand surface in light, 2.1:1 in dark), the `…Future` segments, `monthBar`, `monthBarHover` and `rule` are under the 3:1 non-text minimum. They keep the locked values: each segment is a part of a bar whose label and amount are written beside it in text that passes, so the colour carries no meaning alone (10-accessibility, colour independence), and the owner locked these exact colours. High contrast enforces 3:1. `packages/tokens/src/contrast.test.ts` lists the exemption.

## D9. Wave A integration calls

- **Pocket pager `aria-current`.** web-objects changed the pager dots from `aria-current="page"` to `"true"`: they mark the current page of a pager inside one screen, not the current page of the site, so `"true"` is the right token. The one expected value in `home-pages.spec.ts` (web-today's file in Wave B) changed with it; web-today was told.
- **Moved Android owners.** android-kit moved `GroupAvatar`, the confirm dialog and the overflow menu out of `ui/plan` (RC27). The motion catalogue's owners now name the new files (`docs/design/motion/components.json`), and `pnpm motion:build` regenerated the coverage pages.
- **Spoken amounts on Android.** Every TalkBack label that says an amount is built from the cents (`spokenMoney`), never from the shown string. The orchestrator moved the four sites the review found (À venir chart reader, plan history columns, the margin, the board's fallback label).
- **ForecastBar's spoken suffix.** android-kit asked whether amounts such as À venir's margins and Abonnements' prices should be read without _prévus_. They are planned amounts, so they keep _prévus_, as 10-accessibility § Money says. The visual suffix (_/an_, _ / 3 mois_) is not read as is: ForecastBar gets a spoken suffix (_par an_, _tous les 3 mois_). Assigned to android-plan in Wave B.
- **Scrubber name.** The À venir lock names the _Ligne par ligne_ scrubber _Mois affiché_. `OUTLOOK_COPY.linesMonth` now says that, and both apps take it from there (web-money, android-plan; the orchestrator updates the two other E2E specs that name it).
- **Plural guard.** Every hand-written plural and _1er_ rule in `packages/shared` moved to `plural()` and `dayOrdinal()`. The guard keeps two allowances, both whole-sentence variants (`quarantineLine`, _demain_) that its pattern can't tell from a word rule.
- **RC20 scan.** The scan for a raw `e.message` now ignores block comments: `SheetError`'s doc comment named the rule it enforces and tripped it.
