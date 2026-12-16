# Accessible movement

Apply [chapter 10](../../10-accessibility.md) to full and reduced variants.

- Keep 48 dp targets still, preserve visible focus, provide keyboard and TalkBack alternatives to gestures, respect high contrast and large text. Preserve hover, selection and error priority.
- Finish with exactly the same controls, bounds, reading order, content and semantic state. On cancellation restore the trigger. Keep modal focus contained. Hidden, duplicated or outgoing content must not be announced or selectable.
- Announce the final changed amount once. Computed results retain the existing polite pause. Keep urgent errors on the existing channel. Leave unchanged values silent.
- [Undo timing](../../patterns.md#editing-deleting-and-undo) stays at eight seconds, with existing focus and accessibility extensions. Android honors Time to take action and the existing TalkBack action behavior. Preserve replacement and undo semantics.
- Honor preference changes mid-flight. End loops, remove spatial movement, keep direct tracking and stable color/opacity where specified. No stagger, wheel, rotation, shimmer, shake or flashing under reduced motion. Show static progress with meaningful text.
- Test long French values, zero and negative forecasts, rapid re-entry, interrupted closes, offline failure, canceled gestures and sensitive overlays. Never reveal budget data behind the app lock or animate secrets.
