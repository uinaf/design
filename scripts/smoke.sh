#!/usr/bin/env bash
set -euo pipefail

port="${SMOKE_PORT:-8788}"
timeout_seconds="${SMOKE_TIMEOUT:-90}"
artifacts="${SMOKE_ARTIFACTS:-.smoke}"

cd "$(dirname "${BASH_SOURCE[0]}")/.."
mkdir -p "$artifacts"
server_log="$artifacts/dev-$port.log"
client_log="$artifacts/smoke-guide-$port.log"

probe() { curl -sf --connect-timeout "$1" --max-time "$1" -o /dev/null "http://127.0.0.1:$port/"; }
port_bound() { (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; }
deadline=$(($(date +%s) + timeout_seconds))
budget() {
  local left=$((deadline - $(date +%s)))
  [ "$left" -lt 1 ] && left=1
  [ "$left" -gt 5 ] && left=5
  echo "$left"
}

if probe "$(budget)" 2>/dev/null; then
  echo "smoke: something already serves port $port." >&2
  echo "       Stop it, or set SMOKE_PORT to a free port." >&2
  exit 1
fi

server_pid=""
client_pid=""
interrupted=""

# SAFETY: alchemy dev spawns workerd children; signal the process group with TERM then KILL so none escape.
stop_group() {
  local pid="$1" signal="${2:-TERM}"
  kill "-$signal" -- "-$pid" 2>/dev/null || kill "-$signal" "$pid" 2>/dev/null || true
}

cleanup() {
  local status=$?
  [ -n "$server_pid" ] || return "$status"
  stop_group "$server_pid" TERM
  for _ in 1 2 3 4 5; do
    kill -0 -- "-$server_pid" 2>/dev/null || break
    sleep 1
  done
  stop_group "$server_pid" KILL
  wait "$server_pid" 2>/dev/null || true
  # SAFETY: EXIT traps preserve the pre-trap status, so exit 1 explicitly if a listener escaped teardown.
  if port_bound; then
    echo "smoke: port $port is still bound after teardown; the worker escaped its process group." >&2
    exit 1
  fi
  return "$status"
}
# SAFETY: bash defers traps during foreground commands, so run the client in the background and kill it on signal.
on_signal() {
  interrupted=1
  [ -n "$client_pid" ] && kill "$client_pid" 2>/dev/null
  return 0
}
trap cleanup EXIT
trap on_signal INT TERM

set -m
DEV_PORT="$port" DO_NOT_TRACK=1 pnpm exec alchemy dev --no-input >"$server_log" 2>&1 &
server_pid=$!
set +m

fail_with_log() {
  echo "smoke: $1" >&2
  echo "       last lines of $server_log:" >&2
  tail -20 "$server_log" >&2
  exit 1
}

ready=""
while :; do
  [ -n "$interrupted" ] && {
    echo "smoke: interrupted during boot" >&2
    exit 130
  }
  kill -0 "$server_pid" 2>/dev/null || fail_with_log "alchemy dev exited during boot."
  [ $((deadline - $(date +%s))) -gt 0 ] || break
  if probe "$(budget)"; then
    ready=1
    break
  fi
  [ $((deadline - $(date +%s))) -gt 0 ] || break
  sleep 1
done
[ -n "$ready" ] || fail_with_log "no answer on http://127.0.0.1:$port after ${timeout_seconds}s."

set +e
node scripts/smoke-guide.ts "http://127.0.0.1:$port" >"$client_log" 2>&1 &
client_pid=$!
# SAFETY: close the window where a signal arrived before client_pid was assigned.
[ -n "$interrupted" ] && kill "$client_pid" 2>/dev/null
wait "$client_pid"
status=$?
set -e
cat "$client_log"

if [ -n "$interrupted" ]; then
  echo "smoke: interrupted" >&2
  exit 130
fi
exit "$status"
