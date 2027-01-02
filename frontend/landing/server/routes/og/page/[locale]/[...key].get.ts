import { defineEventHandler, getRouterParam, setResponseHeaders, setResponseStatus } from 'h3'
import { HEADER_KEAMANAN_DASAR } from '~/server/lib/konsol/header'
import { buildOgCardSvg } from '~/server/lib/og/card-svg'
import { renderOgPng } from '~/server/lib/og/rasterize'
import { getOgPageSpec } from '~/utils/og-catalog'
import { publicLocales } from '~/utils/public-seo'

export default defineEventHandler(async (event) => {
    const locale = getRouterParam(event, 'locale')
    const rawKey = getRouterParam(event, 'key') || ''

    if ((locale !== 'id' && locale !== 'en') || !rawKey.endsWith('.png')) {
        setResponseStatus(event, 404)
        setResponseHeaders(event, {
            ...HEADER_KEAMANAN_DASAR,
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
        })
        return 'Not Found'
    }

    const key = rawKey.slice(0, -4).replace(/^\/+|\/+$/g, '')
    if (!key || key.includes('..')) {
        setResponseStatus(event, 404)
        setResponseHeaders(event, {
            ...HEADER_KEAMANAN_DASAR,
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
        })
        return 'Not Found'
    }

    const routePath = key === 'home' ? '/' : `/${key}`
    if (locale === 'en' && key !== 'default' && !publicLocales(routePath).includes('en')) {
        setResponseStatus(event, 404)
        setResponseHeaders(event, {
            ...HEADER_KEAMANAN_DASAR,
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
        })
        return 'Not Found'
    }

    const spec = getOgPageSpec(key, locale)
    if (!spec) {
        setResponseStatus(event, 404)
        setResponseHeaders(event, {
            ...HEADER_KEAMANAN_DASAR,
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
        })
        return 'Not Found'
    }

    const pngBytes = await renderOgPng(buildOgCardSvg(spec))
    setResponseHeaders(event, {
        ...HEADER_KEAMANAN_DASAR,
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
        'X-Robots-Tag': 'index, follow, max-image-preview:large',
    })
    return pngBytes
})
