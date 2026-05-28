#!/bin/bash
set -euo pipefail

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
  echo -e "${RED}Error: Docker is not running or not installed. Start Docker and try again.${NC}"
  exit 1
fi

# Copy .env.example to .env if .env does not exist
if [ ! -f .env ]; then
  if [ -f .env.example ]; then
    cp .env.example .env
    echo -e "${GREEN}✓ Created .env from .env.example${NC}"
  else
    echo -e "${RED}Error: .env.example not found. Cannot proceed without environment configuration.${NC}"
    exit 1
  fi
fi

echo "Building and starting containers..."
docker-compose up --build -d

echo "Waiting for services to become healthy (timeout 120s)..."

TIMEOUT=120
INTERVAL=5
ELAPSED=0

while true; do
  # Check health of both services
  BACKEND_HEALTH=$(docker inspect planvital-backend --format '{{.State.Health.Status}}' 2>/dev/null || echo "unknown")
  FRONTEND_HEALTH=$(docker inspect planvital-frontend --format '{{.State.Health.Status}}' 2>/dev/null || echo "unknown")

  if [ "$BACKEND_HEALTH" = "healthy" ] && [ "$FRONTEND_HEALTH" = "healthy" ]; then
    echo -e "${GREEN}✅ App ready at http://localhost:80${NC}"
    exit 0
  fi

  if [ "$ELAPSED" -ge "$TIMEOUT" ]; then
    echo -e "${RED}❌ Timeout after ${TIMEOUT}s. Services did not become healthy.${NC}"
    echo "Backend health: $BACKEND_HEALTH"
    echo "Frontend health: $FRONTEND_HEALTH"
    echo "Check logs with: docker-compose logs"
    exit 1
  fi

  echo "  ... waiting (${ELAPSED}s elapsed)"
  sleep $INTERVAL
  ELAPSED=$((ELAPSED + INTERVAL))
done
