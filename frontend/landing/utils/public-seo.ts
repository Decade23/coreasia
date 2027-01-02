export const OG_DESIGN_VERSION = '20270102-1'

export const normalizePublicPath = (rawPath: string): string => {
    const base = (rawPath || '/').split(/[?#]/)[0]?.trim() || '/'
    const prefixed = base.startsWith('/') ? base : `/${base}`
    return prefixed.length > 1 ? prefixed.replace(/\/+$/, '') : '/'
}

export const publicLocales = (path: string): Array<'id' | 'en'> => {
    const clean = normalizePublicPath(path)
    return clean === '/artikel'
        || clean.startsWith('/artikel/')
        || clean.startsWith('/portfolio/')
        || clean === '/coreasia-pages/privacy'
        ? ['id']
        : ['id', 'en']
}

export const publicCanonical = (origin: string, path: string, locale: string, available = publicLocales(path)) => {
    const clean = normalizePublicPath(path)
    const url = new URL(clean, origin)
    url.search = ''
    url.hash = ''
    if (locale === 'en' && available.includes('en')) url.searchParams.set('lang', 'en')
    return url.href
}

export const computeOgVersionHash = (parts: Array<string | number | null | undefined>): string => {
    const input = parts.map((p) => String(p ?? '')).join('\u001f')
    let hash = 0x811c9dc5
    for (let i = 0; i < input.length; i++) {
        hash ^= input.charCodeAt(i)
        hash = Math.imul(hash, 0x01000193) >>> 0
    }
    return (hash >>> 0).toString(16).padStart(8, '0')
}

export const formatCoreDocumentTitle = (rawTitle: string): string => {
    const trimmed = (rawTitle || '').trim()
    if (!trimmed) return 'CoreAsia Teknologi'
    if (/coreasia/i.test(trimmed) || trimmed.length > 58) return trimmed
    return `${trimmed} - CoreAsia`
}

export const stringifyJsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c')
