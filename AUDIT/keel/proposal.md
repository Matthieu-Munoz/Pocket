# Corrections for review

These were proposals. On 24 December 2026 the owner approved K12, K18 and K20, which shipped that day with [release 2](../../docs/superpowers/plans/2026-12-24-release-2.md), and kept K11, K43, K44 and K47 as they are. Nothing else in this file has been shipped.

## K12 · Setup warning

Step 5 states « Sans revenu prévu, le reste à dépenser sera négatif. » With €1,000.01 already present and no expenses, the first available amount is positive. See docs/design/screens/setup.md line 294, docs/design/09-content.md line 718 and apps/web/e2e/plan.spec.ts lines 563 and 574 for the specified text and assertions.

Use « Aucun revenu prévu. » in the same place on web and Android. This describes the omitted input exactly, including a zero balance or an opening deficit. Keep the existing action and show the actual result in Step 6. Verify all three opening balances, Back, edit and resume with the approved wording.

## K18 · Historical period versus actual late carry

The period footer describes what is left for the following month. A late change reaches the first open month instead. When a closed month has a later adjustment going somewhere else, keep the net amount and omit the destination from the net. Show the late portion separately, for example « 1,02 € ajoutés à décembre ». Test a negative correction, multiple later closes and reopening. The exact copy and additional line require review against the locked report.

## K20 · Independent confirmations

Preserve both records. Treat two manually confirmed rows for the same dated occurrence from separate devices as candidates for review in the existing duplicate flow. Show both dates, accounts and actual amounts. Let the user keep both or remove one with Undo. A deterministic transaction ID per occurrence alone could overwrite a real payment. The existing duplicate flow deliberately targets manual purchases. Extending it to confirmations requires a decision on its scope and motion review before implementation.

## K44 and K45 · Long-lived unpaid items

Keep archived payments in the list and preserve the original destination. Offer an explicit route to restore it or to skip that occurrence. For identical names on distinct lines, include the account or group that distinguishes them. Include the year on single occurrences more than a calendar year old. Verify rear slips and TalkBack before adopting copy or changing a locked interaction.

## K43 and K47 · Cycle boundaries

Keep the existing global clamp until the owner decides whether consecutive automatic charges are acceptable. A change would affect generated transactions and historical projections. For subscriptions, first establish whether any supported compatibility API still promises the budget-month list. Keep the two current clients on actual renewal dates.

### Update to K44 and K45

The current web and Android sheets preserve the pending item, allow skip, block an unavailable destination and recover after restoration. Same-name actions now use stable plan order. After one year the year is explicit. Remaining review concerns include spoken labels, rear slips and whether a faster route to restore the unavailable payer is appropriate.

## K53 · No trusted clock

On a cold start with no trusted time, keep editing and manual entry available. Show a short explanation before automatic future payments, close-sensitive writes or irreversible tombstone purges are evaluated using a device date far outside its last known period. Resume silently once time is trustworthy. This changes approved offline behavior and needs an owner decision. Include the five-minute tolerance at Paris midnight and Android reboot without a relay in the review.

## K54 · Ambiguous loan movements and corrections

Offer review of a possible duplicate for automatic and explicit debits on the same day when source identity is ambiguous. Retain both source records and the person's choice. Include an account with positive principal after a correction to an archived loan. Do not implicitly erase or cap a bank payment.

## K107 · Compatibility of split payments

Require both client versions to understand payment positions before permitting a calendar change on a shared custom split. Offer a review of earlier automatic debits if either client ran an older reader. The simulated older reader posts €300 under the wrong month even when the new client can display the intended plan. Changing a past debit without confirming what actually occurred could duplicate it. This recommendation concerns release sequencing. No deployed reader, real update service or owner authorization was involved.
