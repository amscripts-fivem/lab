#!/usr/bin/env bash
# Disposable lab instances for verification. Usage is documented in ../SKILL.md.
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
ROOT="${LAB_VERIFY_ROOT:-$(dirname "$REPO")/.lab-verify}"
EVIDENCE="${LAB_VERIFY_EVIDENCE:-$REPO/.verify/evidence}"
GAME_PORT="${LAB_VERIFY_GAME_PORT:-30140}"
DB_PORT="${LAB_VERIFY_DB_PORT:-3327}"
DEVTOOLS_PORT="${LAB_VERIFY_DEVTOOLS_PORT:-3868}"

die() { echo "lab-verify: $*" >&2; exit 1; }

usage() {
  cat <<EOF
lab-verify.sh <command> [args]

  create <id>                        clone the working tree into an isolated instance and install it
  sync <id>                          re-apply the working tree (HEAD + uncommitted + untracked) to it
  lab <id> <lab args...>             run 'bun lab <args>' inside the instance
  doctor <id>                        read-only: is this instance ours, up, and healthy?
  fixture <id>                       write the lab-verify-probe test resource into the instance
  capture <id> <run> <label> -- cmd  run cmd in the instance, save output + exit code as evidence
  mcp <id> <list | call TOOL [JSON]> drive the instance's devtools MCP over stdio
  destroy <id>                       stop the instance and delete it (evidence is kept)
  list                               list instances

instances: $ROOT
evidence:  $EVIDENCE
ports:     game $GAME_PORT, db $DB_PORT, devtools $DEVTOOLS_PORT
EOF
}

instance() {
  [ -n "${1:-}" ] || die "missing instance id"
  [[ "$1" =~ ^[a-z0-9-]+$ ]] || die "instance id must match [a-z0-9-]+"
  echo "$ROOT/$1"
}

existing() {
  local dir
  dir="$(instance "$1")"
  [ -f "$dir/lab.ts" ] && [ -f "$dir/.lab-verify" ] || die "no lab-verify instance '$1' at $dir"
  echo "$dir"
}

