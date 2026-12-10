// lib/api/http.ts
// Base HTTP infrastructure extracted from coreClient.ts.
// All domain modules import from here, not from coreClient.ts directly.

import type { OperationalState } from '@/lib/types/session';
import { buendele } from './anfrageBuendelung';
import { isLocalPreview } from '@/lib/os-prototype/flags';
export type { OperationalState };

/**
 * Core API base URL resolution.
 *
 * ONE API path: the browser ALWAYS talks to the same-origin proxy `/api/core`
 * (app/api/core/[...slug]/route.ts). That proxy forwards the HttpOnly session
 * cookie as a Bearer token and reaches CORE over the internal Docker network.
 * Direct browser calls to https://api.saimor.world are never made: they fail
 * CORS on hq.saimor.world and cannot carry the HttpOnly session (401).
 * Server-side code may still use an absolute URL from the environment.
 */
export function getCoreBaseUrl(): string {
    if (typeof window !== 'undefined') return '/api/core';

    const raw = (process.env.SAIMOR_CORE_URL || process.env.NEXT_PUBLIC_SAIMOR_CORE_URL || process.env.NEXT_PUBLIC_CORE_API_URL || '').trim();
    let base = raw.replace(/\/+$/, '');
    if (base.toLowerCase().endsWith('/v1')) base = base.slice(0, -3);
    return base.length > 0 ? base : '/api/core';
}

export const AUTH_COOKIE = "mora_auth_token";

export function isLocalhost(): boolean {
    if (typeof window === 'undefined') return false;
    const h = window.location.hostname;
    return h === 'localhost' || h === '127.0.0.1' || h === '::1';
}

export function isLocalDemoFallback(): boolean {
    if (!isLocalhost() || process.env.NODE_ENV === 'test') return false;
    if (readCookie(AUTH_COOKIE) === 'local_demo_fallback') return true;
    if (readCookie('mora_session') === 'local_demo_fallback') return true;
    if (typeof window !== 'undefined') {
        try {
            if (window.localStorage.getItem('saimor_dev_token') === 'local_demo_fallback') return true;
            if (window.localStorage.getItem('last_company_id') === 'company-local-demo') return true;
        } catch {
            // ignore storage errors
        }
    }
    return false;
}

export class CoreError extends Error {
    status: number;
    details?: any;
    constructor(message: string, status: number, details?: any) {
        super(message);
        this.status = status;
        this.details = details;
        this.name = 'CoreError';
    }
}

type CoreRequestOptions = {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: any;
    skipAuth?: boolean;
    isOptional?: boolean; // If true, non-auth failures may return null for optional/background reads.
    throwAuthErrors?: boolean; // Opt-in: preserve 401/403 as CoreError instead of collapsing them to null.
    preserveEnvelope?: boolean; // Opt-in for callers that need v3 receipt/meta alongside data.
    dedupeScope?: string; // Explicit identity/cache epoch for personal-source reads.
    headers?: Record<string, string>;
    /** Abbruch nach n ms (z. B. Sitzungsprüfung). Ein Timeout gilt wie ein Netzfehler: null. */
    timeoutMs?: number;
};

export function readCookie(name: string): string | null {
    if (typeof document === 'undefined') return null;
    const value = document.cookie.split('; ').find(row => row.startsWith(`${name}=`));
    if (!value) return null;
    const [, raw] = value.split('=');
    try {
        return decodeURIComponent(raw);
    } catch {
        return raw;
    }
}

export function isForwardableCoreToken(token: string | null | undefined): token is string {
    const value = token?.trim();
    if (!value || value === 'undefined' || value === 'null') return false;
    if (value.startsWith('sess_') || value.startsWith('sk_')) return true;
    const parts = value.split('.');
    return parts.length === 3 && parts.every(Boolean);
}

