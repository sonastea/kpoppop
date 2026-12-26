#!/usr/bin/env bash
# Compares every endpoint with those of Prisma 7, see the README.
# Usage: scripts/compare-prisma.sh [branch that has Prisma 7, by default master]
set -euo pipefail
cd "$(dirname "$0")/.."

branch=${1:-master}
server=$PWD
recording=$server/test/endpoints/prisma-7.json
name=kpoppop_compare_$$
old=$(mktemp -d)

cleanup() {
  docker stop "$name" >/dev/null 2>&1 || true
  git worktree remove --force "$old/kpoppop" 2>/dev/null || true
  rm -rf "$old"
}
trap cleanup EXIT

docker run -d --rm --name "$name" -e POSTGRES_PASSWORD=postgres -p 127.0.0.1::5432 postgres:17.5 >/dev/null
address=$(docker port "$name" 5432/tcp)
url() { echo "postgresql://postgres:postgres@$address/$1?schema=kpoppop"; }
# Over TCP, because it restarts once while it's still setting itself up
until docker exec "$name" pg_isready -qh 127.0.0.1 -U postgres; do sleep 1; done

echo "Installing $branch, with Prisma 7"
git worktree add --quiet --detach "$old/kpoppop" "$branch"
cd "$old/kpoppop/server"
npm ci --silent
npx prisma generate >/dev/null
docker exec "$name" createdb -U postgres prisma7
DATABASE_URL=$(url prisma7) npx prisma migrate deploy >/dev/null
# What production looks like before the upgrade
docker exec "$name" createdb -U postgres -T prisma7 prisma8

echo 'Recording Prisma 7'
rm -rf test/endpoints
cp -r "$server/test/endpoints" test/
ENDPOINTS_DATABASE_URL=$(url prisma7) RECORD_ENDPOINTS=$recording npx vitest run test/endpoints

echo 'Comparing Prisma 8'
cd "$server"
export DATABASE_URL
DATABASE_URL=$(url prisma8)
npx prisma db sign --no-advance-ref
npm run prisma:migrate
npx prisma db verify
ENDPOINTS_DATABASE_URL=$DATABASE_URL npx vitest run test/endpoints
