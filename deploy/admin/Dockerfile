# syntax=docker/dockerfile:1@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183
# Same image and build tools as the repository's Dockerfile.
ARG NODE_IMAGE=node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33
FROM ${NODE_IMAGE} AS builder
WORKDIR /app
ENV PATH=/opt/build-tools/node_modules/.bin:$PATH CI=1 NEXT_TELEMETRY_DISABLED=1
COPY deploy/build-tools/ /opt/build-tools/
RUN npm ci --prefix /opt/build-tools --no-audit --no-fund && apk add --no-cache libc6-compat
COPY . /src
RUN cd /src && turbo prune @pocket/admin --docker --out-dir /out
RUN cp -a /out/json/. . && cp /out/pnpm-lock.yaml . && pnpm install --frozen-lockfile && cp -a /out/full/. . && pnpm --filter @pocket/admin build
FROM ${NODE_IMAGE}
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /app/apps/admin/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/admin/.next/static ./apps/admin/.next/static
USER node
HEALTHCHECK --interval=30s --timeout=6s --start-period=15s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/admin/auth/state').then(r=>process.exit(r.status===403?0:1)).catch(()=>process.exit(1))"
CMD ["node","apps/admin/server.js"]
