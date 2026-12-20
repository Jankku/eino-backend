FROM oven/bun:1.5 AS build
WORKDIR /build
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY tsconfig.json ./
COPY src ./src
COPY migrations ./migrations
RUN bun build --compile --minify --sourcemap --bytecode --format=esm --asset migrations \
      --outfile /app/eino src/main.ts src/util/imageworker.ts \
 && mkdir /app/profilepicture /app/share

# Not base: the @napi-rs/canvas addon needs the C++ runtime that only cc has.
FROM gcr.io/distroless/cc-debian13
WORKDIR /app
# The uid of the previous node image, which owns the existing profile picture volume.
COPY --from=build --chown=1000:1000 /app /app
USER 1000:1000

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD ["/app/eino", "healthcheck"]

ENTRYPOINT ["/app/eino"]
