# syntax=docker/dockerfile:1
FROM node:26-alpine AS builder
WORKDIR /app
ENV CI=1 NEXT_TELEMETRY_DISABLED=1
RUN npm install -g pnpm@12.25.1 turbo@2.11.14 && apk add --no-cache libc6-compat
COPY . /src
RUN cd /src && turbo prune @pocket/admin --docker --out-dir /out
RUN cp -a /out/json/. . && cp /out/pnpm-lock.yaml . && pnpm install --frozen-lockfile && cp -a /out/full/. . && pnpm --filter @pocket/admin build
FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /app/apps/admin/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/admin/.next/static ./apps/admin/.next/static
USER node
HEALTHCHECK --interval=30s --timeout=6s --start-period=15s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/admin/auth/state').then(r=>process.exit(r.status===403?0:1)).catch(()=>process.exit(1))"
CMD ["node","apps/admin/server.js"]
