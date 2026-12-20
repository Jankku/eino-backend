FROM oven/bun:1 AS build
WORKDIR /build
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY tsconfig.json ./
COPY src ./src
COPY migrations ./migrations
RUN bun compile --production --asset migrations --outfile /app/eino \
      src/main.ts src/util/imageworker.ts \
 && mkdir /app/profilepicture /app/share

FROM gcr.io/distroless/cc-debian12
WORKDIR /app
# The uid of the previous node image, which owns the existing profile picture volume.
COPY --from=build --chown=1000:1000 /app /app
USER 1000:1000

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD ["/app/eino", "healthcheck"]

ENTRYPOINT ["/app/eino"]
