#!/usr/bin/env bash
# Run a paired OS + CORE acceptance test in disposable local services.
# Linux runner; dependencies, Chromium and postgres:15-alpine must already exist.
set -Eeuo pipefail

if [[ ${SAIMOR_RUN_DISPOSABLE_CAFE:-} != yes || $# != 2 ]]; then
  echo 'Usage: SAIMOR_RUN_DISPOSABLE_CAFE=yes scripts/verify-paired-cafe.sh /path/to/core /path/to/private-evidence-parent' >&2
  exit 2
fi
os_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
core_dir="$(cd "$1" && pwd)"
evidence_parent="$(cd "$2" && pwd)"
[[ "$os_dir" != "$core_dir" ]] || exit 2
for checkout in "$os_dir" "$core_dir"; do
  git -C "$checkout" rev-parse --is-inside-work-tree >/dev/null
  if [[ -n "$(git -C "$checkout" status --porcelain --untracked-files=normal)" ]]; then
    echo "Use a clean dedicated checkout: $checkout" >&2
    exit 2
  fi
  for directory in "$checkout" "$checkout/core"; do
    for filename in .env .env.local .env.production .env.production.local .env.development .env.development.local .env.test .env.test.local; do
      if [[ -e "$directory/$filename" ]]; then
        echo "Refusing checkout containing environment file: $directory/$filename" >&2
        exit 2
      fi
    done
  done
done
core_python="${CORE_PYTHON:-$core_dir/.venv/bin/python}"
[[ -x "$core_python" && -d "$os_dir/node_modules" ]] || { echo 'Install CORE and OS dependencies first.' >&2; exit 2; }
for executable in docker node npm curl openssl setsid; do command -v "$executable" >/dev/null; done
# Force the local daemon, never a remote DOCKER_HOST or context.
docker_local=(docker --host unix:///var/run/docker.sock)
"${docker_local[@]}" image inspect postgres:15-alpine >/dev/null
"$core_python" - <<'PY'
import socket
for port in (55435, 8081, 3000):
    with socket.socket() as sock:
        try:
            sock.bind(("127.0.0.1", port))
        except OSError:
            raise SystemExit(f"Port {port} is already in use; no existing services will be stopped")
PY

umask 077
tag="qa-$(date -u +%Y%m%d%H%M%S)-$$"
run="$(mktemp -d "$evidence_parent/cafe-XXXXXXXX")"
container="saimor-cafe-$tag"
mkdir -p "$run/home" "$run/data/logs"
core_pid=''
os_pid=''
container_created=0
phase='initialize disposable PostgreSQL'
cleanup() {
  local status=$?
  trap - EXIT INT TERM
  if [[ -n "$os_pid" ]]; then kill -- "-$os_pid" 2>/dev/null || true; fi
  if [[ -n "$core_pid" ]]; then kill -- "-$core_pid" 2>/dev/null || true; fi
  if [[ "$container_created" == 1 ]]; then "${docker_local[@]}" rm -f "$container" >/dev/null 2>&1 || true; fi
  rm -f "$run/fixture/storage-state.json"
  printf '%s\n' "$status" > "$run/exit-code"
  echo "Paired test exit=$status; phase=$phase; private evidence: $run"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
git -C "$core_dir" rev-parse HEAD > "$run/core-sha"
git -C "$os_dir" rev-parse HEAD > "$run/os-sha"

admin_pw="$(openssl rand -hex 24)"
app_pw="$(openssl rand -hex 24)"
jwt="$(openssl rand -hex 32)"
"${docker_local[@]}" run --pull=never -d --name "$container" --label saimor.qa=disposable-cafe \
  -e "POSTGRES_USER=ci_admin" -e "POSTGRES_PASSWORD=$admin_pw" -e POSTGRES_DB=postgres \
  -p 127.0.0.1:55435:5432 postgres:15-alpine > /dev/null
container_created=1
phase='wait for authenticated PostgreSQL TCP readiness'
# The image entrypoint starts a temporary Unix-socket-only server during initdb.
# Wait for the final TCP server AND a successful authenticated query, not that socket.
admin_psql=("${docker_local[@]}" exec -i -e "PGPASSWORD=$admin_pw" -e PGCONNECT_TIMEOUT=2 "$container" psql -X -w -h 127.0.0.1 -U ci_admin -d postgres)
db_ready=0
for i in {1..60}; do
  if "${admin_psql[@]}" -Atqc 'SELECT 1' > "$run/postgres-ready.log" 2>&1; then
    db_ready=1
    break
  fi
  sleep 1
done
if [[ "$db_ready" != 1 ]]; then
  echo 'Disposable PostgreSQL did not reach authenticated TCP readiness.' >&2
  exit 1
fi
phase='create disposable database and restricted application role'
# Keep SQL diagnostics (which can include synthetic credentials) private.
"${admin_psql[@]}" -v ON_ERROR_STOP=1 > "$run/postgres-setup.log" 2>&1 <<SQL
CREATE ROLE cafe_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB PASSWORD '$app_pw';
CREATE DATABASE saimor_cafe_e2e OWNER cafe_app;
SQL

db="postgresql://cafe_app:$app_pw@127.0.0.1:55435/saimor_cafe_e2e"
core_env=(env -i "PATH=$PATH" "HOME=$run/home" "DATA_DIR=$run/data" "ENVIRONMENT=test" "SAIMOR_ENV=test" "USE_POSTGRES=true" "DATABASE_URL=$db" "SAIMOR_ALEMBIC_DATABASE_URL=$db" "MORA_JWT_SECRET=$jwt" "PYTHONPATH=$core_dir/core" "SOURCE_SYNC_IMMEDIATE=false" "QUERY_TELEMETRY_PERSIST_PATH=" "SAIMOR_CAFE_FIXTURE=disposable-local-only")
phase="migrate disposable database"
(
  cd "$core_dir"
  "${core_env[@]}" "$core_python" -m alembic -c alembic.ini upgrade head
) > "$run/provision.log" 2>&1
phase="provision disposable fixture"
(
  cd "$core_dir"
  "${core_env[@]}" "$core_python" scripts/provision_cafe_browser_fixture.py --tag "$tag" --output "$run/fixture"
) >> "$run/provision.log" 2>&1
phase="start isolated CORE"
(
  cd "$core_dir"
  exec setsid "${core_env[@]}" "$core_python" -m uvicorn app:app --app-dir core --host 127.0.0.1 --port 8081
) > "$run/core.log" 2>&1 &
core_pid=$!
wait_for() {
  local url="$1"
  local pid="$2"
  for i in {1..120}; do
    if curl --noproxy '*' -fsS --max-time 2 "$url" >/dev/null 2>&1; then return; fi
    kill -0 "$pid" 2>/dev/null || return 1
    sleep 1
  done
  return 1
}
wait_for http://127.0.0.1:8081/v1/health "$core_pid"
# Fresh environment; no production provider keys or remote proxy fallback.
browser_cache="${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}"
os_env=(env -i "PATH=$PATH" "HOME=$run/home" "CI=true" "NEXT_TELEMETRY_DISABLED=1" "NEXT_PUBLIC_OS_PROTOTYPE=1" "NEXT_PUBLIC_OS_PREVIEW=" "SAIMOR_CORE_URL=http://127.0.0.1:8081" "NEXT_PUBLIC_SAIMOR_CORE_URL=http://127.0.0.1:8081" "NEXT_PUBLIC_CORE_API_URL=http://127.0.0.1:8081" "NEXT_PUBLIC_MORA_AGENT_URL=http://127.0.0.1:9" "PLAYWRIGHT_BROWSERS_PATH=$browser_cache")
phase="build isolated OS"
(
  cd "$os_dir"
  "${os_env[@]}" npm run build
) > "$run/os-build.log" 2>&1
phase="start isolated OS"
(
  cd "$os_dir"
  exec setsid "${os_env[@]}" npm start -- --hostname 127.0.0.1
) > "$run/os.log" 2>&1 &
os_pid=$!
wait_for http://localhost:3000/os "$os_pid"
phase="browser acceptance"
test_status=0
(
  cd "$os_dir"
  "${os_env[@]}" node scripts/run-core-cafe-integration.mjs "$run/fixture"
) 2>&1 | tee "$run/browser-test.log" || test_status=$?
# Copy only screenshots, not Playwright traces, storage state or network dumps.
if [[ -d "$os_dir/test-results" ]]; then
  mkdir -p "$run/screenshots"
  while IFS= read -r -d '' screenshot; do
    cp "$screenshot" "$run/screenshots/$(basename "$screenshot")"
  done < <(find "$os_dir/test-results" -name '*-core.png' -type f -print0)
fi

exit "$test_status"
