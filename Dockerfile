FROM oven/bun:1-alpine AS dependencies
WORKDIR /home/bun/eino
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM oven/bun:1-alpine
WORKDIR /home/bun/eino
RUN mkdir -p /home/bun/eino/profilepicture && chown -R bun:bun /home/bun/eino
COPY --chown=bun:bun package.json tsconfig.json docker-entrypoint.sh ./
COPY --chown=bun:bun --from=dependencies /home/bun/eino/node_modules ./node_modules
COPY --chown=bun:bun src ./src
COPY --chown=bun:bun migrations ./migrations
USER bun

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD wget -qO /dev/null "http://127.0.0.1:${PORT:-5000}/api/v2/health" || exit 1

ENTRYPOINT ["/home/bun/eino/docker-entrypoint.sh"]
