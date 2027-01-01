#!/usr/bin/env bash
# Start the backend in one of three modes.
#   api    — FastAPI only
#   worker — ARQ worker only
#   all    — API + worker in one container (free-tier demo hosting).
#            If either process exits, the container exits so the platform restarts it.
#
# The API runs behind the host's load balancer, so request.client.host is the
# balancer, not the visitor. Trusting X-Forwarded-For lets the per-IP daily
# limit count each visitor separately (issue #69). Set FORWARDED_ALLOW_IPS to
# the balancer's address range if the host publishes one.
set -euo pipefail

MODE="${1:-api}"
PORT="${PORT:-8000}"
FORWARDED_ALLOW_IPS="${FORWARDED_ALLOW_IPS:-*}"

run_api() {
  uvicorn backend.api.main:app --host 0.0.0.0 --port "$PORT" \
    --proxy-headers --forwarded-allow-ips "$FORWARDED_ALLOW_IPS"
}

run_worker() {
  arq backend.queue.worker.WorkerSettings
}

case "$MODE" in
  api)
    exec uvicorn backend.api.main:app --host 0.0.0.0 --port "$PORT" \
      --proxy-headers --forwarded-allow-ips "$FORWARDED_ALLOW_IPS"
    ;;
  worker)
    exec arq backend.queue.worker.WorkerSettings
    ;;
  all)
    # Free-tier hosts have no pre-deploy hook, so migrate here. Idempotent
    # (a no-op when the DB is current); set -e stops the container if it fails.
    alembic upgrade head
    run_worker &
    WORKER_PID=$!
    run_api &
    API_PID=$!
    trap 'kill -TERM "$WORKER_PID" "$API_PID" 2>/dev/null' TERM INT
    # Exit as soon as either process stops.
    set +e
    wait -n "$WORKER_PID" "$API_PID"
    STATUS=$?
    kill -TERM "$WORKER_PID" "$API_PID" 2>/dev/null
    exit "$STATUS"
    ;;
  *)
    echo "usage: start.sh api|worker|all" >&2
    exit 2
    ;;
esac
