# Stage 1: Build static frontend bundle (dist/) with Vite
FROM node:22-slim AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --legacy-peer-deps

COPY . .
RUN npm run build

# Stage 2: Minimal production runtime (serves dist/ + Express API directly, no Vite dev middleware)
FROM node:22-slim AS runner

WORKDIR /app

ENV NODE_ENV=production \
    PLUGIN_RUN_MODE=POC_LOCAL_MODE \
    EDEI_STORAGE_DIR=/data/edei-vault \
    PLUGIN_STATE_DIR=/data/state \
    OPENBOT_TRUSTED_ORIGINS=https://www.openbot.love

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --legacy-peer-deps && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/src/server ./src/server
COPY --from=builder /app/src/shared ./src/shared

RUN mkdir -p /data/edei-vault /data/state

VOLUME ["/data/edei-vault", "/data/state"]

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.ts"]
