import { ARTICLES } from '~/utils/articles'
import { type PublicArticle, mergePublicArticles, normalizePublicArticle } from '~/utils/public-articles'

// Guarded so pure-Node Vitest suites can import this module directly without Nitro auto-imports.
const cachedFn: typeof defineCachedFunction =
    typeof defineCachedFunction === 'function'
        ? defineCachedFunction
        : (((fn: (...args: never[]) => unknown) => fn) as unknown as typeof defineCachedFunction)

const remoteCatalog = cachedFn(
    async (baseURL: string): Promise<unknown[]> => {
        const items: unknown[] = []
        for (let page = 1; page <= 10; page++) {
            const res = await $fetch<{ data?: unknown[] | null; meta?: { total?: number } }>(`${baseURL}/articles`, {
                query: { page, per_page: 100 },
                timeout: 1200,
                retry: 0,
            })
            const batch = Array.isArray(res?.data) ? res.data : []
            items.push(...batch)
            if (batch.length < 100 || page * 100 >= (res.meta?.total ?? items.length)) break
        }
        return items
    },
    {
        name: 'public-articles',
        maxAge: 60,
        swr: true,
        getKey: (baseURL: string) => baseURL.replace(/[^a-z0-9]/gi, '_'),
    },
)

export type ArticleLookupStatus = 'ok' | 'degraded_seed' | 'not_found' | 'upstream_error'

export const publicArticleCatalogWithStatus = async (
    baseURL: string,
): Promise<{ articles: PublicArticle[]; degraded: boolean }> => {
    let remote: unknown[] = []
    let degraded = false
    try {
        remote = await remoteCatalog(baseURL)
    } catch {
        degraded = true
    }
    return {
        articles: mergePublicArticles(ARTICLES, remote),
        degraded,
    }
}

export const publicArticleCatalog = async (baseURL: string) => {
    const { articles } = await publicArticleCatalogWithStatus(baseURL)
    return articles
}

export const publicArticleBySlugWithStatus = async (
    baseURL: string,
    slug: string,
): Promise<{ article: PublicArticle | null; status: ArticleLookupStatus }> => {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
        return { article: null, status: 'not_found' }
    }
    const { articles, degraded } = await publicArticleCatalogWithStatus(baseURL)
    const fallback = articles.find((item) => item.slug === slug) || null

    if (fallback?.content) {
        return { article: fallback, status: degraded ? 'degraded_seed' : 'ok' }
    }

    try {
        const res = await $fetch<{ data?: unknown }>(`${baseURL}/articles/${encodeURIComponent(slug)}`, {
            timeout: 1500,
            retry: 0,
        })
        const normalized = normalizePublicArticle(res?.data)
        if (normalized) return { article: normalized, status: 'ok' }
        if (fallback) return { article: fallback, status: degraded ? 'degraded_seed' : 'ok' }
        return { article: null, status: 'not_found' }
    } catch (err: unknown) {
        const e = err as { statusCode?: number; response?: { status?: number } } | null
        const code = Number(e?.statusCode ?? e?.response?.status ?? 0)
        if (code === 404) {
            return fallback
                ? { article: fallback, status: degraded ? 'degraded_seed' : 'ok' }
                : { article: null, status: 'not_found' }
        }
        return fallback
            ? { article: fallback, status: 'degraded_seed' }
            : { article: null, status: 'upstream_error' }
    }
}

export const publicArticleBySlug = async (baseURL: string, slug: string) => {
    const { article } = await publicArticleBySlugWithStatus(baseURL, slug)
    return article
}
