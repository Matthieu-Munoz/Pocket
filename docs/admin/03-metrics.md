# Metrics dictionary

The reporting day is a Paris calendar date. Range endpoints are inclusive. Presets cover 7, 30 and 90 days through today. A custom interval can span at most 366 days.

| Measure          | Definition                                                                 | Limitation                                                                                     |
| ---------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Comptes          | Existing users, including pending deletions                                | Historical counts begin at the first snapshot                                                  |
| Inscriptions     | Account creations grouped by creation day                                  | The initial backfill can only see surviving users                                              |
| Actifs           | Distinct users with a non-revoked device seen in the last 168 or 720 hours | Device visits refresh roughly hourly. Offline use and session renewal are different signals    |
| Appareils        | Non-revoked device registrations                                           | Includes inactive installations. Multiple devices can belong to one person                     |
| Cloud            | Pockets with cloud sync enabled                                            | Counts spaces independently from members                                                       |
| Stockage         | Sum of current sealed row sizes                                            | Excludes indexes, PostgreSQL overhead and backups                                              |
| Synchronisations | Registered-device push and pull calls entering the relay handler           | Multiple pages, retries and refusals each count. Excludes rejected requests before the handler |
| Échecs           | Failed calls divided by measured requests                                  | Empty denominators are unknown                                                                 |
| Durée            | Sum of measured handler milliseconds divided by requests                   | Excludes network transit. Public health probe time is separate                                 |
| Suppressions     | Purged IDs grouped by deletion journal day                                 | Pending requests are a separate current count                                                  |

Snapshots replace the current day's row when rerun. Missing historical activity must never be reconstructed from current last-seen timestamps. Zero registrations on a sampled day is meaningful. Missing relay counters remain unknown. A chart shows no user-level events.

The Android version becomes available after a compatible client contacts the relay. Existing versions remain unknown until reported. The web revision reflects the responding server. Store installs, crash diagnostics, purchase conversion and feature funnels are outside this dataset.
