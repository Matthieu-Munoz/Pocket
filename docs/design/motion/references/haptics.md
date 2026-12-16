# Haptics

[Event vocabulary](../../06-motion-haptics.md#haptics-android) · [Android adapter](../../../../apps/mobile/src/ui/system/haptics.ts) · [Swipe fallback](../../../../apps/mobile/src/ui/activity/SwipeRow.tsx)

Web is silent. Android follows the system setting independently of reduced motion. Use one owner per event. No custom vibrations, navigation tick, animated-frame ticks or success feedback for a failed operation.

| Event                                         | Pocket adapter           | Boundary                                                                           |
| --------------------------------------------- | ------------------------ | ---------------------------------------------------------------------------------- |
| Based button                                  | virtualKey               | When legitimate press feedback begins                                              |
| Key or long clear                             | keyboardTap or longPress | Preserve hold timing and existing clear semantics                                  |
| Accepted or refused operation                 | confirm or reject        | Preserve the existing semantic event. A visual success waits for actual success    |
| Switch                                        | toggleOn or toggleOff    | Confirmed state change                                                             |
| Choice, month or reorder                      | segmentTick              | One accepted selection or slot crossing                                            |
| Swipe threshold                               | toggleOn or toggleOff    | Current substitute for GESTURE_THRESHOLD_ACTIVATE or DEACTIVATE, once per crossing |
| Date and time picker                          | Native                   | Do not simulate SEGMENT_FREQUENT_TICK. The system owns the picker                  |
| Passive, disabled, cancelled scroll or remote | None                     | No new effect                                                                      |

The current Add screen invokes confirmation after draft validation before awaiting the local write. Do not infer completion from that cue. Never add a second cue for a check, balance roll or snackbar. Record the observed device and system setting in the batch review.
