import { DOWNLOADS } from './constants'

export type CheckoutQuery = Record<string, string | null | undefined | Array<string | null | undefined>>

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign'] as const

/**
 * Keeps only URL-safe attribution tokens ([A-Za-z0-9._-], max 64 chars)
 * matching the gateway's sanitizeAttrToken rules.
 */
export function sanitizeCheckoutToken(raw?: string | null): string {
    if (!raw) return ''
    const cleaned = raw.trim().replace(/[^A-Za-z0-9._-]/g, '')
    return cleaned.slice(0, 64)
}

function firstQueryValue(query: CheckoutQuery | undefined, key: string): string {
    if (!query) return ''
    const v = query[key]
    if (Array.isArray(v)) return typeof v[0] === 'string' ? v[0] : ''
    return typeof v === 'string' ? v : ''
}

/**
 * Appends a sanitized `?ref=` and forwards optional UTM parameters onto a
 * checkout URL (Gumroad or Mayar) without breaking existing query strings.
 */
export function buildCheckoutUrl(
    baseUrl: string,
    defaultRef: string,
    query?: CheckoutQuery,
): string {
    const trimmed = baseUrl.trim()
    if (!trimmed) return ''
    let parsed: URL
    try {
        parsed = new URL(trimmed)
    } catch {
        return trimmed
    }

    const explicitRef = sanitizeCheckoutToken(firstQueryValue(query, 'ref'))
    const fallbackRef = sanitizeCheckoutToken(defaultRef)
    const refVal = explicitRef || fallbackRef
    if (refVal && !parsed.searchParams.has('ref')) {
        parsed.searchParams.set('ref', refVal)
    }

    for (const key of UTM_KEYS) {
        const val = sanitizeCheckoutToken(firstQueryValue(query, key))
        if (val && !parsed.searchParams.has(key)) {
            parsed.searchParams.set(key, val)
        }
    }

    return parsed.toString()
}

export function isValidHttpsUrl(raw?: string | null): boolean {
    const clean = (raw || '').trim()
    if (!clean) return false
    try {
        const u = new URL(clean)
        return u.protocol === 'https:' && Boolean(u.hostname)
    } catch {
        return false
    }
}

/**
 * Indonesian local checkout (Mayar IDR: QRIS/VA/E-Wallet) is ONLY shown on the
 * Indonesian locale when a valid HTTPS checkout URL is configured.
 * Strictly returns false on English (or any non-Indonesian) locale to prevent
 * regional-pricing leakage.
 */
export function isIdrCheckoutEnabled(locale: string, mayarUrl?: string | null): boolean {
    if (locale.toLowerCase() !== 'id') return false
    return isValidHttpsUrl(mayarUrl)
}

export interface AndroidCheckoutConfig {
    mayarUrl?: string | null
    gumroadUrl?: string | null
}

export interface ResolvedAndroidCheckout {
    showMayarIdr: boolean
    mayarHref: string
    gumroadHref: string
    hasCheckout: boolean
}

/**
 * Resolves checkout URLs strictly for the standalone Android SKU (`cad_android`).
 * NEVER falls back to Desktop checkout (`MERCHANT.buyUrl` / `cadMayarBuyUrl`)
 * so Android buyers cannot accidentally purchase the wrong Desktop SKU.
 */
export function resolveAndroidCheckout(
    locale: string,
    cfg: AndroidCheckoutConfig,
    query?: CheckoutQuery,
): ResolvedAndroidCheckout {
    const showMayarIdr = isIdrCheckoutEnabled(locale, cfg.mayarUrl)
    const mayarHref = showMayarIdr
        ? buildCheckoutUrl(String(cfg.mayarUrl), 'landing-android-id', query)
        : ''
    const hasGumroad = isValidHttpsUrl(cfg.gumroadUrl)
    const gumroadHref = hasGumroad
        ? buildCheckoutUrl(String(cfg.gumroadUrl), `landing-android-${locale.toLowerCase()}`, query)
        : ''
    return {
        showMayarIdr,
        mayarHref,
        gumroadHref,
        hasCheckout: showMayarIdr || hasGumroad,
    }
}

export type CadDownloadOs = 'macos' | 'windows' | 'android'

export interface DownloadOption {
    os: CadDownloadOs
    url: string
    label: string
    beta: boolean
    directApk?: boolean
}

export interface PrimaryDownloadLabels {
    mac: string
    win: string
    android?: string
}

export function resolvePrimaryDownload(
    os: string,
    labels: PrimaryDownloadLabels,
): DownloadOption {
    if (os === 'android') {
        return {
            os: 'android',
            url: DOWNLOADS.android,
            label: labels.android || 'Download for Android (APK)',
            beta: false,
            directApk: DOWNLOADS.androidDirectApk,
        }
    }
    if (os === 'windows') {
        return {
            os: 'windows',
            url: DOWNLOADS.windows,
            label: labels.win,
            beta: DOWNLOADS.windowsBeta,
            directApk: false,
        }
    }
    return {
        os: 'macos',
        url: DOWNLOADS.mac,
        label: labels.mac,
        beta: false,
        directApk: false,
    }
}

export function resolveOtherDownloads(os: string): DownloadOption[] {
    const all: DownloadOption[] = [
        {
            os: 'macos',
            url: DOWNLOADS.mac,
            label: 'macOS',
            beta: false,
            directApk: false,
        },
        {
            os: 'windows',
            url: DOWNLOADS.windows,
            label: 'Windows',
            beta: DOWNLOADS.windowsBeta,
            directApk: false,
        },
        {
            os: 'android',
            url: DOWNLOADS.android,
            label: 'Android',
            beta: false,
            directApk: DOWNLOADS.androidDirectApk,
        },
    ]
    const primaryKey: CadDownloadOs =
        os === 'android' ? 'android' : os === 'windows' ? 'windows' : 'macos'
    return all.filter(item => item.os !== primaryKey)
}

export function resolveOtherDownload(os: string): DownloadOption {
    return resolveOtherDownloads(os)[0]!
}

export interface CadPlatformCounts {
    macos: number
    windows: number
    android: number
}

export interface CadPlatformBreakdownItem {
    key: CadDownloadOs
    label: string
    count: number
}

/**
 * Normalizes `CADAnalyticsSummary.by_platform` and `events_by_platform` safely
 * with deterministic ordering (macOS, Windows, Android) and 0 defaults.
 */
export function normalizePlatformBreakdown(
    raw?: Partial<CadPlatformCounts> | null,
): CadPlatformBreakdownItem[] {
    const safe = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
    return [
        { key: 'macos', label: 'macOS', count: safe(raw?.macos) },
        { key: 'windows', label: 'Windows', count: safe(raw?.windows) },
        { key: 'android', label: 'Android', count: safe(raw?.android) },
    ]
}
