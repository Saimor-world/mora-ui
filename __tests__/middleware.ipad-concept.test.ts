/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';

jest.mock('@/lib/api/coreReachability', () => ({ fetchCoreUpstream: jest.fn() }));
jest.mock('next-auth/jwt', () => ({ getToken: jest.fn().mockResolvedValue(null) }));

import { middleware } from '@/middleware';

const ORIGINAL_ENV = { ...process.env };
const req = (host: string, path = '/os-ipad/index.html') => new NextRequest(`https://${host}${path}`);

describe('middleware: iPad-Konzept nur auf Vercel-Previews', () => {
  afterEach(() => { process.env = { ...ORIGINAL_ENV }; });

  it('lässt /os-ipad/ auf einem Preview-Deployment durch', async () => {
    process.env.VERCEL_ENV = 'preview';
    expect((await middleware(req('mora-ui-preview-abc123-team.vercel.app'))).status).toBe(200);
  });

  it('sperrt /os-ipad/ in Production, auch auf vercel.app-Hosts', async () => {
    process.env.VERCEL_ENV = 'production';
    expect((await middleware(req('hq.saimor.world'))).status).toBe(307);
    expect((await middleware(req('mora-ui-preview-git-x-team.vercel.app'))).status).toBe(307);
  });

  it('sperrt /os-ipad/ ohne Vercel-Umgebung auf eigenen Domains', async () => {
    delete process.env.VERCEL_ENV;
    delete process.env.NEXT_PUBLIC_VERCEL_ENV;
    expect((await middleware(req('hq.saimor.world'))).status).toBe(307);
    expect((await middleware(req('localhost:3000'))).status).toBe(307);
  });

  it('öffnet keine anderen Pfade auf Previews', async () => {
    process.env.VERCEL_ENV = 'preview';
    expect((await middleware(req('mora-ui-preview-abc123-team.vercel.app', '/os'))).status).toBe(307);
  });
});
