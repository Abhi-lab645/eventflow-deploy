# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
RUN apk add --no-cache openssl libc6-compat
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@11.2.2 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY packages/db/package.json ./packages/db/package.json
COPY packages/shared/package.json ./packages/shared/package.json

RUN pnpm install --frozen-lockfile

COPY packages/shared ./packages/shared
COPY packages/db ./packages/db
COPY apps/api ./apps/api

RUN pnpm --filter @eventflow/shared build
RUN pnpm --filter @eventflow/db build
RUN pnpm --filter @eventflow/api build:non-ai

FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY packages/db/package.json ./packages/db/package.json
COPY packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/packages/db/prisma ./packages/db/prisma
COPY --from=builder /app/packages/db/dist ./packages/db/dist
COPY --from=builder /app/node_modules/.pnpm /tmp/builder-pnpm

# Install production-only dependencies for @eventflow/api + @eventflow/db + @eventflow/shared,
# excluding all @eventflow/web, Playwright, Vitest, ESLint, TypeScript, and AI dev packages.
RUN pnpm install --frozen-lockfile --prod --filter @eventflow/api... \
  && BUILDER_PRISMA="$(node -e "const fs=require('fs'),p=require('path'); const d='/tmp/builder-pnpm'; const m=fs.readdirSync(d).find(x=>x.startsWith('@prisma+client@')); console.log(p.join(d,m,'node_modules/.prisma'));")" \
  && PROD_PRISMA="$(node -e "const fs=require('fs'),p=require('path'); const d='/app/node_modules/.pnpm'; const m=fs.readdirSync(d).find(x=>x.startsWith('@prisma+client@')); console.log(p.join(d,m,'node_modules/.prisma'));")" \
  && rm -rf "$PROD_PRISMA" && cp -RL "$BUILDER_PRISMA" "$PROD_PRISMA" \
  && rm -rf /tmp/builder-pnpm

FROM node:22-alpine AS runner
RUN apk add --no-cache openssl libc6-compat
WORKDIR /app

ENV NODE_ENV=production
ENV AI_ENABLED=false
ENV PORT=4000
ENV HOST=0.0.0.0
ENV EVENTFLOW_DB_RLS_ROLE=eventflow_app
ENV EVENTFLOW_STORAGE_PATH=/app/apps/api/.storage

COPY --from=prod-deps --chown=node:node /app/package.json ./package.json
COPY --from=prod-deps --chown=node:node /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=prod-deps --chown=node:node /app/packages/db/package.json ./packages/db/package.json
COPY --from=prod-deps --chown=node:node /app/packages/db/dist ./packages/db/dist
COPY --from=prod-deps --chown=node:node /app/packages/db/prisma ./packages/db/prisma
COPY --from=prod-deps --chown=node:node /app/packages/db/node_modules ./packages/db/node_modules
COPY --from=prod-deps --chown=node:node /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder --chown=node:node /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder --chown=node:node /app/packages/shared/src ./packages/shared/src
COPY --from=prod-deps --chown=node:node /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=prod-deps --chown=node:node /app/apps/api/node_modules ./apps/api/node_modules

RUN mkdir -p /app/.storage /app/apps/api/.storage && chown -R node:node /app/.storage /app/apps/api/.storage

USER node
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/api/dist/server.non-ai.mjs"]
