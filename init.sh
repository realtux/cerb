#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if [ -f .env ]; then
    echo '.env already exists'
    exit 1
fi

cp .env.sample .env

api_key="$(openssl rand -hex 32)"
signing_secret="$(openssl rand -hex 32)"

sed -i "s/^CERB_API_KEY=.*/CERB_API_KEY=${api_key}/" .env
sed -i "s/^CERB_SIGNING_SECRET=.*/CERB_SIGNING_SECRET=${signing_secret}/" .env

echo 'wrote .env'
