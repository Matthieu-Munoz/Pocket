# Motion round: audit brief

The owner's words (23 December 2026): "Let's do a huge Motion/Animation/Transition pass. Find all the misuse, any component that could have them but doesn't, etc. Fill in all the gaps, work until the whole app feels nice, clean, and polished. Consistent and coherent."

Work in `.claude/worktrees/motion-round` (branch `motion-round`, cut from main d81cee0d). Auditors change no source. Each writes one file, `AUDIT/motion/audit/<name>.md`.

## Read first

- `docs/design/motion/principles.md` (the law: principles, tokens, budgets, touch, containers, transitions, arrival, data changes, loading, haptics)
- `docs/design/motion/references/web.md` or `android.md`, and the platform's AGENTS.md
- `docs/design/prototypes/README.md` (locked screens: resting UI does not change)
- `pnpm motion:find <component>` for the approved decision on a trigger

Run `graphify query "<question>"` before a grep, search or source read. Then read the real files: the graph only locates.

## What counts as a finding

1. **Snap**: a state change the person causes that shows, hides, resizes, reorders or replaces something with no transition (a conditional render, a list insert or removal, an accordion, an error or helper line, a selected state, a tab or step, an empty state, a skeleton handing over).
2. **Misuse**: wrong token for the job (spatial for opacity, expressive overshoot on money or bars), raw ms or bezier values, exit slower than 150 ms, entrance on back or sync, movement for a change nobody made, two owners for one property, an animation of layout properties that janks, `transition: all`, a stale exit frame, an entrance with no exit.
3. **Inconsistent**: the same component or trigger moving differently on two screens or on the two platforms with no documented reason.
4. **Reduced motion**: movement that ignores the setting, or a reduced form that drops the fade as well.
5. **Interruption**: replays, jumps to an end or ignores input when tapped again mid-way.
6. **Dead or missing**: a class, token or catalogue entry nobody uses; a documented motion marked "not built yet" (say whether the code has another way of doing it).
7. **Haptics** (Android): missing, doubled or wrong against the document.

Stillness can be right. Respect "Never animate a skeleton", native pickers, background changes that only fade, and entries marked `none` or `native`. Do not propose decoration, loops or new gestures.

## Finding format

`### <ID> · <P1|P2|P3> · <screen or component> · <snap|misuse|inconsistent|reduced|interruption|dead|haptic>`
Then: file:line, trigger, what happens now (quote the code that proves it), what should happen (token + existing helper or class to reuse), catalogue ID or `missing`, the other platform's state.
P1: seen often or plainly broken. P2: a noticeable gap. P3: small polish.
Only report what you confirmed in the code. End with "Checked and right" (one line each) and "Not checked".
