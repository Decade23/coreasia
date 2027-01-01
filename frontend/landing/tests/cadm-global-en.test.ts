import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as h3 from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useCoreSeo } from '~/composables/useCoreSeo'
import {
  buildCadmGatewayHref,
  resolveOtherDownloads,
  resolvePrimaryDownload,
} from '~/utils/cadCheckout'
import { DOWNLOADS } from '~/utils/constants'
import EN_CONTENT from '~/utils/content.en'
import ID_CONTENT from '~/utils/content.id'
import {
  buildCadmPreviewHtml,
  buildEnCadmLandingTarget,
  isSocialPreviewBot,
} from '../server/lib/dl/cadm-download'
import enCadmHandler from '../server/routes/en/cadm.get'
import enDlPlatformHandler from '../server/routes/en/dl/[platform].get'

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..')
const readLandingFile = (relPath: string) => readFileSync(resolve(ROOT, relPath), 'utf8')

function createEnRoutesTestApp() {
  const app = h3.createApp()
  const router = h3.createRouter()
  router.get('/en/cadm', enCadmHandler)
  router.get('/en/dl/:platform', enDlPlatformHandler)
  app.use(router)
  return h3.toWebHandler(app)
}

function collectStrings(node: unknown, out: string[] = []): string[] {
  if (typeof node === 'string') {
    out.push(node)
  } else if (Array.isArray(node)) {
    for (const item of node) collectStrings(item, out)
  } else if (node && typeof node === 'object') {
    for (const val of Object.values(node)) collectStrings(val, out)
  }
  return out
}

const INTENTIONAL_NULL_EN_PATHS = new Set([
  'solutions.downloader.pricing.idrCheckout',
  'solutions.downloader.pricing.androidIdrCheckout',
])

function collectKeyPaths(node: unknown, prefix = ''): string[] {
  if (!node || typeof node !== 'object') return []
  if (Array.isArray(node)) {
    return node.length > 0 ? collectKeyPaths(node[0], `${prefix}[]`) : []
  }
  const paths: string[] = []
  for (const [key, val] of Object.entries(node)) {
    const cur = prefix ? `${prefix}.${key}` : key
    paths.push(cur)
    if (!INTENTIONAL_NULL_EN_PATHS.has(cur)) {
      paths.push(...collectKeyPaths(val, cur))
    }
  }
  return paths.sort()
}

