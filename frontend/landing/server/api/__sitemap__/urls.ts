import { publicArticleCatalog } from '~/server/lib/public-articles'
import { resolveArticleCover } from '~/utils/article-assets'

export default defineSitemapEventHandler(async (event) => {
    const config = useRuntimeConfig(event)
    const siteUrl = String(config.public.siteUrl || 'https://coreasia.id')
    const articles = await publicArticleCatalog(String(config.public.gatewayUrl))
    return articles.map((article) => {
        const cover = resolveArticleCover(article)
        return {
            loc: `/artikel/${article.slug}`,
            lastmod: article.updated_at || article.published_at,
            images: [
                {
                    loc: new URL(cover.socialSrc, siteUrl).href,
                    title: article.title,
                },
            ],
        }
    })
})
