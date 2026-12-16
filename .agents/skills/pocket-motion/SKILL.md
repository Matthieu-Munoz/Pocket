---

name: pocket-motion
description: Use when planning, implementing, changing, testing or reviewing any Pocket web or Android UI, including controls, native dialogs, gestures, static states, loading, reduced motion and haptics.
---

# Pocket motion

Use this before any Pocket UI edit, even a small fix.

1. Run `graphify query "<screen and component>"` before source exploration. Follow root and platform instructions. Read [Motion](../../../docs/design/motion/README.md), the affected screen and its component section.
2. Run `pnpm motion:find <component>`. Inspect the returned interaction IDs, both platform owners and preview links in normal and reduced modes. Read [the coverage report](../../../docs/design/motion/coverage.md). Cite the IDs in your plan.
3. Reuse an approved decision. Keep native controls native and respect intentional stillness and parent ownership. If a trigger, platform or outcome is missing, use `pocket-motion-authoring` first. A proposed or study example cannot ship. For instance, `visibility` grants no recovery visibility control.
4. Preserve resting UI, focus, history, scroll, money, save semantics, existing accessibility and hit targets. One property has one owner. Retarget from the current frame. No delayed action, duplicate write, stale exit, web haptic or remote reward. Consult [platform and accessibility references](../../../docs/design/motion/references/review.md) and chapter 06 for budgets.
5. Test the affected components and interruption paths. Review resting frames and motion on both platforms. Check reduced settings, keyboard, TalkBack and physical haptics where applicable. Keep unobserved platforms unverified.
6. Run `pnpm motion:impact --base <base>` and `pnpm motion:record` as described in the [review protocol](../../../docs/design/motion/references/review.md). Run `pnpm motion:check` and `pnpm motion:test`. Include the Motion report, decisions, evidence and gaps. Missing coverage blocks review.

## Quick decisions

- `controls.button.press` and `controls.button.cancel` keep the base and hit target still. Only the face travels 3 dp. Android scrolling cancels.
- `controls.date.open` leaves the picker to the browser or Android.
- `controls.result.update` cross-fades without a roll or highlight. Speech waits for a pause.
- `home.balance.local` responds only to a changed forecast. An in-plan expense may leave it unchanged.
