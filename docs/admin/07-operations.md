# Operations

Run the dashboard in its own Compose project. The scripts assume the deployment user has access to the existing Pocket stack in /opt/pocket and the pocket_default Docker network. Keep the admin source in a stable sibling checkout under the deployment user's home directory. The private state directory defaults to ~/.pocket-admin and must stay outside the build context.

## First release

1. Run the local checks in the [index](README.md) and the existing repository verification before releasing the corresponding consumer changes. Stage the Cloudflare policy as described in [domain setup](10-domain-cloudflare.md).
2. Check the deployed revision, active consumer health, network and local port. Run the existing pre-migration backup. Deploy the reviewed consumer revision that includes migration 0012 and managed sign-in via the normal production process. This retains environment-based signup until the policy is seeded. Never release unrelated ongoing development as part of this step.
3. Set ADMIN_OWNER_EMAIL to the exact owner and CF_ACCESS_AUD to the audience from Access. Run `deploy/admin/provision.sh` as the deployment user. It seeds the current capacity (default 50) and approved addresses from the live application's environment, creates the restricted login and writes a private runtime file. Repeating it preserves managed approvals. ADMIN_ENABLE_PUBLIC defaults to 0 and downgrades open registration to invitations. Explicitly set it to 1 only when public launch is intended.
4. Run `ADMIN_IMAGE_TAG=$(git rev-parse --short HEAD) deploy/admin/deploy.sh` from the admin release checkout. It checks container health and confirms an unauthenticated API call receives HTTP 403. The process binds only to 127.0.0.1:3501.
5. Check existing cron entries and overdue deletion requests before installing the daily purge. Run `deploy/admin/install-jobs.sh` to install a 04:24 server-time maintenance job and a 15-minute export of the [account state](../../deploy/README.md#5-backups-and-restore), write the first export and record a first snapshot. Run it again after every admin release: the cron lines name the release folder. The existing 03:15 backup is independent. Check the job log and verify that the journal directory survives DB restores. An absent backup or purge timestamp remains unknown. The system view lists the latest 28 observations. Job history rolls off after 90 days. The purge runner takes its database configuration from a one-off migrator container, so restores can replay the journal with both web services stopped. The job builds its own image again when a server clean-up has removed it, and marks the purge as failed when it can't.
6. Publish only after [Access and origin checks](10-domain-cloudflare.md). Run [activation](11-admin-authentication.md) interactively. Confirm account policy, job dates, public health, the APK release and both web domains.

## Normal releases and rollback

Use an immutable image tag each time. The deploy script keeps the previous image reference in the private state directory. To roll back, supply the old tag without the image name and run `deploy/admin/deploy.sh --rollback`. To stop administration, remove the admin route first and run `docker compose --env-file "$HOME/.pocket-admin/.env.admin" -f compose.admin.yml down` with ADMIN_ENV_FILE set to that same absolute path. Leave the external database network and the consumer containers intact.

Leave the additive schema in place. Restore a prior registration policy through the dashboard if needed. If the consumer must roll back before managed sign-in, take the dashboard offline and reconcile account suspensions and the environment allowlist before reopening consumer sign-in. A pre-admin consumer cannot enforce managed policy.

## Restore

Follow the [restore steps](../../deploy/README.md#restore-a-dump) in their order, with both apps stopped. `deploy/admin/account-state.sh begin-restore` keeps the current suspensions, deletion requests, removed devices, key epochs and data homes, and holds the scheduled exports and the purge. `account-state.sh apply` puts them back once the dump is restored and ends every consumer and admin session. `deploy/admin/jobs.sh --purge` then replays the deletion journal. It exits with an error when it purged nothing because another job runs or `apply` is missing: web traffic waits until it passes.

Restore the restricted role grants when the role was created again. Check counts. Review whether any passkeys were removed after the backup, and recover credentials if the restored key set is uncertain. Verify consumer health and only then return admin traffic.

A successful file timestamp indicates a completed dump. Regularly verify an actual restore on an isolated database. The admin interface does not have Docker, shell or backup-file access.
