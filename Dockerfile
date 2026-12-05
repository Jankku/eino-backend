FROM node:26-alpine AS dependencies
WORKDIR /home/node/eino
RUN apk add --no-cache build-base g++ cairo-dev jpeg-dev pango-dev
COPY package*.json ./
RUN npm ci --no-audit --no-fund

FROM dependencies AS production-dependencies
RUN npm prune --omit=dev

FROM dependencies AS build
COPY tsconfig.json ./
COPY src ./src
COPY migrations ./migrations
RUN npm run build

FROM node:26-alpine
WORKDIR /home/node/eino
RUN apk add --no-cache cairo jpeg pango && mkdir -p /home/node/eino/profilepicture && chown -R node:node /home/node/eino
COPY --chown=node:node package*.json docker-entrypoint.sh ./
COPY --chown=node:node --from=production-dependencies /home/node/eino/node_modules ./node_modules
COPY --chown=node:node --from=build /home/node/eino/src/fonts ./src/fonts
COPY --chown=node:node --from=build /home/node/eino/dist ./dist
USER node

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD wget -qO /dev/null "http://127.0.0.1:${PORT:-5000}/api/v2/health" || exit 1

ENTRYPOINT ["/home/node/eino/docker-entrypoint.sh"]
