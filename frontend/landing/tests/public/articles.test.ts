import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  publicArticleBySlugWithStatus,
  publicArticleCatalogWithStatus,
} from '../../server/lib/public-articles'
import {
  ARTICLE_ASSET_SLUGS,
  computeArticleOgHash,
  resolveArticleCover,
  safeArticleImage,
} from '~/utils/article-assets'
import { ARTICLES } from '~/utils/articles'
import {
  formatPublicArticleDate,
  mergePublicArticles,
  normalizePublicArticle,
} from '~/utils/public-articles'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-19T00:00:00Z'))
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('published public article catalog', () => {
  it('keeps the authored articles available without a gateway and gives each a local cover + dynamic OG card URL', () => {
    const result = mergePublicArticles(ARTICLES, [])
    expect(result).toHaveLength(13)
    expect(new Set(result.map(a => a.slug)).size).toBe(13)
    for (const article of result) {
      expect(ARTICLE_ASSET_SLUGS).toContain(article.slug)
      const cover = resolveArticleCover(article)
      expect(cover.alt.length).toBeGreaterThan(15)
      expect(existsSync(fileURLToPath(new URL(`../../public${cover.src}`, import.meta.url)))).toBe(true)
      expect(cover.srcset).toContain('480w')
      expect(cover.socialSrc).toMatch(/^\/og\/artikel\/[a-z0-9-]+\.png\?v=[0-9a-f]{8}$/)
      expect(cover.socialMode).toBe('split_illustration')
      expect(cover.socialAlt).toBe(article.title)
      expect(cover.width).toBe(1200)
      expect(cover.height).toBe(630)
    }
  })

  it('merges published CMS updates once while preserving seo_title, seo_description, and editorial cover semantics', () => {
    const original = ARTICLES[0]!
    const updated = {
      ...original,
      title: 'Judul Panjang dari Penyunting CMS',
      seo_title: 'Judul SEO Ringkas',
      seo_description: 'Deskripsi SEO khusus dari PostgreSQL untuk snippet pencarian.',
      content: undefined,
      featured_image: 'https://images.example.com/cover.jpg',
      status: 'published',
    }
    const catalog = mergePublicArticles([original], [updated])
    expect(catalog).toHaveLength(1)
    expect(catalog[0]!.title).toBe(updated.title)
    expect(catalog[0]!.seo_title).toBe('Judul SEO Ringkas')
    expect(catalog[0]!.seo_description).toBe('Deskripsi SEO khusus dari PostgreSQL untuk snippet pencarian.')
    expect(catalog[0]!.content).toBe(original.content)

    const cover = resolveArticleCover(catalog[0]!)
    expect(cover.src).toBe(updated.featured_image)
    expect(cover.generated).toBe(false)
    expect(cover.socialMode).toBe('featured_full')
    expect(cover.socialSrc).toMatch(/^https:\/\/images\.example\.com\/cover\.jpg\?v=[0-9a-f]{8}$/)
    expect(cover.width).toBe(1200)
    expect(cover.height).toBe(630)

    const signedCover = resolveArticleCover({
      ...catalog[0]!,
      featured_image: 'https://images.example.com/cover.jpg?sig=abc123',
    })
    expect(signedCover.socialSrc).toBe('https://images.example.com/cover.jpg?sig=abc123')

    const textOnlyCover = resolveArticleCover({ slug: 'artikel-baru-tanpa-gambar', title: 'Artikel Baru' })
    expect(textOnlyCover.socialMode).toBe('text_card')
    expect(textOnlyCover.socialSrc).toMatch(/^\/og\/artikel\/artikel-baru-tanpa-gambar\.png\?v=[0-9a-f]{8}$/)

    const oldHash = computeArticleOgHash(catalog[0]!)
    const newHash = computeArticleOgHash({ ...catalog[0]!, updated_at: '2026-11-18T12:00:00Z' })
    expect(newHash).not.toBe(oldHash)
  })

  it('excludes draft, scheduled, invalid and unpublished records', () => {
    const item = ARTICLES[0]!
    expect(normalizePublicArticle({ ...item, status: 'draft' })).toBeNull()
    expect(normalizePublicArticle({ ...item, status: 'unpublished' })).toBeNull()
    expect(normalizePublicArticle({ ...item, publishedAt: '2030-01-01' })).toBeNull()
    expect(normalizePublicArticle({ ...item, slug: '../console' })).toBeNull()
    expect(normalizePublicArticle(null)).toBeNull()
  })

  it('uses a real illustration when an editor image is missing or unsafe', () => {
    for (const value of ['javascript:alert(1)', '//evil.example/a.png', '/\\evil.example/a.png', 'data:image/svg+xml,bad']) {
      expect(safeArticleImage(value)).toBeUndefined()
    }
    expect(resolveArticleCover({ slug: 'new-article', title: 'Baru' }).generated).toBe(true)
    expect(resolveArticleCover({ slug: ARTICLES[0]!.slug, featured_image: '/uploads/cover.jpg' }).src).toBe('/uploads/cover.jpg')
  })

  it('distinguishes ok, degraded_seed, not_found, and upstream_error lookup states', async () => {
    vi.stubGlobal('$fetch', async (url: string) => {
      if (url.startsWith('http://gw-healthy/api/articles')) {
        if (url.endsWith('/articles')) {
          return {
            data: [
              {
                slug: 'alur-bisnis-website-prospek-pencatatan-usaha',
                title: 'Alur Bisnis Website ke Pencatatan Usaha',
                description: 'Ringkasan alur bisnis.',
                seo_title: 'Alur Bisnis Website & Pencatatan',
                published_at: '2026-11-01T08:00:00Z',
                status: 'published',
              },
            ],
            meta: { total: 1 },
          }
        }
        if (url.endsWith('/alur-bisnis-website-prospek-pencatatan-usaha')) {
          return {
            data: {
              slug: 'alur-bisnis-website-prospek-pencatatan-usaha',
              title: 'Alur Bisnis Website ke Pencatatan Usaha',
              description: 'Ringkasan alur bisnis.',
              seo_title: 'Alur Bisnis Website & Pencatatan',
              content: 'Isi lengkap artikel dari gateway.',
              published_at: '2026-11-01T08:00:00Z',
              status: 'published',
            },
          }
        }
        const notFound = Object.assign(new Error('Not Found'), { statusCode: 404 })
        throw notFound
      }

      const gatewayDown = Object.assign(new Error('Bad Gateway'), { statusCode: 502 })
      throw gatewayDown
    })

    const healthyCat = await publicArticleCatalogWithStatus('http://gw-healthy/api')
    expect(healthyCat.degraded).toBe(false)
    expect(healthyCat.articles.length).toBe(14)

    const cmsHit = await publicArticleBySlugWithStatus('http://gw-healthy/api', 'alur-bisnis-website-prospek-pencatatan-usaha')
    expect(cmsHit.status).toBe('ok')
    expect(cmsHit.article?.seo_title).toBe('Alur Bisnis Website & Pencatatan')

    const missingHit = await publicArticleBySlugWithStatus('http://gw-healthy/api', 'artikel-tidak-ada')
    expect(missingHit.status).toBe('not_found')
    expect(missingHit.article).toBeNull()

    const seedDuringOutage = await publicArticleBySlugWithStatus('http://gw-down/api', ARTICLES[0]!.slug)
    expect(seedDuringOutage.status).toBe('degraded_seed')
    expect(seedDuringOutage.article?.slug).toBe(ARTICLES[0]!.slug)

    const cmsDuringOutage = await publicArticleBySlugWithStatus('http://gw-down/api', 'artikel-cms-saat-down')
    expect(cmsDuringOutage.status).toBe('upstream_error')
    expect(cmsDuringOutage.article).toBeNull()
  })
})

describe('article dates across server and browser timezones', () => {
  it('keeps the Jakarta publication day when the server runs in UTC', () => {
    const previous = process.env.TZ
    try {
      process.env.TZ = 'UTC'
      expect(formatPublicArticleDate('2026-10-27T00:00:00+07:00')).toBe('27 Oktober 2026')
      process.env.TZ = 'Pacific/Honolulu'
      expect(formatPublicArticleDate('2026-10-27T00:00:00+07:00')).toBe('27 Oktober 2026')
    } finally {
      if (previous === undefined) Reflect.deleteProperty(process.env, 'TZ')
      else process.env.TZ = previous
    }
  })
})
