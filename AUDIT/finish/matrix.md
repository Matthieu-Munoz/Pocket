# Finish round: capture matrix

Branch `claude/polish-finish-d72e2a`, from `main` at `27d77933` (18 Dec 2026).
Everything here was captured by script, so a reshoot is one command.

## How

| Platform  | Command                                                                                                                                                 | Output                                                                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web       | `E2E_SHOTS=1 FINISH_TAG=<tag> pnpm --filter @pocket/web e2e finish-shots.spec.ts` (`FINISH_ONLY=home,plan` for a reshoot)                               | `/private/tmp/pocket-shots/finish-<tag>/<set>-<slug>-<width>-<scheme>.png` at 2× DPR, plus `probe/<set>-<slug>.txt`                                       |
| Android   | `node scripts/finish/android-shots.mjs --set typical\|stress --tag <tag> [--dark] [--only a,b]` on the dev emulator (Medium Phone API 37, default font) | `/private/tmp/pocket-shots/finish-<tag>/android/<set>-<slug>-<scheme>-<frame>.png`, one frame per screen height, scrolled until the screen stops changing |
| Look sets | `scripts/finish/look.sh <tag>`                                                                                                                          | `finish-<tag>/look/<group>/`: web 390 cut into phone-height frames, desktop at 1200 wide, Android at 800 tall                                             |

The DOM probe (`finish-shots.spec.ts`, `probe()`) prints what a look should check first: square surfaces among rounded ones, text on a container's edge, icons off their text's centre, bar fills that disagree with their track, and strings (`...`, straight apostrophes, `€` without a non-breaking space, `undefined`/`NaN`, ISO dates, raw ids).

## Data sets

| Set     | Web                                                                                                                                                                                                                                                | Android                                                                                |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Typical | The example world (`exampleWorld`). The after set also has novembre's rows, as the Android dev seed has.                                                                                                                                           | `pocket://dev/seed-local` (example world with novembre)                                |
| Stress  | `stressWorld()` (`packages/shared/src/fixtures/stress-world.ts`): 30-character account, line, pot and row names; 6-digit amounts (123 456,78 €); a negative balance; a line over its plan; a 2 € sliver; a line exactly full; a hors-plan purchase | `pocket://dev/seed-local?stress=1` (`stressAdditions()`: the same new records, merged) |
| Empty   | No Pocket data: setup steps, and À venir with no plan                                                                                                                                                                                              | —                                                                                      |

## Screens × conditions

✓ captured · — not in scope (mission: dark only at phone size on Home, Comptes, Plan, Activité).

| Screen (state)                                   | Web 390 light | Web 1440 light | Web 390 dark | Web stress | Android light | Android dark | Android stress |
| ------------------------------------------------ | ------------- | -------------- | ------------ | ---------- | ------------- | ------------ | -------------- |
| Home                                             | ✓             | ✓              | ✓            | ✓          | ✓             | ✓            | ✓              |
| Home, a line open                                | ✓             | —              | —            | ✓          | ✓             | —            | ✓              |
| Home, pocket page 2 (accounts)                   | ✓             | —              | —            | ✓          | ✓             | —            | ✓              |
| Add                                              | ✓             | ✓              | —            | ✓          | ✓             | —            | ✓              |
| Activité                                         | ✓             | ✓              | ✓            | ✓          | ✓             | ✓            | ✓              |
| Activité, a line selected                        | ✓             | —              | —            | ✓          | ✓             | —            | ✓              |
| Activité, in/out page                            | ✓             | —              | —            | ✓          | ✓             | —            | ✓              |
| Activité, an expense                             | ✓             | ✓              | —            | ✓          | ✓ (stress)    | —            | ✓              |
| Activité, an empty month                         | ✓             | —              | —            | —          | —             | —            | —              |
| Plan                                             | ✓             | ✓              | ✓            | ✓          | ✓             | ✓            | ✓              |
| Plan, line editor                                | ✓             | ✓              | —            | ✓          | ✓             | —            | ✓              |
| Plan, add menu                                   | ✓             | —              | —            | ✓          | ✓             | —            | ✓              |
| Abonnements                                      | ✓             | ✓              | —            | ✓          | ✓             | —            | ✓              |
| À venir                                          | ✓             | ✓              | —            | ✓          | ✓             | —            | ✓              |
| À venir, lines                                   | ✓             | —              | —            | ✓          | —             | —            | —              |
| À venir, no plan                                 | ✓ (empty)     | —              | —            | —          | —             | —            | —              |
| Rapports                                         | ✓             | ✓              | —            | ✓          | ✓             | —            | ✓              |
| Comptes                                          | ✓             | ✓              | ✓            | ✓          | ✓             | ✓            | ✓              |
| Compte courant                                   | ✓             | ✓              | —            | ✓          | ✓             | —            | ✓              |
| Pot (Voyage)                                     | ✓             | ✓              | —            | ✓          | ✓             | —            | ✓              |
| Prêt auto                                        | ✓             | ✓              | —            | ✓          | ✓             | —            | ✓              |
| Clôture (novembre)                               | ✓             | ✓              | —            | ✓          | ✓             | —            | ✓              |
| Point de la semaine                              | ✓             | ✓              | —            | ✓          | ✓             | —            | ✓              |
| Réglages                                         | ✓             | ✓              | —            | ✓          | ✓             | —            | ✓              |
| Setup (start day, accounts, pots, groups, lines) | ✓ (empty)     | —              | —            | —          | —             | —            | —              |
| Connexion, Confidentialité                       | ✓             | ✓ (connexion)  | —            | —          | —             | —            | —              |

Before set: 75 web PNGs, 89 Android frames, 208 finding crops.

## Capture conditions that are not defects

The critics were told these, and the review dropped findings that came from them:

- A full-page web shot draws the fixed dock and the desktop sidebar where the page's top viewport ended.
- The web e2e seed had no novembre rows in the before set, so Clôture and Rapports showed an empty past month (FO-02). The after set adds them.
- Connexion's Google button is a test stub (FO-03).
- The emulator's pocket holds rows written under a pinned test clock (2027-01-06) by earlier sessions (FC-04).
- The capture's own swipes start a pull-to-refresh on Android (FH-05), and its dev server is unauthenticated, so a _Reconnecte-toi_ slip can show.
- Web _unlock_ redirects to setup on an empty Pocket, and _setup-lines_ to groups (the setup order); the before set's web plan-menu shot was the archived lines page (its button regex is fixed).
