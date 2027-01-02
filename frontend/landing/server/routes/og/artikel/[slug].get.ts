import { defineEventHandler, getQuery, getRouterParam, setResponseHeaders, setResponseStatus, type H3Event } from 'h3'
import { useRuntimeConfig } from '#imports'
import { HEADER_KEAMANAN_DASAR } from '~/server/lib/konsol/header'
import { buildOgCardSvg } from '~/server/lib/og/card-svg'
import { loadArticleIllustrationDataUri, renderOgPng } from '~/server/lib/og/rasterize'
import { publicArticleBySlugWithStatus } from '~/server/lib/public-articles'
import { computeArticleOgHash, resolveArticleTopicIllustrationName } from '~/utils/article-assets'
import { getContent } from '~/utils/content'
import { articleCategory, formatPublicArticleDate } from '~/utils/public-articles'

const resolveGatewayUrl = (event: H3Event): string => {
    try {
        const config = useRuntimeConfig(event)
        if (config?.public?.gatewayUrl) return String(config.public.gatewayUrl)
    } catch {
        // Fallback when invoked outside full Nitro runtime without stubbed runtimeConfig.
    }
    return 'http://localhost:8081/api'
}

export default defineEventHandler(async (event) => {
    const query = getQuery(event)
    const queryKeys = Object.keys(query)
    if (
        queryKeys.some((k) => k !== 'v')
        || (query.v !== undefined && (typeof query.v !== 'string' || !/^[0-9a-f]{8}$/.test(query.v)))
    ) {
        setResponseStatus(event, 400)
        setResponseHeaders(event, {
            ...HEADER_KEAMANAN_DASAR,
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
        })
        return 'Invalid query'
    }

    const rawSlug = getRouterParam(event, 'slug') || ''
    if (!rawSlug.endsWith('.png')) {
        setResponseStatus(event, 404)
        setResponseHeaders(event, {
            ...HEADER_KEAMANAN_DASAR,
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
        })
        return 'Not Found'
    }

    const cleanSlug = rawSlug.slice(0, -4)
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug)) {
        setResponseStatus(event, 404)
        setResponseHeaders(event, {
            ...HEADER_KEAMANAN_DASAR,
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
        })
        return 'Not Found'
    }

    const { article, status } = await publicArticleBySlugWithStatus(resolveGatewayUrl(event), cleanSlug)

    if (status === 'upstream_error') {
        setResponseStatus(event, 503)
        setResponseHeaders(event, {
            ...HEADER_KEAMANAN_DASAR,
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
            'Retry-After': '30',
        })
        return 'Service Temporarily Unavailable'
    }

    if (status === 'not_found' || !article) {
        setResponseStatus(event, 404)
        setResponseHeaders(event, {
            ...HEADER_KEAMANAN_DASAR,
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
        })
        return 'Not Found'
    }

    const expectedHash = computeArticleOgHash(article)
    const categories = getContent('id').blog.categories as Record<string, string>
    const categoryLabel = categories[articleCategory(article.category)] || 'Artikel'
    const illustrationName = resolveArticleTopicIllustrationName(article.slug)
    const illustrationDataUri = await loadArticleIllustrationDataUri(illustrationName)

    const spec = {
        kicker: `ARTIKEL · ${categoryLabel.toUpperCase()}`,
        title: article.title,
        subtitle: article.seo_description || article.description,
        chips: [
            formatPublicArticleDate(article.published_at, 'id-ID'),
            `${article.read_time} menit baca`,
            article.author,
        ].filter(Boolean),
        footerPath: 'coreasia.id/artikel',
        illustrationDataUri,
    }

    const maxBytes = illustrationDataUri ? 240_000 : 98_000
    const pngBytes = await renderOgPng(buildOgCardSvg(spec), `artikel:${cleanSlug}:${expectedHash}`, maxBytes)
    const cacheHeader =
        status === 'degraded_seed'
            ? 'public, max-age=60, s-maxage=60'
            : 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400'

    setResponseHeaders(event, {
        ...HEADER_KEAMANAN_DASAR,
        'Content-Type': 'image/png',
        'Cache-Control': cacheHeader,
        'X-Robots-Tag': 'index, follow, max-image-preview:large',
    })
    return pngBytes
})