port_busy() { (echo >"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

sync_tree() {
  local dir="$1"
  git -C "$dir" fetch -q "$REPO" HEAD
  git -C "$dir" reset -q --hard FETCH_HEAD
  local patch
  patch="$(mktemp)"
  git -C "$REPO" diff HEAD --binary >"$patch"
  if [ -s "$patch" ]; then git -C "$dir" apply --whitespace=nowarn "$patch"; fi
  rm -f "$patch"
  (cd "$REPO" && git ls-files --others --exclude-standard -z | tar --null -T - -cf -) | tar -C "$dir" -xf -
}

env_value() { grep -E "^$1=" "$REPO/.env" 2>/dev/null | head -1 | cut -d= -f2- || true; }

cmd_create() {
  local dir
  dir="$(instance "${1:-}")"
  [ ! -e "$dir" ] || die "$dir already exists (destroy it first)"
  local key="${CFX_LICENSE_KEY:-$(env_value CFX_LICENSE_KEY)}"
  [ -n "$key" ] || die "CFX_LICENSE_KEY is not set in $REPO/.env or the environment"
  for port in "$GAME_PORT" "$DB_PORT" "$DEVTOOLS_PORT"; do
    if port_busy "$port"; then die "port $port is in use; set LAB_VERIFY_*_PORT"; fi
  done
  mkdir -p "$ROOT"
  git clone -q --no-hardlinks "$REPO" "$dir"
  touch "$dir/.lab-verify"
  printf '.lab-verify\nfixtures/\n' >>"$dir/.git/info/exclude"
  sync_tree "$dir"
  {
    echo "CFX_LICENSE_KEY=$key"
    echo "LAB_GAME_PORT=$GAME_PORT"
    echo "LAB_DB_PORT=$DB_PORT"
    echo "LAB_DEVTOOLS_PORT=$DEVTOOLS_PORT"
    local token="${GITHUB_TOKEN:-$(env_value GITHUB_TOKEN)}"
    if [ -n "$token" ]; then echo "GITHUB_TOKEN=$token"; fi
  } >"$dir/.env"
  # Reuse the main checkout's FXServer and MariaDB archives; the recipe still downloads fresh.
  if [ -d "$REPO/runtime/downloads" ]; then
    mkdir -p "$dir/runtime/downloads"
    find "$REPO/runtime/downloads" -maxdepth 1 -type f -exec cp {} "$dir/runtime/downloads/" \;
  fi
  (cd "$dir" && bun install --frozen-lockfile >/dev/null && bun lab.ts install)
  echo "lab-verify: instance ready at $dir (not started; run: lab-verify.sh lab $1 up)"
}

cmd_doctor() {
  local dir
  dir="$(existing "$1")"
  echo "instance: $dir"
  echo "commit:   $(git -C "$dir" rev-parse --short HEAD) (main checkout: $(git -C "$REPO" rev-parse --short HEAD))"
  grep -E '^LAB_(GAME|DB|DEVTOOLS)_PORT=' "$dir/.env"
  local status
  status="$(cd "$dir" && bun lab.ts status)"
  echo "$status"
  echo "$status" | grep -q '"fxserver": {' || die "FXServer is not running in this instance"
  (cd "$dir" && bun lab.ts verify)
}

cmd_fixture() {
  local dir
  dir="$(existing "$1")"
  local probe="$dir/fixtures/lab-verify-probe"
  mkdir -p "$probe"
  cat >"$probe/fxmanifest.lua" <<'EOF'
fx_version 'cerulean'
game 'gta5'
description 'lab-verify probe resource (verification scaffolding)'
server_script 'server.lua'
EOF
  cat >"$probe/server.lua" <<'EOF'
local marker = 'v1'
print(('[lab-verify-probe] started %s'):format(marker))
RegisterCommand('labprobe', function()
  print(('[lab-verify-probe] pong %s'):format(marker))
end, true)
EOF
  cygpath -m "$probe"
}

cmd_capture() {
  local dir
  dir="$(existing "$1")"
  local run="${2:-}" label="${3:-}"
  [ -n "$run" ] && [ -n "$label" ] || die "usage: capture <id> <run> <label> -- <command...>"
  shift 3
  [ "${1:-}" = "--" ] || die "usage: capture <id> <run> <label> -- <command...>"
  shift
  local out="$EVIDENCE/$run/$label.txt"
  mkdir -p "$(dirname "$out")"
  local code=0
  { echo "\$ $*"; echo "# instance: $dir"; echo "# at: $(date -u +%Y-%m-%dT%H:%M:%SZ)"; } >"$out"
  (cd "$dir" && "$@") >>"$out" 2>&1 || code=$?
  echo "# exit: $code" >>"$out"
  cat "$out"
  return "$code"
}

cmd_mcp() {
  local dir
  dir="$(existing "$1")"
  shift
  bun "$REPO/.agents/skills/verify-lab/scripts/mcp.ts" "$dir" "$@"
}

cmd_destroy() {
  local dir
  dir="$(existing "$1")"
  (cd "$dir" && bun lab.ts down) || true
  if [ -f "$dir/lab.links.json" ]; then
    for name in $(cd "$dir" && bun -e 'console.log(Object.keys(await Bun.file("lab.links.json").json()).join(" "))'); do
      (cd "$dir" && bun lab.ts unlink "$name") || true
    done
  fi
  # rmdir /s removes junctions without following them into their targets.
  cmd //c "rmdir /s /q $(cygpath -w "$dir")"
  [ ! -e "$dir" ] || die "could not delete $dir"
  echo "lab-verify: destroyed $dir (evidence kept in $EVIDENCE)"
}

cmd_list() {
  [ -d "$ROOT" ] || { echo "no instances"; return; }
  for dir in "$ROOT"/*/; do
    [ -f "$dir/.lab-verify" ] || continue
    echo "$(basename "$dir")  $dir"
  done
}

command="${1:-}"
shift || true
case "$command" in
  create) cmd_create "$@" ;;
  sync) sync_tree "$(existing "${1:-}")" && echo "lab-verify: synced (restart the instance to load cfg/bridge changes)" ;;
  lab) dir="$(existing "${1:-}")"; shift; cd "$dir" && exec bun lab.ts "$@" ;;
  doctor) cmd_doctor "${1:-}" ;;
  fixture) cmd_fixture "${1:-}" ;;
  capture) cmd_capture "$@" ;;
  mcp) cmd_mcp "$@" ;;
  destroy) cmd_destroy "${1:-}" ;;
  list) cmd_list ;;
  *) usage; [ -z "$command" ] || [ "$command" = help ] || exit 1 ;;
esac
