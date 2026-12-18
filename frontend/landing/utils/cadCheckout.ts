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

/**
 * Indonesian local checkout (Mayar IDR: QRIS/VA/E-Wallet) is ONLY shown on the
 * Indonesian locale when a valid HTTPS checkout URL is configured.
 * Strictly returns false on English (or any non-Indonesian) locale to prevent
 * regional-pricing leakage.
 */
export function isIdrCheckoutEnabled(locale: string, mayarUrl?: string | null): boolean {
    if (locale.toLowerCase() !== 'id') return false
    const clean = (mayarUrl || '').trim()
    if (!clean) return false
    try {
        const u = new URL(clean)
        return u.protocol === 'https:' && Boolean(u.hostname)
    } catch {
        return false
    }
}

export interface DownloadOption {
    os: 'macos' | 'windows'
    url: string
    label: string
    beta: boolean
}

export function resolvePrimaryDownload(
    os: string,
    labels: { mac: string; win: string },
): DownloadOption {
    if (os === 'windows') {
        return {
            os: 'windows',
            url: DOWNLOADS.windows,
            label: labels.win,
            beta: DOWNLOADS.windowsBeta,
        }
    }
    return {
        os: 'macos',
        url: DOWNLOADS.mac,
        label: labels.mac,
        beta: false,
    }
}

export function resolveOtherDownload(os: string): DownloadOption {
    if (os === 'windows') {
        return {
            os: 'macos',
            url: DOWNLOADS.mac,
            label: 'macOS',
            beta: false,
        }
    }
    return {
        os: 'windows',
        url: DOWNLOADS.windows,
        label: 'Windows',
        beta: DOWNLOADS.windowsBeta,
    }
}
