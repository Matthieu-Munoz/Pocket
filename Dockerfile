# syntax=docker/dockerfile:1@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183
# Production images for Pocket.
#   docker build --target web     -t pocket-web .
#   docker build --target migrate -t pocket-migrate .

# The tags' digests on 24 December 2026, here and in deploy/admin/Dockerfile.
# To update: `docker buildx imagetools inspect node:26-alpine`, then its digest.
ARG NODE_IMAGE=node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33
FROM ${NODE_IMAGE} AS base
# Node 25+ no longer ships corepack: pnpm and turbo come from a lockfile of
# their own, whose hashes npm ci checks.
COPY deploy/build-tools/ /opt/build-tools/
RUN npm ci --prefix /opt/build-tools --no-audit --no-fund && apk add --no-cache libc6-compat
ENV PATH=/opt/build-tools/node_modules/.bin:$PATH PNPM_HOME=/pnpm CI=1 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# --- Prune the monorepo down to what each image needs ----------------------
FROM base AS pruner
COPY . .
RUN turbo prune @pocket/web --docker --out-dir /out/web \
 && turbo prune @pocket/db --docker --out-dir /out/db

# --- Web: install + build ---------------------------------------------------
FROM base AS web-build
COPY --from=pruner /out/web/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
COPY --from=pruner /out/web/full/ .
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}
RUN turbo run build --filter=@pocket/web

FROM ${NODE_IMAGE} AS web
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}
RUN addgroup -S -g 1001 pocket && adduser -S -u 1001 -G pocket pocket
COPY --from=web-build --chown=pocket:pocket /app/apps/web/.next/standalone ./
COPY --from=web-build --chown=pocket:pocket /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=web-build --chown=pocket:pocket /app/apps/web/public ./apps/web/public
USER pocket
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]

# --- Migrate: one-shot container that applies DB migrations -----------------
FROM base AS migrate-build
COPY --from=pruner /out/db/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --prod
COPY --from=pruner /out/db/full/ .

# Maintenance runs on the migration network, independently of dashboard access.
FROM migrate-build AS admin-jobs
WORKDIR /app/packages/db
COPY apps/web/scripts/purge-accounts.ts apps/web/scripts/account-state.ts scripts/
COPY apps/web/src/server/services/purge-users.ts apps/web/src/server/services/account-state.ts src/server/services/
COPY apps/web/src/server/legacy/tables.ts src/server/legacy/
COPY apps/web/scripts/confirm-key.ts scripts/confirm-key.ts
COPY apps/web/src/server/keys/confirm-key.ts src/server/keys/confirm-key.ts
CMD ["node", "scripts/purge-accounts.ts"]

FROM ${NODE_IMAGE} AS migrate
WORKDIR /app
ENV NODE_ENV=production
COPY --from=migrate-build /app ./
USER node
CMD ["node", "packages/db/src/migrate.ts"]
