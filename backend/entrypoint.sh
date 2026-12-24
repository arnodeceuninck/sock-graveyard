#!/bin/bash

set -e

if [ "$(id -u)" = "0" ]; then
  # Volumes from before this image ran as "app" still belong to root
  find /app/uploads ! -user app -exec chown app:app {} +
  exec setpriv --reuid=app --regid=app --init-groups --no-new-privs "$0" "$@"
fi

export HOME=/tmp

echo "Waiting for database to be ready..."
until PGPASSWORD=$POSTGRES_PASSWORD psql -h "postgres" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c '\q' >/dev/null 2>&1; do
  echo "PostgreSQL is unavailable - sleeping"
  sleep 2
done

echo "Running database migrations..."
alembic upgrade head

# The app writes its own request log. Uvicorn's would include the tokens in image URLs.
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --no-access-log --no-server-header
