#!/bin/ash

set -e
bun run migrate up
exec bun ./src/app.ts
