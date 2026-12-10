#!/bin/bash
set -e

# Fills empty secret placeholders in the .env file with random 32 byte hex strings.
# Secrets that already have a value are left unchanged.
for name in ACCESS_TOKEN_SECRET REFRESH_TOKEN_SECRET TWO_FACTOR_BACKUP_CODE_SECRET; do
  sed -i "s/^$name=\$/$name=$(openssl rand -hex 32)/" .env
done

echo "Secrets generated in .env file"