function clearCoreAuthToken(name: string): void {
    if (typeof window === 'undefined') return;
    document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT; SameSite=Lax`;
}

export function isTokenExpired(token: string): boolean {
    const value = token.trim();
    if (!isForwardableCoreToken(value)) return true;
    // Opaque session/API tokens are server-side credentials; CORE validates TTL.
    if (value.startsWith('sess_') || value.startsWith('sk_')) return false;
    try {
        const payload = JSON.parse(atob(value.split('.')[1]));
        const exp = payload.exp * 1000; // Convert to milliseconds
        return Date.now() >= exp;
    } catch {
        return true; // If we can't parse as JWT, assume expired
    }
}

export async function coreRequest(path: string, options: CoreRequestOptions = {}): Promise<any> {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(options.headers || {})
    };

    if (!options.skipAuth) {
        const authToken = readCookie(AUTH_COOKIE);
        const sessionToken = readCookie('mora_session');
        const devToken = isLocalhost()
            ? (typeof window !== 'undefined' ? localStorage.getItem('saimor_dev_token') : null)
            : null;

        const isLocalFallback = (v: string | null | undefined) => isLocalhost() && v === 'local_demo_fallback';
        if (authToken && !isForwardableCoreToken(authToken) && !isLocalFallback(authToken)) clearCoreAuthToken(AUTH_COOKIE);
        if (sessionToken && !isForwardableCoreToken(sessionToken) && !isLocalFallback(sessionToken)) clearCoreAuthToken('mora_session');
        if (devToken && !isForwardableCoreToken(devToken) && !isLocalFallback(devToken) && typeof window !== 'undefined') {
            localStorage.removeItem('saimor_dev_token');
        }

        const finalToken = [authToken, sessionToken, devToken].find(isForwardableCoreToken);

        if (finalToken) {
            if (isTokenExpired(finalToken)) {
                if (typeof window !== 'undefined') {
                    localStorage.removeItem('saimor_dev_token');
                    if (authToken === finalToken) clearCoreAuthToken(AUTH_COOKIE);
                    if (sessionToken === finalToken) clearCoreAuthToken('mora_session');
                }
            } else {
                headers['Authorization'] = `Bearer ${finalToken}`;
            }
        } else if (isLocalDemoFallback()) {
            if (options.throwAuthErrors) {
                throw new CoreError('Local demo fallback active', 401);
            }
            return null;
        }
    }

    let response: Response;
    try {
        const url = `${getCoreBaseUrl()}${path}`;
        const controller = options.timeoutMs && typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), options.timeoutMs) : null;
        try {
            response = await fetch(url, {
                method: options.method ?? 'GET',
                headers,
                body: options.body ? JSON.stringify(options.body) : undefined,
                credentials: 'include',
                ...(controller ? { signal: controller.signal } : {}),
            });
        } finally {
            if (timer) clearTimeout(timer);
        }
    } catch (err: any) {
        // Network error - return null silently
        return null;
    }

    const isAuthError = response.status === 401 || response.status === 403;

    if (response.status === 401 && isLocalPreview() && process.env.NODE_ENV !== 'test' && typeof window !== 'undefined') {
        try {
            document.cookie = `${AUTH_COOKIE}=local_demo_fallback; path=/; max-age=2592000; SameSite=Lax`;
            document.cookie = 'mora_session=local_demo_fallback; path=/; max-age=2592000; SameSite=Lax';
            window.localStorage.setItem('saimor_dev_token', 'local_demo_fallback');
            window.localStorage.setItem('last_company_id', 'company-local-demo');
            window.localStorage.setItem('saimor_active_company', 'company-local-demo');
        } catch {
            // ignore storage errors
        }
    }

    // Legacy/background callers remain tolerant. Callers that explicitly need
    // to distinguish authentication/authorization failures opt in below.
    if (isAuthError && !options.throwAuthErrors) {
        return null;
    }

    if (!response.ok) {
        // Optional reads remain tolerant for ordinary availability/server errors,
        // but an explicit strict-auth read must never turn 401/403 into null.
        if (options.isOptional && !isAuthError) {
            return null;
        }

        let message = `Core API Error: ${response.status} ${response.statusText}`;
        let details: any = null;
        try {
            const errorBody = await response.json();
            details = errorBody?.detail ?? errorBody ?? null;
            if (errorBody.detail) {
                if (Array.isArray(errorBody.detail)) {
                    message = errorBody.detail.map((d: any) => d.msg || JSON.stringify(d)).join(', ');
                } else {
                    if (typeof errorBody.detail === 'string') {
                        message = errorBody.detail;
                    } else {
                        message = errorBody.detail.message || JSON.stringify(errorBody.detail);
                    }
                }
            }
        } catch {
            // ignore parse errors
        }
        throw new CoreError(message, response.status, details);
    }

    if (response.status === 204) {
        return null;
    }
    try {
        const json = await response.json();
        // Unwrap v3 envelope { data: <payload>, meta: { api_version: "v3", ... } }
        // Guard: both keys must exist AND meta.api_version must be exactly "v3"
        // so v1 payloads that happen to contain a "data" key are not accidentally unwrapped.
        if (
            json !== null &&
            typeof json === 'object' &&
            !Array.isArray(json) &&
            'data' in json &&
            'meta' in json &&
            typeof json.meta === 'object' &&
            json.meta?.api_version === 'v3'
        ) {
            return options.preserveEnvelope ? json : json.data;
        }
        return json;
    } catch {
        return null;
    }
}

export async function coreGet(path: string, options: Omit<CoreRequestOptions, 'method' | 'body'> = {}): Promise<any> {
    // Gleiche Leseanfrage, gleicher Moment — eine Leitung. Beim Start des
    // OS waren von 43 Anfragen an CORE nur 25 verschieden; zwei Komponenten
    // fragten dasselbe wenige Millisekunden auseinander, weil sie nichts
    // voneinander wissen. Siehe lib/api/anfrageBuendelung.ts.
    //
    // Nur GET: Ein zweites POST ist eine zweite Absicht, kein Duplikat.
    // Und nur waehrend die Anfrage laeuft — kein Zwischenspeicher, sonst
    // wuerde aus der Beschleunigung eine stille Veraltung.
    // Auth-strict and tolerant callers intentionally use different keys so a
    // shared in-flight promise cannot change another caller's error semantics.
    const schluessel = `${path}|${options.isOptional ? 'opt' : ''}|${options.throwAuthErrors ? 'auth-strict' : 'auth-tolerant'}|${options.preserveEnvelope ? 'envelope' : 'data'}|${JSON.stringify(options.headers ?? null)}|${options.timeoutMs ?? ''}|scope:${JSON.stringify(options.dedupeScope ?? null)}`;
    return buendele(schluessel, () => coreRequest(path, { ...options, method: 'GET' }));
}

export async function corePost(path: string, body: any, options: Omit<CoreRequestOptions, 'method'> = {}): Promise<any> {
    return coreRequest(path, { ...options, method: 'POST', body });
}

export async function corePatch(path: string, body: any, options: Omit<CoreRequestOptions, 'method'> = {}): Promise<any> {
    return coreRequest(path, { ...options, method: 'PATCH', body });
}

export async function corePut(path: string, body: any, options: Omit<CoreRequestOptions, 'method'> = {}): Promise<any> {
    return coreRequest(path, { ...options, method: 'PUT', body });
}

export async function coreDelete(path: string): Promise<void> {
    await coreRequest(path, { method: 'DELETE' });
}

export function normalizeList<T>(value: any, keys: string[] = []): T[] {
    if (Array.isArray(value)) return value as T[];
    if (value && typeof value === 'object') {
        for (const key of keys) {
            const candidate = (value as Record<string, any>)[key];
            if (Array.isArray(candidate)) return candidate as T[];
        }
        const items = (value as Record<string, any>).items;
        if (Array.isArray(items)) return items as T[];
        const data = (value as Record<string, any>).data;
        if (Array.isArray(data)) return data as T[];
    }
    return [];
}