describe('CADM Global English OpenGraph, server routes, Google Play primary CTA, reactive SEO & bilingual parity', () => {
  const webHandler = createEnRoutesTestApp()

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('(a) preserves ?lang=en in og:url and canonical on English OpenGraph HTML and stays < 2048 bytes', async () => {
    for (const platform of ['mac', 'windows', 'android'] as const) {
      const htmlFromQuery = buildCadmPreviewHtml(platform, { lang: 'en' })
      const htmlFromBool = buildCadmPreviewHtml(platform, true)
      expect(htmlFromBool).toBe(htmlFromQuery)
      expect(Buffer.byteLength(htmlFromQuery, 'utf8')).toBeLessThan(2048)
      expect(htmlFromQuery).toContain('<html lang="en">')
      expect(htmlFromQuery).toContain('<meta property="og:locale" content="en_US">')
      expect(htmlFromQuery).toContain(
        `<meta property="og:url" content="https://coreasia.id/dl/${platform}?lang=en">`,
      )
      expect(htmlFromQuery).toContain(
        '<link rel="canonical" href="https://coreasia.id/products/downloader?lang=en">',
      )

      // Default (isEn=false) behavior remains unchanged
      const htmlId = buildCadmPreviewHtml(platform)
      expect(Buffer.byteLength(htmlId, 'utf8')).toBeLessThan(2048)
      expect(htmlId).toContain('<html lang="id">')
      expect(htmlId).toContain('<meta property="og:locale" content="id_ID">')
      expect(htmlId).toContain(`<meta property="og:url" content="https://coreasia.id/dl/${platform}">`)
      expect(htmlId).toContain('<link rel="canonical" href="https://coreasia.id/products/downloader">')
    }

    // Also verify /en/dl/{mac,windows,android} route serves English < 2 KB OG card to bots and 302 to humans
    const botRes = await webHandler(
      new Request('http://localhost/en/dl/mac', {
        headers: { 'user-agent': 'meta-externalagent/1.1' },
      }),
    )
    expect(botRes.status).toBe(200)
    expect(botRes.headers.get('cache-control')).toBe('private, no-store, max-age=0')
    expect(botRes.headers.get('vary')).toBe('User-Agent')
    expect(botRes.headers.get('x-content-type-options')).toBe('nosniff')
    expect(botRes.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    const botHtml = await botRes.text()
    expect(Buffer.byteLength(botHtml, 'utf8')).toBeLessThan(2048)
    expect(botHtml).toContain('<meta property="og:url" content="https://coreasia.id/dl/mac?lang=en">')
    expect(botHtml).toContain('<link rel="canonical" href="https://coreasia.id/products/downloader?lang=en">')

    const humanPlayRes = await webHandler(
      new Request('http://localhost/en/dl/android?utm_source=threads', {
        headers: {
          'user-agent':
            'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
        },
        redirect: 'manual',
      }),
    )
    expect(humanPlayRes.status).toBe(302)
    expect(humanPlayRes.headers.get('location')).toBe(
      `${DOWNLOADS.androidPlayStore}&referrer=${encodeURIComponent('utm_source=threads')}`,
    )

    const humanApkRes = await webHandler(
      new Request('http://localhost/en/dl/android?direct=1', {
        headers: {
          'user-agent':
            'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
        },
        redirect: 'manual',
      }),
    )
    expect(humanApkRes.status).toBe(302)
    expect(humanApkRes.headers.get('location')).toBe(DOWNLOADS.android)
  })

  it('(b) detects Cardyb/1.0, bsky, Applebot/0.1, Mastodon, and redditbot UAs as preview crawlers without matching AppleWebKit', () => {
    const newCrawlerUas = [
      'Cardyb/1.0 (+https://bsky.app)',
      'bsky-link-unfurler/1.0',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)',
      'http.rb/5.1.1 (Mastodon/4.2.10; +https://mastodon.social/)',
      'Mozilla/5.0 (compatible; redditbot/1.0; +http://www.reddit.com/feedback)',
    ]

    for (const ua of newCrawlerUas) {
      expect(isSocialPreviewBot(ua), `expected preview bot for UA: ${ua}`).toBe(true)
    }

    // Standard Apple Safari (AppleWebKit, NOT Applebot) must remain treated as human
    expect(
      isSocialPreviewBot(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
      ),
    ).toBe(false)
  })

  it('(c) /en/cadm target construction and GET route preserve sanitized utm_* + ref while forcing lang=en', async () => {
    expect(buildEnCadmLandingTarget()).toBe('/products/downloader?lang=en')

    const constructed = buildEnCadmLandingTarget({
      utm_source: 'threads',
      utm_medium: 'social post!',
      utm_campaign: 'cadm_global_2027',
      utm_content: 'video_16x9',
      utm_term: 'download_manager',
      ref: 'bio-en',
      lang: 'id',
      unexpected: 'ignored',
    })
    expect(constructed).toBe(
      '/products/downloader?utm_source=threads&utm_medium=socialpost&utm_campaign=cadm_global_2027&utm_content=video_16x9&utm_term=download_manager&ref=bio-en&lang=en',
    )

    const res = await webHandler(
      new Request('http://localhost/en/cadm?utm_source=bluesky&utm_campaign=launch&lang=id', {
        redirect: 'manual',
      }),
    )
    expect(res.status).toBe(302)
    expect(res.headers.get('cache-control')).toBe('private, no-store, max-age=0')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('location')).toBe(
      '/products/downloader?utm_source=bluesky&utm_campaign=launch&lang=en',
    )
  })

  it('(d) routes Android primary CTA to Google Play gateway /dl/android with utm_* + lang=en, directApk=false, and secondary directApkUrl with direct=1', () => {
    const labels = {
      mac: 'Download for macOS',
      win: 'Download for Windows',
      android: 'Get it on Google Play',
    }

    const androidEn = resolvePrimaryDownload('android', labels, { utm_source: 'threads' }, 'en')
    expect(androidEn.os).toBe('android')
    expect(androidEn.url).toBe('/dl/android?utm_source=threads&lang=en')
    expect(androidEn.label).toBe('Get it on Google Play')
    expect(androidEn.directApk).toBe(false)
    expect(androidEn.directApkUrl).toBe('/dl/android?utm_source=threads&lang=en&direct=1')

    const macEn = resolvePrimaryDownload('mac', labels, { utm_source: 'reddit', utm_medium: 'post' }, 'en')
    expect(macEn.url).toBe('/dl/mac?utm_source=reddit&utm_medium=post&lang=en')

    const winId = resolvePrimaryDownload('windows', labels, { utm_source: 'whatsapp' }, 'id')
    expect(winId.url).toBe('/dl/windows?utm_source=whatsapp')

    const othersEn = resolveOtherDownloads('mac', { utm_source: 'threads' }, 'en')
    expect(othersEn).toEqual([
      {
        os: 'windows',
        url: '/dl/windows?utm_source=threads&lang=en',
        label: 'Windows',
        beta: false,
        directApk: false,
      },
      {
        os: 'android',
        url: '/dl/android?utm_source=threads&lang=en',
        label: 'Android',
        beta: false,
        directApk: false,
        directApkUrl: '/dl/android?utm_source=threads&lang=en&direct=1',
      },
    ])

    expect(buildCadmGatewayHref('android', { utm_content: 'cta_hero' }, { locale: 'en', directApk: true })).toBe(
      '/dl/android?utm_content=cta_hero&lang=en&direct=1',
    )
  })

  it('(e) maintains 100% recursive key-path parity between ID_CONTENT and EN_CONTENT plus reactive useCoreSeo and sitemap entry', () => {
    expect(EN_CONTENT.solutions.downloader.pricing.idrCheckout).toBeNull()
    expect(EN_CONTENT.solutions.downloader.pricing.androidIdrCheckout).toBeNull()
    expect(collectKeyPaths(EN_CONTENT)).toEqual(collectKeyPaths(ID_CONTENT))

    expect(ID_CONTENT.solutions.downloader.hero.macArchNote).toBe('Apple Silicon (M1-M5)')
    expect(EN_CONTENT.solutions.downloader.hero.macArchNote).toBe('Apple Silicon (M1-M5)')
    expect(EN_CONTENT.solutions.downloader.hero.ctaAndroid).toBe('Get it on Google Play')
    expect(EN_CONTENT.solutions.downloader.hero.androidBadge).toBe('Google Play')

    // Reactive useCoreSeo updates title, description, canonical, ogUrl, and ogLocale when locale switches
    interface CapturedHeadPayload {
      link: Array<{ rel: string; href: string; hreflang?: string }>
      meta?: Array<{ property: string; content: string }>
    }
    interface CapturedSeoMeta {
      title: () => string
      description: () => string
      ogTitle: () => string
      ogDescription: () => string
      ogUrl: () => string
      ogLocale: () => string
    }

    const activeLocale = ref<'id' | 'en'>('id')
    let headGetter: (() => CapturedHeadPayload) | null = null
    let seoMetaInput: CapturedSeoMeta | null = null

    vi.stubGlobal('useRoute', () => ({ path: '/products/downloader' }))
    vi.stubGlobal('useCoreI18n', () => ({ locale: activeLocale }))
    vi.stubGlobal('useSiteOrigin', () => ref('https://coreasia.id'))
    vi.stubGlobal('useHead', (fn: () => CapturedHeadPayload) => {
      headGetter = fn
    })
    vi.stubGlobal('useSeoMeta', (meta: CapturedSeoMeta) => {
      seoMetaInput = meta
    })

    useCoreSeo({
      title: () =>
        activeLocale.value === 'en'
          ? EN_CONTENT.solutions.downloader.title
          : ID_CONTENT.solutions.downloader.title,
      description: () =>
        activeLocale.value === 'en'
          ? EN_CONTENT.solutions.downloader.description
          : ID_CONTENT.solutions.downloader.description,
      path: '/products/downloader',
    })

    expect(seoMetaInput!.title()).toBe(ID_CONTENT.solutions.downloader.title)
    expect(seoMetaInput!.ogLocale()).toBe('id_ID')
    expect(seoMetaInput!.ogUrl()).toBe('https://coreasia.id/products/downloader')
    expect(headGetter!().link[0]).toEqual({
      rel: 'canonical',
      href: 'https://coreasia.id/products/downloader',
    })

    // Client-side switch to ?lang=en
    activeLocale.value = 'en'
    expect(seoMetaInput!.title()).toBe(EN_CONTENT.solutions.downloader.title)
    expect(seoMetaInput!.ogTitle()).toBe(EN_CONTENT.solutions.downloader.title)
    expect(seoMetaInput!.ogDescription()).toBe(EN_CONTENT.solutions.downloader.description)
    expect(seoMetaInput!.ogLocale()).toBe('en_US')
    expect(seoMetaInput!.ogUrl()).toBe('https://coreasia.id/products/downloader?lang=en')
    expect(headGetter!().link[0]).toEqual({
      rel: 'canonical',
      href: 'https://coreasia.id/products/downloader?lang=en',
    })

    // Plain string callers remain backward-compatible
    useCoreSeo({
      title: 'Static Title',
      description: 'Static Description',
      path: '/about',
    })
    expect(seoMetaInput!.title()).toBe('Static Title')
    expect(seoMetaInput!.description()).toBe('Static Description')

    // Verify downloader.vue wires reactive SEO, gateway params, English demo video, Apple Silicon note & non-auto-opened showApkGuide
    const downloaderVue = readLandingFile('pages/products/downloader.vue')
    expect(downloaderVue).toContain('title: () => pageTitle.value')
    expect(downloaderVue).toContain('description: () => pageDescription.value')
    expect(downloaderVue).toContain('https://assets.coreasia.id/media/cadm-demo-en-16x9.mp4')
    expect(downloaderVue).toContain('https://assets.coreasia.id/media/cadm-demo-en-poster-16x9.jpg')
    expect(downloaderVue).toContain('https://assets.coreasia.id/media/cadm-sinema-97-suara-16x9.mp4')
    expect(downloaderVue).toContain('https://assets.coreasia.id/media/cadm-sinema-97-sampul-16x9.jpg')
    expect(downloaderVue).toContain('solutions.downloader.hero.macArchNote')
    expect(downloaderVue).not.toMatch(/watch\s*\(\s*os\b/)

    // Verify sitemap includes /products/downloader?lang=en
    const nuxtConfig = readLandingFile('nuxt.config.ts')
    expect(nuxtConfig).toContain("'/products/downloader?lang=en'")
  })

  it('(f) contains zero stale "three days" or "Windows (Beta)" strings and zero em-dashes or AI buzzwords in English CADM copy', () => {
    const privacyStrings = collectStrings(EN_CONTENT.legal.downloaderPrivacy).join('\n')
    expect(privacyStrings).not.toMatch(/three days/i)
    expect(privacyStrings).not.toContain('Windows (Beta)')

    const allEnStrings = collectStrings(EN_CONTENT).join('\n')
    expect(allEnStrings).not.toMatch(/three days/i)
    expect(allEnStrings).not.toContain('Windows (Beta)')

    const cadEnStrings = [
      ...collectStrings(EN_CONTENT.productsPage.macApps[0]),
      ...collectStrings(EN_CONTENT.solutions.downloader),
      ...collectStrings(EN_CONTENT.portfolio.items[3]),
      ...collectStrings(EN_CONTENT.legal.downloaderPrivacy),
      ...collectStrings(EN_CONTENT.legal.downloaderTerms),
      ...collectStrings(EN_CONTENT.legal.downloaderFaq),
      ...collectStrings(EN_CONTENT.legal.downloaderChangelog),
    ]
    const bannedBuzzwords = /\b(?:seamless|game-changer|revolutionary)\b/i
    for (const s of cadEnStrings) {
      expect(s).not.toContain('—')
      expect(s).not.toMatch(bannedBuzzwords)
    }
  })
})
