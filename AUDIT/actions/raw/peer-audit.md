# Leads from the to-do audit session (23 Dec, read on `d81cee0d`)

Leads, not verdicts: each is confirmed or refuted in `matrix.md`.

| ID    | Lead                                                                             | Where                                                                       | That session's confidence                                                  |
| ----- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| PA-01 | A pending transfer's amount can't be edited; `transfer.update` has no caller     | `packages/shared/src/commands/transfers.ts:179`, patterns.md:831            | confirmed                                                                  |
| PA-02 | Android Plan ⋮ › _Nouvelle ligne_ ignores the group in view                      | `PlanScreen.tsx:181`, `new-line-group.ts:41`                                | confirmed; keel edits this file                                            |
| PA-03 | A tag can't be renamed or deleted                                                | patterns.md:511                                                             | confirmed                                                                  |
| PA-04 | _Prendre sur une autre ligne_ on web only from Home                              | `home-sheets.tsx:205`                                                       | confirmed                                                                  |
| PA-05 | _Modifiée ailleurs, puis remplacée par cette version_ is emitted but never shown | the store's conflict notes                                                  | confirmed                                                                  |
| PA-06 | A backup saved on web can't be restored on Android (`records` vs `rows`)         | `apps/web/src/sync-mode/backup.ts`, `apps/mobile/src/safety/backup-file.ts` | confirmed; a data bug that session is raising with the owner. **Not ours** |
| PA-07 | Point's late-change note is never shown                                          | `checkInView`                                                               | not re-checked                                                             |
| PA-08 | _Voir dans les rapports_ from a closed month (web)                               | reports.md:14                                                               | not re-checked                                                             |
| PA-09 | _Repartir de zéro_ with sync on                                                  | sync.md:39                                                                  | not re-checked; may be dropped from the spec                               |

Not gaps, replaced by the locks: the year grid, Activité's chips and date range, spending by group in Rapports.
