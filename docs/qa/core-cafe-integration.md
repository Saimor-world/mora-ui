# CORE + OS café integration gate

Status: opt-in real integration test; not yet executed. Ordinary UI CI remains
the local preview, and CORE CI independently runs PostgreSQL 15 integration.
Neither is a substitute for this gate.

## Environment

- Separate, disposable local PostgreSQL database migrated to the candidate CORE
  revision. Use the same non-superuser/NOBYPASSRLS application role as CORE CI.
- Start CORE on loopback with external mail, calendars, payment, AI and agent
  integrations disconnected. Use an isolated test tenant/session; no real user
  credential, production backup, production URL or production network.
- Seed a synthetic HQ-compatible owner session and a separate demo company:
  company ID starting with `e2e-cafe-`, name starting with `E2E Café `,
  `is_demo=true`, base till 184200 cents, no events/processes/ledger entries.
- Four actual company departments, distinct IDs starting with `e2e-cafe-`:
  Service/Gastraum, Küche/Backstube, Theke, Verwaltung. Each must be
  identifiable by the corresponding room title in OS. Never reuse an existing
  customer or public demo.
- Build/start OS with `NEXT_PUBLIC_OS_PROTOTYPE=1`,
  `NEXT_PUBLIC_OS_PREVIEW` unset and `SAIMOR_CORE_URL` set to the same loopback
  CORE. Do not start the synthetic preview. Login normally to the test owner
  session and save Playwright storage state outside the repository. Never
  commit the storage state. The browser test requires a legitimate session;
  it installs no fake profile, API mock or auth override.

## One-command paired acceptance

On a dedicated Linux test machine with both clean checkouts, installed CORE
Python and OS npm dependencies, installed Playwright Chromium, and a local
Docker socket with the postgres:15-alpine image already present:

```sh
SAIMOR_RUN_DISPOSABLE_CAFE=yes bash scripts/verify-paired-cafe.sh /path/to/core /path/to/private-evidence-parent
```

The script refuses environment files, dirty checkouts, and occupied ports,
uses newly generated disposable database credentials, binds services to
loopback and forces a local Docker socket. It does not configure GitHub
credentials or deploy. For network isolation, run in a dedicated machine
with external egress blocked after dependencies are installed. Set
`CORE_PYTHON` if the CORE virtual environment is not at .venv/bin/python.
The evidence directory contains commit SHAs, logs, screenshots if successful
and exit code; the short-lived credential file and the temporary database
container are removed on exit. Keep logs private. This runner has not yet
been executed against the paired candidate checkouts.

## Automated fixture (manual setup alternative)

CORE now supplies `scripts/provision_cafe_browser_fixture.py`. Use a fresh,
Alembic-migrated PostgreSQL database named exactly `saimor_cafe_e2e` with a
non-superuser/NOBYPASSRLS application role. Both services must be isolated;
do not load a production environment file. Set `DATABASE_URL` to that local
database and `USE_POSTGRES=true`, `ENVIRONMENT=test`, `SAIMOR_ENV=test`.
From the CORE checkout, using its installed Python environment:

```sh
export SAIMOR_CAFE_FIXTURE=disposable-local-only
export PYTHONPATH=core
python scripts/provision_cafe_browser_fixture.py --tag run1 --output /tmp/cafe-fixture-run1
```

The output directory must not exist. The script generates a one-hour test
session and writes private files (mode 0600) without printing credentials.
Start CORE against the same disposable database; build and start OS with
local CORE URL and no local-preview flag. From the OS checkout:

```sh
node scripts/run-core-cafe-integration.mjs /tmp/cafe-fixture-run1
```

This consumes the generated IDs and local session file without manual copying.
Use localhost as the OS host because the generated cookie is scoped to it.
Destroy the isolated database and private fixture directory after the run;
never upload or commit the session file.

CORE CI checks fixture provisioning and authenticates the synthetic owner
using the actual API. It does not yet execute the OS browser gate.

## Execute manually (alternative)

With the two isolated servers running, for example:

```sh
export BASE_URL=http://localhost:3000
export SAIMOR_E2E_CORE_URL=http://127.0.0.1:8081
export SAIMOR_E2E_CORE_CAFE=1
export SAIMOR_E2E_DEMO_COMPANY_ID=e2e-cafe-run1
export SAIMOR_E2E_DEMO_COMPANY_NAME='E2E Café run1'
export SAIMOR_E2E_STORAGE_STATE=/tmp/local-cafe-auth.json
export SAIMOR_E2E_CAFE_DEPARTMENTS='{"service":"e2e-cafe-service-run1","kueche":"e2e-cafe-kueche-run1","theke":"e2e-cafe-theke-run1","verwaltung":"e2e-cafe-verwaltung-run1"}'
npx playwright test e2e/core-cafe.integration.spec.ts --project=chromium --retries=0
```

All names/IDs above are examples and must match the isolated seed. Start with
a new fixture for each run. Do not retry on a partially completed fixture.
The test refuses non-loopback URLs, an unconfirmed demo company, mismatched
direct/proxied state, nonempty starting state and operational writes outside
the explicit demo company. These checks complement server authorization; they
are not substitutes for network isolation.

## Release evidence

- Same-origin Next proxy -> real CORE HTTP endpoint -> migrated database.
- UI actions in four distinct departments, authoritative readback at every step.
- One persisted settlement, exactly four events, version 5, total 198400 cents.
- Re-read after browser reload; capture four screenshots.
- Record both tested commit SHAs, run output and screenshots. Test failures are
  release blockers; do not hide them by falling back to local preview.

Open: running the gate on the paired candidates, backup/restore rehearsal,
then separately approved pilot release.
