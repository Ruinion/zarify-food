# API and web panel images, built on the production server by deploy/server/deploy.sh.
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH TURBO_TELEMETRY_DISABLED=1 NEXT_TELEMETRY_DISABLED=1 CI=1
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /repo
COPY package.json ./
RUN corepack enable && corepack install

FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm fetch
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm install --offline --frozen-lockfile --filter "@zarify/api..." --filter "@zarify/web..."

FROM deps AS build
RUN pnpm -F @zarify/api prisma:generate
# The web panel calls the API from the browser, so its address is fixed at build time.
ARG NEXT_PUBLIC_API_URL
RUN test -n "$NEXT_PUBLIC_API_URL" \
  && pnpm --filter "@zarify/api..." --filter "@zarify/web..." run build

FROM build AS api
ENV NODE_ENV=production
WORKDIR /repo/apps/api
RUN mkdir -p /data/uploads && chown node:node /data/uploads
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]

FROM build AS web
ENV NODE_ENV=production
WORKDIR /repo/apps/web
RUN mkdir -p .next/cache && chown -R node:node .next/cache
USER node
EXPOSE 3001
CMD ["node_modules/.bin/next", "start", "--port", "3001"]
