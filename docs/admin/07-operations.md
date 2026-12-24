# Operations

Run the dashboard in its own Compose project. The scripts assume the deployment user has access to the existing Pocket stack in /opt/pocket and the pocket_default Docker network. Keep the admin source in a stable sibling checkout under the deployment user's home directory. The private state directory defaults to ~/.pocket-admin and must stay outside the build context.

## First release

1. Run the local checks in the [index](README.md) and the existing repository verification before releasing the corresponding consumer changes. Stage the Cloudflare policy as described in [domain setup](10-domain-cloudflare.md).
2. Check the deployed revision, active consumer health, network and local port. Run the existing pre-migration backup. Deploy the reviewed consumer revision that includes migration 0012 and managed sign-in via the normal production process. This retains environment-based signup until the policy is seeded. Never release unrelated ongoing development as part of this step.
3. Set ADMIN_OWNER_EMAIL to the exact owner and CF_ACCESS_AUD to the audience from Access. Run `deploy/admin/provision.sh` as the deployment user. It seeds the current capacity (default 50) and approved addresses from the live application's environment, creates the restricted login and writes a private runtime file. Repeating it preserves managed approvals. ADMIN_ENABLE_PUBLIC defaults to 0 and downgrades open registration to invitations. Explicitly set it to 1 only when public launch is intended.
4. Run `deploy/admin/deploy.sh` from the admin release. It tags the image with the release's commit, which `git archive` writes into `deploy/admin/REVISION`; a git checkout must be clean. It checks container health and confirms an unauthenticated API call receives HTTP 403. The process binds only to 127.0.0.1:3501.
5. Check existing cron entries and overdue deletion requests before installing the daily purge. Run `deploy/admin/install-jobs.sh` to install a 04:24 server-time maintenance job and record a first snapshot. The existing 03:15 backup is independent. Check the job log and verify that the journal directory survives DB restores. An absent backup or purge timestamp remains unknown. The system view lists the latest 28 observations. Job history rolls off after 90 days. The purge runner takes its database configuration from a one-off migrator container, so restores can replay the journal with both web services stopped. The job builds its own image again when a server clean-up has removed it, and marks the purge as failed when it can't.
6. Publish only after [Access and origin checks](10-domain-cloudflare.md). Run [activation](11-admin-authentication.md) interactively. Confirm account policy, job dates, public health, the APK release and both web domains.

## Normal releases and rollback

Make each release with `git archive <commit>`, extracted into its own directory. The image tag is that commit's first eight characters. When `deploy/admin/grants.sql` changed, run `deploy/admin/provision.sh` from the new release first, once the consumer deploy has applied its migration. The deploy script keeps the previous image reference in the private state directory. To roll back, run `ADMIN_IMAGE_TAG=<old tag> deploy/admin/deploy.sh --rollback`; when a server clean-up has removed that image, run `deploy/admin/deploy.sh` from the old release's directory. If the old release has other grants, run its `provision.sh` first. To stop administration, remove the admin route first and run `docker compose --env-file "$HOME/.pocket-admin/.env.admin" -f compose.admin.yml down` with ADMIN_ENV_FILE set to that same absolute path. Leave the external database network and the consumer containers intact.

Leave the additive schema in place. Restore a prior registration policy through the dashboard if needed. If the consumer must roll back before managed sign-in, take the dashboard offline and reconcile account suspensions and the environment allowlist before reopening consumer sign-in. A pre-admin consumer cannot enforce managed policy.

## Restore

Stop both apps and prevent cron overlap. Follow the [existing restore instructions](../../deploy/README.md), restore the restricted role grants, then run the maintenance image with the surviving deletion journal via `deploy/admin/jobs.sh --purge` before restarting web traffic. Check counts. Invalidate restored admin sessions and review whether any passkeys were removed after the backup. Recover credentials if the restored key set is uncertain. Verify consumer health and only then return admin traffic.

A successful file timestamp indicates a completed dump. Regularly verify an actual restore on an isolated database. The admin interface does not have Docker, shell or backup-file access.
