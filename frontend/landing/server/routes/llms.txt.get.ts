import { defineEventHandler, setResponseHeaders, type H3Event } from 'h3'
import { useRuntimeConfig } from '#imports'
import { HEADER_KEAMANAN_DASAR } from '~/server/lib/konsol/header'
import { buildLlmsTxt } from '~/server/lib/llms-content'
import { publicArticleCatalogWithStatus } from '~/server/lib/public-articles'
import { COMPANY } from '~/utils/constants'

const resolveRuntimeUrls = (event: H3Event): { siteUrl: string; gatewayUrl: string } => {
    try {
        const config = useRuntimeConfig(event)
        return {
            siteUrl: String(config?.public?.siteUrl || COMPANY.url),
            gatewayUrl: String(config?.public?.gatewayUrl || 'http://localhost:8081/api'),
        }
    } catch {
        return {
            siteUrl: COMPANY.url,
            gatewayUrl: 'http://localhost:8081/api',
        }
    }
}

export default defineEventHandler(async (event) => {
    const { siteUrl, gatewayUrl } = resolveRuntimeUrls(event)
    const { articles, degraded } = await publicArticleCatalogWithStatus(gatewayUrl)
    const body = buildLlmsTxt(siteUrl, articles)

    setResponseHeaders(event, {
        ...HEADER_KEAMANAN_DASAR,
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': degraded
            ? 'public, max-age=60, s-maxage=60'
            : 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
        'X-Robots-Tag': 'index, follow',
    })

    return body
})
