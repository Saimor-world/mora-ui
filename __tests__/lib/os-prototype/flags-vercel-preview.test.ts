import { isLocalPreview, isVercelPreviewHost } from '@/lib/os-prototype/flags';

describe('Beispieldaten-Vorschau auf Vercel-Preview', () => {
  const host = 'mora-ui-preview-abc-marius-projects-20aa51eb.vercel.app';
  it('nur mit Build-Flag und nur auf *.vercel.app', () => {
    expect(isVercelPreviewHost(host, {})).toBe(false);
    expect(isVercelPreviewHost(host, { SAIMOR_VERCEL_PREVIEW: '1' })).toBe(true);
    expect(isVercelPreviewHost('hq.saimor.world', { SAIMOR_VERCEL_PREVIEW: '1' })).toBe(false);
    expect(isVercelPreviewHost('evil.vercel.app.example.com', { SAIMOR_VERCEL_PREVIEW: '1' })).toBe(false);
  });
  it('lokal unverändert, Preview-Host zusätzlich', () => {
    expect(isLocalPreview('localhost', { NEXT_PUBLIC_OS_PREVIEW: 'local' })).toBe(true);
    expect(isLocalPreview('hq.saimor.world', { NEXT_PUBLIC_OS_PREVIEW: 'local' })).toBe(false);
    expect(isLocalPreview(host, { SAIMOR_VERCEL_PREVIEW: '1' })).toBe(true);
    expect(isLocalPreview('localhost', {})).toBe(false);
    expect(isLocalPreview(host, {})).toBe(false);
  });
});
