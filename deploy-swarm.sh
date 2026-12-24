#!/bin/bash

set -e

echo "🚀 Starting high-availability deployment with Docker Swarm..."

echo "📥 Pulling latest code..."
git pull

# One tag per commit: Swarm only replaces a container when the image name changes,
# and a rollback then really returns to the previous version
export TAG=$(git rev-parse --short HEAD)

echo "🔨 Building new images..."
docker compose build --pull

# Docker swarm env_file doesn't work: https://blog.justanotheruptime.com/posts/2025_09_25_env_file_and_docker_swarm/
echo "� Loading environment variables from .env..."
set -a
source .env
set +a
echo "✓ Environment variables loaded"

echo "�🔄 Deploying stack with rolling updates..."
docker stack deploy --resolve-image never -c docker-compose.yml sock-graveyard

# Swarm doesn't notice that a mounted config file changed
docker service update --force --quiet sock-graveyard_nginx

# The backend runs the database migrations itself, before it starts

echo "⏳ Waiting for services to stabilize..."
sleep 15

echo "📊 Service status:"
docker service ls

echo ""
echo "🔍 Detailed status:"
docker service ps sock-graveyard_backend --no-trunc | head -5
docker service ps sock-graveyard_frontend --no-trunc | head -5
docker service ps sock-graveyard_nginx --no-trunc | head -3

echo ""
echo "🔍 Checking for failed services..."

# Check if any services have failed tasks
FAILED_BACKEND=$(docker service ps sock-graveyard_backend --filter "desired-state=running" --format "{{.CurrentState}}" | grep -c "Failed" || true)
FAILED_FRONTEND=$(docker service ps sock-graveyard_frontend --filter "desired-state=running" --format "{{.CurrentState}}" | grep -c "Failed" || true)
FAILED_NGINX=$(docker service ps sock-graveyard_nginx --filter "desired-state=running" --format "{{.CurrentState}}" | grep -c "Failed" || true)

HAS_FAILURES=false

if [ "$FAILED_BACKEND" -gt 0 ]; then
  echo "❌ Backend service has failed tasks!"
  echo "Recent backend logs:"
  docker service logs sock-graveyard_backend --tail 30
  HAS_FAILURES=true
fi

if [ "$FAILED_FRONTEND" -gt 0 ]; then
  echo "❌ Frontend service has failed tasks!"
  echo "Recent frontend logs:"
  docker service logs sock-graveyard_frontend --tail 30
  HAS_FAILURES=true
fi

if [ "$FAILED_NGINX" -gt 0 ]; then
  echo "❌ Nginx service has failed tasks!"
  echo "Recent nginx logs:"
  docker service logs sock-graveyard_nginx --tail 30
  HAS_FAILURES=true
fi

echo ""
if [ "$HAS_FAILURES" = true ]; then
  echo "❌ Deployment completed with failures!"
  echo "Please check the logs above for error details."
  exit 1
else
  echo "✅ Deployment complete!"
  echo "Site available at: https://socks.arnodece.com"
fi
