#!/usr/bin/env node
// Run the opt-in Playwright gate using the private output of CORE's fixture provisioner.
import { readFileSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';

if (process.argv.length !== 3) {
  console.error('Usage: node scripts/run-core-cafe-integration.mjs /path/to/private/cafe-fixture');
  process.exit(2);
}
const directory = resolve(process.argv[2]);
const authFile = join(directory, 'storage-state.json');
const fixture = JSON.parse(readFileSync(join(directory, 'fixture.json'), 'utf8'));
if (process.platform !== 'win32' && (statSync(authFile).mode & 0o077) !== 0) {
  throw new Error('Test session file must not be readable by other users.');
}
if (!/^e2e-cafe-[a-z0-9-]+$/.test(fixture.company_id) || !/^E2E Café /.test(fixture.company_name)) {
  throw new Error('Not a disposable café fixture.');
}
const base = new URL(process.env.BASE_URL || 'http://localhost:3000');
const core = new URL(process.env.SAIMOR_E2E_CORE_URL || 'http://127.0.0.1:8081');
if ([base, core].some(url => url.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(url.hostname))) {
  throw new Error('Only local loopback services are permitted.');
}
if (base.hostname !== 'localhost') throw new Error('Fixture session cookie is scoped to localhost.');
const result = spawnSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', [
  'playwright', 'test', 'e2e/core-cafe.integration.spec.ts', '--project=chromium', '--retries=0',
], {
  stdio: 'inherit',
  env: {
    ...process.env,
    BASE_URL: base.origin,
    SAIMOR_E2E_CORE_URL: core.origin,
    SAIMOR_E2E_CORE_CAFE: '1',
    SAIMOR_E2E_DEMO_COMPANY_ID: fixture.company_id,
    SAIMOR_E2E_DEMO_COMPANY_NAME: fixture.company_name,
    SAIMOR_E2E_STORAGE_STATE: authFile,
    SAIMOR_E2E_CAFE_DEPARTMENTS: JSON.stringify(fixture.departments),
  },
});
process.exit(result.status ?? 1);
