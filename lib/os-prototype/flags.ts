/**
 * OS prototype flags.
 *
 * NEXT_PUBLIC_OS_PROTOTYPE=1   → the /os route renders the new shell (otherwise a quiet "not enabled" page).
 * NEXT_PUBLIC_OS_PREVIEW=local → local preview mode: /os may be opened WITHOUT a CORE session, but only when
 *                                the page is served from localhost/127.0.0.1. Never set this for a deploy.
 * NEXT_PUBLIC_OS_FLAGS=a,b     → optional feature flags for manifests (e.g. "atmosphere-universe").
 *
 * The values are inlined at build time, so a production image built without them
 * cannot enable the prototype or the preview mode at runtime.
 *
 * SAIMOR_VERCEL_PREVIEW=1 (set by next.config.js only when Vercel builds a *preview* deployment)
 *                              → the same sample-data preview also on that deployment's *.vercel.app host.
 *                                Those deployments sit behind Vercel Authentication; production never gets the flag.
 */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function isOsPrototypeEnabled(env: Record<string, string | undefined> = readEnv()): boolean {
  return env.NEXT_PUBLIC_OS_PROTOTYPE === '1' || env.NEXT_PUBLIC_OS_PREVIEW === 'local';
}

export function isLocalHostname(hostname: string | null | undefined): boolean {
  return Boolean(hostname && LOCAL_HOSTS.has(hostname));
}

/** Host of a protected Vercel preview build (flag inlined at build time, host must be *.vercel.app). */
export function isVercelPreviewHost(hostname: string | null | undefined, env: Record<string, string | undefined> = readEnv()): boolean {
  return env.SAIMOR_VERCEL_PREVIEW === '1' && Boolean(hostname && /^[a-z0-9-]+\.vercel\.app$/i.test(hostname));
}

/** Where the sample-data preview may run: localhost, or a protected Vercel preview build. */
export function isSamplePreviewHost(hostname: string | null | undefined, env: Record<string, string | undefined> = readEnv()): boolean {
  return isLocalHostname(hostname) || isVercelPreviewHost(hostname, env);
}

/** Local preview is only ever active on localhost AND when explicitly requested at build time. */
export function isLocalPreview(hostname?: string | null, env: Record<string, string | undefined> = readEnv()): boolean {
  const host = hostname ?? (typeof window !== 'undefined' ? window.location.hostname : null);
  if (env.NEXT_PUBLIC_OS_PREVIEW === 'local') return isSamplePreviewHost(host, env);
  return isVercelPreviewHost(host, env);
}

export function enabledFeatureFlags(env: Record<string, string | undefined> = readEnv()): Set<string> {
  return new Set((env.NEXT_PUBLIC_OS_FLAGS || '').split(',').map((f) => f.trim()).filter(Boolean));
}

function readEnv(): Record<string, string | undefined> {
  // Literal references so Next.js inlines them into the client bundle.
  return {
    NEXT_PUBLIC_OS_PROTOTYPE: process.env.NEXT_PUBLIC_OS_PROTOTYPE ?? '1',
    NEXT_PUBLIC_OS_PREVIEW: process.env.NEXT_PUBLIC_OS_PREVIEW,
    NEXT_PUBLIC_OS_FLAGS: process.env.NEXT_PUBLIC_OS_FLAGS,
    SAIMOR_VERCEL_PREVIEW: process.env.SAIMOR_VERCEL_PREVIEW,
  };
}
