/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';

jest.mock('@/lib/api/coreReachability', () => ({ fetchCoreUpstream: jest.fn() }));
jest.mock('next-auth/jwt', () => ({ getToken: jest.fn().mockResolvedValue(null) }));

import { middleware } from '@/middleware';

const ORIGINAL_ENV = { ...process.env };
const req = (host: string, path = '/os') => new NextRequest(`https://${host}${path}`);
const PREVIEW = 'mora-ui-preview-abc123-marius-projects-20aa51eb.vercel.app';

describe('middleware: /os auf geschützter Vercel-Preview', () => {
  afterEach(() => { process.env = { ...ORIGINAL_ENV }; });

  it('ohne Preview-Build-Flag bleibt /os hinter dem Login', async () => {
    delete process.env.SAIMOR_VERCEL_PREVIEW;
    expect((await middleware(req(PREVIEW))).status).toBe(307);
  });

  it('Preview-Build: nur /os, nur *.vercel.app, nie production', async () => {
    process.env.SAIMOR_VERCEL_PREVIEW = '1';
    process.env.VERCEL_ENV = 'preview';
    expect((await middleware(req(PREVIEW))).status).toBe(200);
    expect((await middleware(req('hq.saimor.world'))).status).toBe(307);
    expect((await middleware(req(PREVIEW, '/home/settings'))).status).toBe(307);
    const api = (await middleware(req(PREVIEW, '/api/core/v1/x'))).status;
    delete process.env.SAIMOR_VERCEL_PREVIEW;
    expect((await middleware(req(PREVIEW, '/api/core/v1/x'))).status).toBe(api); // API-Verhalten unverändert
    process.env.SAIMOR_VERCEL_PREVIEW = '1';
    process.env.VERCEL_ENV = 'production';
    expect((await middleware(req(PREVIEW))).status).toBe(307);
  });
});
