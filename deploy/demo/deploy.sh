#!/usr/bin/env bash
# Deploy one released image tag to the self-hosted public demo, with rollback.
# Called by the release workflow over SSH:
#   ./deploy/demo/deploy.sh v1.2.3
set -euo pipefail

VERSION="${1:-}"
if [ -z "$VERSION" ]; then
  echo "usage: $0 <vX.Y.Z>" >&2
  exit 2
fi

cd "$(dirname "$0")"
CONTAINER="penny-demo"
CURRENT=".current-tag"
PREVIOUS=".previous-tag"
REPO="${PENNY_DEMO_IMAGE_REPO:-ghcr.io/sergey-bar/penny}"

command -v docker >/dev/null 2>&1 || {
  echo "docker is not installed" >&2
  exit 1
}
docker compose version >/dev/null 2>&1 || {
  echo "docker compose v2 is not installed" >&2
  exit 1
}

healthy() {
  for _ in $(seq 1 40); do
    if [ "$(docker inspect --format '{{.State.Health.Status}}' "$CONTAINER" 2>/dev/null)" = "healthy" ]; then
      return 0
    fi
    sleep 3
  done
  return 1
}

previous="$(cat "$CURRENT" 2>/dev/null || true)"
export PENNY_DEMO_IMAGE_REPO="$REPO"
export PENNY_DEMO_IMAGE_TAG="$VERSION"

echo "Pulling $REPO:$VERSION"
if ! docker compose pull penny; then
  echo "Pull failed; the previous demo keeps running." >&2
  exit 1
fi

if ! docker compose up -d --remove-orphans; then
  echo "The new container did not start; the previous demo keeps running." >&2
  docker compose logs --tail 60 penny || true
  exit 1
fi

if healthy; then
  if [ -n "$previous" ] && [ "$previous" != "$VERSION" ]; then
    printf '%s\n' "$previous" >"$PREVIOUS"
  fi
  printf '%s\n' "$VERSION" >"$CURRENT"
  echo "Demo is healthy on $VERSION."
  exit 0
fi

echo "The new demo did not become healthy. Logs:" >&2
docker compose logs --tail 60 penny || true

if [ -n "$previous" ] && [ "$previous" != "$VERSION" ] && docker image inspect "$REPO:$previous" >/dev/null 2>&1; then
  echo "Rolling back to $previous..." >&2
  export PENNY_DEMO_IMAGE_TAG="$previous"
  docker compose up -d --remove-orphans || true
  if healthy; then
    echo "Rolled back to $previous." >&2
  else
    echo "Rollback did not become healthy either." >&2
  fi
fi
exit 1
