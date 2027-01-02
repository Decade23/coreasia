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
import { CAD_LINKS, DOWNLOADS } from '~/utils/constants'
import EN_CONTENT from '~/utils/content.en'
import ID_CONTENT from '~/utils/content.id'
import { buildLocalePath } from '~/utils/i18n'
import {
  buildAndroidPlayStoreUrl,
  buildCadmLandingPreviewHtml,
  buildCadmPreviewHtml,
  buildEnCadmLandingTarget,
  isSocialPreviewBot,
} from '../server/lib/dl/cadm-download'
import dlPlatformGetHandler from '../server/routes/dl/[platform].get'
import dlPlatformHeadHandler from '../server/routes/dl/[platform].head'
import enCadmGetHandler from '../server/routes/en/cadm.get'
import enCadmHeadHandler from '../server/routes/en/cadm.head'
import enDlPlatformGetHandler from '../server/routes/en/dl/[platform].get'
import enDlPlatformHeadHandler from '../server/routes/en/dl/[platform].head'

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..')
const readLandingFile = (relPath: string) => readFileSync(resolve(ROOT, relPath), 'utf8')

const CADM_PRODUCT_OG_RE =
  /<meta property="og:image" content="https:\/\/coreasia\.id\/og\/page\/en\/products\/downloader\.png\?v=[0-9a-f]{8}">/
const cadmDlOgRegex = (locale: 'id' | 'en', platform: string) =>
  new RegExp(
    `<meta property="og:image" content="https://coreasia\\.id/og/page/${locale}/dl/${platform}\\.png\\?v=[0-9a-f]{8}">`,
  )
const HUMAN_CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
const BOT_META_UA =
  'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)'

function createCadmRoutesTestApp() {
  const app = h3.createApp()
  const router = h3.createRouter()
  router.get('/en/cadm', enCadmGetHandler)
  router.head('/en/cadm', enCadmHeadHandler)
  router.get('/en/dl/:platform', enDlPlatformGetHandler)
  router.head('/en/dl/:platform', enDlPlatformHeadHandler)
  router.get('/dl/:platform', dlPlatformGetHandler)
  router.head('/dl/:platform', dlPlatformHeadHandler)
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

function assertNoStoreHeaders(res: Response) {
  expect(res.headers.get('cache-control')).toBe('private, no-store, max-age=0')
  expect(res.headers.get('cdn-cache-control')).toBe('no-store')
  expect(res.headers.get('vary')).toBe('User-Agent')
  expect(res.headers.get('x-content-type-options')).toBe('nosniff')
}

describe('CADM Global English OpenGraph, server routes (GET + HEAD), locale persistence, Copy Audit & Modern Web Guidance', () => {
  const webHandler = createCadmRoutesTestApp()

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('(a) emits distinct og:url for /en/dl/* vs /dl/*?lang=en vs /dl/* with product OG image and < 2048 bytes', async () => {
    for (const platform of ['mac', 'windows', 'android'] as const) {
      const htmlDlEn = buildCadmPreviewHtml(platform, { lang: 'en' }, '/dl')
      const htmlFromBool = buildCadmPreviewHtml(platform, true)
      expect(htmlFromBool).toBe(htmlDlEn)
      expect(Buffer.byteLength(htmlDlEn, 'utf8')).toBeLessThan(2048)
      expect(htmlDlEn).toContain('<html lang="en">')
      expect(htmlDlEn).toContain('<meta property="og:locale" content="en_US">')
      expect(htmlDlEn).toContain(
        `<meta property="og:url" content="https://coreasia.id/dl/${platform}?lang=en">`,
      )
      expect(htmlDlEn).toContain(
        '<link rel="canonical" href="https://coreasia.id/products/downloader?lang=en">',
      )
      expect(htmlDlEn).toMatch(cadmDlOgRegex('en', platform))
      expect(htmlDlEn).not.toContain('/social/og-image.png')

      const htmlEnPrefix = buildCadmPreviewHtml(platform, {}, '/en/dl')
      expect(Buffer.byteLength(htmlEnPrefix, 'utf8')).toBeLessThan(2048)
      expect(htmlEnPrefix).toContain('<html lang="en">')
      expect(htmlEnPrefix).toContain('<meta property="og:locale" content="en_US">')
      expect(htmlEnPrefix).toContain(
        `<meta property="og:url" content="https://coreasia.id/en/dl/${platform}">`,
      )
      expect(htmlEnPrefix).toContain(
        '<link rel="canonical" href="https://coreasia.id/products/downloader?lang=en">',
      )
      expect(htmlEnPrefix).toMatch(cadmDlOgRegex('en', platform))

      const htmlId = buildCadmPreviewHtml(platform)
      expect(Buffer.byteLength(htmlId, 'utf8')).toBeLessThan(2048)
      expect(htmlId).toContain('<html lang="id">')
      expect(htmlId).toContain('<meta property="og:locale" content="id_ID">')
      expect(htmlId).toContain(`<meta property="og:url" content="https://coreasia.id/dl/${platform}">`)
      expect(htmlId).toContain('<link rel="canonical" href="https://coreasia.id/products/downloader">')
      expect(htmlId).toMatch(cadmDlOgRegex('id', platform))
    }
  })

  it('(b) serves GET + HEAD on /en/dl/{mac,windows,android} and /dl/{mac,windows,android} for bots (200 < 2KB) vs humans (302)', async () => {
    const expectedHumanTargets: Record<'mac' | 'windows' | 'android', string> = {
      mac: DOWNLOADS.mac,
      windows: DOWNLOADS.windows,
      android: DOWNLOADS.androidPlayStore,
    }

    for (const platform of ['mac', 'windows', 'android'] as const) {
      // Bot GET on /en/dl/{platform}
      const botGet = await webHandler(
        new Request(`http://localhost/en/dl/${platform}`, {
          headers: { 'user-agent': BOT_META_UA },
        }),
      )
      expect(botGet.status).toBe(200)
      assertNoStoreHeaders(botGet)
      expect(botGet.headers.get('x-robots-tag')).toBe('noindex, nofollow')
      const botHtml = await botGet.text()
      expect(Buffer.byteLength(botHtml, 'utf8')).toBeLessThan(2048)
      expect(botHtml).toContain(`<meta property="og:url" content="https://coreasia.id/en/dl/${platform}">`)
      expect(botHtml).toMatch(cadmDlOgRegex('en', platform))
      expect(botHtml).toContain('<link rel="canonical" href="https://coreasia.id/products/downloader?lang=en">')

      // Bot HEAD on /en/dl/{platform}
      const botHead = await webHandler(
        new Request(`http://localhost/en/dl/${platform}`, {
          method: 'HEAD',
          headers: { 'user-agent': BOT_META_UA },
        }),
      )
      expect(botHead.status).toBe(200)
      assertNoStoreHeaders(botHead)
      expect(await botHead.text()).toBe('')

      // Human GET + HEAD on /en/dl/{platform}
      for (const method of ['GET', 'HEAD'] as const) {
        const humanRes = await webHandler(
          new Request(`http://localhost/en/dl/${platform}`, {
            method,
            headers: { 'user-agent': HUMAN_CHROME_UA },
            redirect: 'manual',
          }),
        )
        expect(humanRes.status).toBe(302)
        assertNoStoreHeaders(humanRes)
        expect(humanRes.headers.get('location')).toBe(expectedHumanTargets[platform])
      }

      // Bot GET + HEAD on /dl/{platform}?lang=en emits /dl/{platform}?lang=en og:url
      const dlBotGet = await webHandler(
        new Request(`http://localhost/dl/${platform}?lang=en`, {
          headers: { 'user-agent': 'Twitterbot/1.0' },
        }),
      )
      expect(dlBotGet.status).toBe(200)
      assertNoStoreHeaders(dlBotGet)
      const dlBotHtml = await dlBotGet.text()
      expect(dlBotHtml).toContain(
        `<meta property="og:url" content="https://coreasia.id/dl/${platform}?lang=en">`,
      )

      const dlHumanHead = await webHandler(
        new Request(`http://localhost/dl/${platform}`, {
          method: 'HEAD',
          headers: { 'user-agent': HUMAN_CHROME_UA },
          redirect: 'manual',
        }),
      )
      expect(dlHumanHead.status).toBe(302)
      assertNoStoreHeaders(dlHumanHead)
      expect(dlHumanHead.headers.get('location')).toBe(expectedHumanTargets[platform])
    }

    // Android ?direct=1 fallback to R2 APK
    const humanApkRes = await webHandler(
      new Request('http://localhost/en/dl/android?direct=1', {
        headers: { 'user-agent': HUMAN_CHROME_UA },
        redirect: 'manual',
      }),
    )
    expect(humanApkRes.status).toBe(302)
    expect(humanApkRes.headers.get('location')).toBe(DOWNLOADS.android)
  })

  it('(c) serves < 2KB 200 OK English OpenGraph HTML to social preview bots and 302 Found to humans on GET + HEAD /en/cadm', async () => {
    expect(buildEnCadmLandingTarget()).toBe('/products/downloader?lang=en')

    const previewHtml = buildCadmLandingPreviewHtml({ utm_source: 'threads' })
    expect(Buffer.byteLength(previewHtml, 'utf8')).toBeLessThan(2048)
    expect(previewHtml).toContain('<html lang="en">')
    expect(previewHtml).toContain('<meta property="og:locale" content="en_US">')
    expect(previewHtml).toContain('<meta property="og:url" content="https://coreasia.id/en/cadm">')
    expect(previewHtml).toContain(
      '<link rel="canonical" href="https://coreasia.id/products/downloader?lang=en">',
    )
    expect(previewHtml).toMatch(CADM_PRODUCT_OG_RE)
    expect(previewHtml).not.toContain('/social/og-image.png')

    // Bot GET on /en/cadm
    const botGet = await webHandler(
      new Request('http://localhost/en/cadm?utm_source=threads', {
        headers: { 'user-agent': 'Discordbot/2.0' },
      }),
    )
    expect(botGet.status).toBe(200)
    assertNoStoreHeaders(botGet)
    const botBody = await botGet.text()
    expect(Buffer.byteLength(botBody, 'utf8')).toBeLessThan(2048)
    expect(botBody).toContain('<meta property="og:url" content="https://coreasia.id/en/cadm">')
    expect(botBody).toMatch(CADM_PRODUCT_OG_RE)

    // Bot HEAD on /en/cadm
    const botHead = await webHandler(
      new Request('http://localhost/en/cadm', {
        method: 'HEAD',
        headers: { 'user-agent': 'Slackbot-LinkExpanding 1.0' },
      }),
    )
    expect(botHead.status).toBe(200)
    assertNoStoreHeaders(botHead)
    expect(await botHead.text()).toBe('')

    // Human GET + HEAD on /en/cadm
    for (const method of ['GET', 'HEAD'] as const) {
      const humanRes = await webHandler(
        new Request('http://localhost/en/cadm?utm_source=bluesky&utm_campaign=launch&lang=id', {
          method,
          headers: { 'user-agent': HUMAN_CHROME_UA },
          redirect: 'manual',
        }),
      )
      expect(humanRes.status).toBe(302)
      assertNoStoreHeaders(humanRes)
      expect(humanRes.headers.get('location')).toBe(
        '/products/downloader?utm_source=bluesky&utm_campaign=launch&lang=en',
      )
    }
  })

  it('(d) rejects invalid platforms (404), XSS, CRLF, forged Play referrer keys, empty UA, and 8KB UA safely', async () => {
    // 1. Negative 404 on unsupported platforms (GET + HEAD)
    for (const badPath of ['/en/dl/linux', '/en/dl/ios', '/dl/solaris']) {
      for (const method of ['GET', 'HEAD'] as const) {
        const res404 = await webHandler(
          new Request(`http://localhost${badPath}`, {
            method,
            headers: { 'user-agent': HUMAN_CHROME_UA },
            redirect: 'manual',
          }),
        )
        expect(res404.status, `${method} ${badPath}`).toBe(404)
        assertNoStoreHeaders(res404)
      }
    }

    // 2. Negative XSS on /en/cadm (both bot HTML and human redirect) and /en/dl/android
    const xssQuery = 'utm_source=%22%3E%3Cscript%3Ealert(1)%3C%2Fscript%3E&ref=%3Cimg%20onerror%3Dalert(1)%3E'
    const xssBotRes = await webHandler(
      new Request(`http://localhost/en/cadm?${xssQuery}`, {
        headers: { 'user-agent': BOT_META_UA },
      }),
    )
    expect(xssBotRes.status).toBe(200)
    const xssHtml = await xssBotRes.text()
    expect(xssHtml).not.toContain('<script>')
    expect(xssHtml).not.toContain('onerror=alert')
    expect(xssHtml).not.toContain('"><script')
    expect(xssHtml).not.toContain('alert(1)')

    const xssHumanRes = await webHandler(
      new Request(`http://localhost/en/cadm?${xssQuery}`, {
        headers: { 'user-agent': HUMAN_CHROME_UA },
        redirect: 'manual',
      }),
    )
    expect(xssHumanRes.status).toBe(302)
    const xssLoc = xssHumanRes.headers.get('location')!
    expect(xssLoc).not.toMatch(/[<>"'()]/)
    expect(xssLoc).toBe('/products/downloader?utm_source=scriptalert1script&ref=imgonerroralert1&lang=en')

    // 3. Negative CRLF injection on Play Store referrer
    const crlfRes = await webHandler(
      new Request('http://localhost/en/dl/android?referrer=%0d%0aSet-Cookie:evil=1', {
        headers: { 'user-agent': HUMAN_CHROME_UA },
        redirect: 'manual',
      }),
    )
    expect(crlfRes.status).toBe(302)
    const crlfLoc = crlfRes.headers.get('location')!
    expect(crlfLoc).not.toMatch(/[\r\n]|%0[da]/i)
    expect(crlfLoc).not.toContain('Set-Cookie')
    expect(crlfLoc).toBe(DOWNLOADS.androidPlayStore)

    // 4. Forged ?referrer=gclid%3Devil%26evil%3D1&utm_source=threads strips forged keys & keeps utm_source
    const forgedUrl = buildAndroidPlayStoreUrl({
      referrer: 'gclid=evil&evil=1',
      utm_source: 'threads',
    })
    expect(forgedUrl).toBe(`${DOWNLOADS.androidPlayStore}&referrer=${encodeURIComponent('utm_source=threads')}`)
    expect(forgedUrl).not.toContain('gclid')
    expect(forgedUrl).not.toContain('evil')

    const mixedReferrerUrl = buildAndroidPlayStoreUrl({
      referrer: 'utm_source=reddit&utm_campaign=global_2027&gclid=forged&script=<svg/onload=1>',
    })
    expect(mixedReferrerUrl).toBe(
      `${DOWNLOADS.androidPlayStore}&referrer=${encodeURIComponent('utm_source=reddit&utm_campaign=global_2027')}`,
    )

    const forgedRouteRes = await webHandler(
      new Request(
        'http://localhost/en/dl/android?referrer=gclid%3Devil%26evil%3D1&utm_source=threads',
        {
          headers: { 'user-agent': HUMAN_CHROME_UA },
          redirect: 'manual',
        },
      ),
    )
    expect(forgedRouteRes.status).toBe(302)
    expect(forgedRouteRes.headers.get('location')).toBe(
      `${DOWNLOADS.androidPlayStore}&referrer=${encodeURIComponent('utm_source=threads')}`,
    )

    // 5. Empty User-Agent & 8KB oversized User-Agent
    const emptyUaRes = await webHandler(
      new Request('http://localhost/en/cadm', {
        headers: { 'user-agent': '' },
        redirect: 'manual',
      }),
    )
    expect(emptyUaRes.status).toBe(302)
    expect(emptyUaRes.headers.get('location')).toBe('/products/downloader?lang=en')

    const hugeHumanUa = `Mozilla/5.0 ${'X'.repeat(8192)}`
    expect(isSocialPreviewBot(hugeHumanUa)).toBe(false)
    const hugeUaRes = await webHandler(
      new Request('http://localhost/en/dl/mac', {
        headers: { 'user-agent': hugeHumanUa },
        redirect: 'manual',
      }),
    )
    expect(hugeUaRes.status).toBe(302)
    expect(hugeUaRes.headers.get('location')).toBe(DOWNLOADS.mac)

    // Bot token buried past 2048-byte cap is ignored cleanly without ReDoS
    const buriedBotUa = `${'A'.repeat(4096)} twitterbot/1.0`
    expect(isSocialPreviewBot(buriedBotUa)).toBe(false)
  })

  it('(e) detects Cardyb/1.0, bsky, Applebot/0.1, Mastodon, and redditbot UAs without matching AppleWebKit', () => {
    const crawlerUas = [
      'Cardyb/1.0 (+https://bsky.app)',
      'bsky-link-unfurler/1.0',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)',
      'http.rb/5.1.1 (Mastodon/4.2.10; +https://mastodon.social/)',
      'Mozilla/5.0 (compatible; redditbot/1.0; +http://www.reddit.com/feedback)',
    ]
    for (const ua of crawlerUas) {
      expect(isSocialPreviewBot(ua), `expected preview bot for UA: ${ua}`).toBe(true)
    }
    expect(
      isSocialPreviewBot(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
      ),
    ).toBe(false)
  })

  it('(f) persists ?lang=en across internal navigation via buildLocalePath, locale-sticky plugin, and CADM <NuxtLink>s', async () => {
    // Pure buildLocalePath checks
    for (const link of [
      CAD_LINKS.product,
      CAD_LINKS.faq,
      CAD_LINKS.changelog,
      CAD_LINKS.recover,
      CAD_LINKS.terms,
      CAD_LINKS.privacy,
      CAD_LINKS.refund,
      '/products/pantau',
      '/products/build',
      '/products',
    ]) {
      expect(buildLocalePath(link, 'en')).toBe(`${link}?lang=en`)
      expect(buildLocalePath(link, 'id')).toBe(link)
      // Idempotent when ?lang=en is already attached
      expect(buildLocalePath(`${link}?lang=en`, 'en')).toBe(`${link}?lang=en`)
    }
    expect(buildLocalePath('/products/downloader?utm_source=threads#harga', 'en')).toBe(
      '/products/downloader?utm_source=threads&lang=en#harga',
    )
    expect(buildLocalePath('#harga', 'en')).toBe('#harga')
    expect(buildLocalePath('mailto:hello@coreasia.id', 'en')).toBe('mailto:hello@coreasia.id')
    expect(buildLocalePath('https://play.google.com/store', 'en')).toBe('https://play.google.com/store')
    // ID-only articles must NOT receive ?lang=en
    expect(buildLocalePath('/artikel/biaya-website', 'en')).toBe('/artikel/biaya-website')

    // Verify plugins/locale-sticky.client.ts persists ?lang=en on arrival & re-attaches ?lang=en on internal navigation
    let suspenseHook: (() => void) | null = null
    let beforeEachGuard: ((to: { path: string; query: Record<string, unknown>; hash: string }) => unknown) | null =
      null
    const replaceSpy = vi.fn()
    const cookieRef = ref<string | undefined>(undefined)
    const currentRoute = {
      path: '/products/downloader',
      query: { lang: 'en' } as Record<string, unknown>,
      hash: '',
    }
    const storage = new Map<string, string>()

    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => storage.set(k, v),
      },
    })
    vi.stubGlobal('useRoute', () => currentRoute)
    vi.stubGlobal('useRouter', () => ({
      replace: replaceSpy,
      beforeEach: (fn: typeof beforeEachGuard) => {
        beforeEachGuard = fn
      },
    }))
    vi.stubGlobal('defineNuxtPlugin', (p: unknown) => p)
    vi.stubGlobal('useCookie', () => cookieRef)

    // Invoke plugin registration
    const localeStickyPlugin = (await import('~/plugins/locale-sticky.client')).default as unknown as (app: {
      hook: (name: string, cb: () => void) => void
    }) => void
    localeStickyPlugin({
      hook: (name, cb) => {
        if (name === 'app:suspense:resolve') suspenseHook = cb
      },
    })
    expect(suspenseHook).not.toBeNull()

    // 1) Landing directly on /products/downloader?lang=en persists 'en' to cookie + localStorage
    suspenseHook!()
    expect(cookieRef.value).toBe('en')
    expect(storage.get('coreasia-locale')).toBe('en')
    expect(replaceSpy).not.toHaveBeenCalled()
    expect(beforeEachGuard).not.toBeNull()

    // 2) Navigating client-side to /downloader/faq without ?lang automatically preserves ?lang=en
    const redirected = beforeEachGuard!({ path: '/downloader/faq', query: {}, hash: '' })
    expect(redirected).toEqual({
      path: '/downloader/faq',
      query: { lang: 'en' },
      hash: '',
    })

    // 3) Navigating to ID-only /artikel or /console is NOT redirected to ?lang=en
    expect(beforeEachGuard!({ path: '/artikel/biaya-website', query: {}, hash: '' })).toBeUndefined()
    expect(beforeEachGuard!({ path: '/console/cad', query: {}, hash: '' })).toBeUndefined()

    // 4) Explicitly visiting ?lang=id updates persisted preference back to 'id'
    expect(beforeEachGuard!({ path: '/products/downloader', query: { lang: 'id' }, hash: '' })).toBeUndefined()
    expect(cookieRef.value).toBe('id')
    expect(storage.get('coreasia-locale')).toBe('id')
    expect(beforeEachGuard!({ path: '/downloader/faq', query: {}, hash: '' })).toBeUndefined()

    // Verify template wiring in downloader.vue, changelog.vue, faq.vue, and checkout.vue
    const downloaderVue = readLandingFile('pages/products/downloader.vue')
    expect(downloaderVue).toContain('localePath(CAD_LINKS.faq)')
    expect(downloaderVue).toContain('localePath(CAD_LINKS.changelog)')
    expect(downloaderVue).toContain('localePath(CAD_LINKS.recover)')
    expect(downloaderVue).toContain('localePath(CAD_LINKS.terms)')
    expect(downloaderVue).toContain('localePath(CAD_LINKS.privacy)')
    expect(downloaderVue).toContain('localePath(CAD_LINKS.refund)')
    expect(downloaderVue).toContain('localePath(item.to)')
    expect(downloaderVue).toContain('<a href="#harga"')

    const changelogVue = readLandingFile('pages/downloader/changelog.vue')
    expect(changelogVue).toContain('localePath(CAD_LINKS.product)')
    expect(changelogVue).toContain('localePath(CAD_LINKS.faq)')

    const faqVue = readLandingFile('pages/downloader/faq.vue')
    expect(faqVue).toContain('localePath(CAD_LINKS.product)')
    expect(faqVue).toContain('localePath(CAD_LINKS.recover)')
  })

  it('(g) routes Android primary CTA to Google Play gateway /dl/android with utm_* + lang=en and secondary directApkUrl', () => {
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

  it('(h) satisfies ca-design-craft Copy Audit Pass 10 Cek in content.en.ts and content.id.ts', () => {
    expect(EN_CONTENT.solutions.downloader.pricing.idrCheckout).toBeNull()
    expect(EN_CONTENT.solutions.downloader.pricing.androidIdrCheckout).toBeNull()
    expect(collectKeyPaths(EN_CONTENT)).toEqual(collectKeyPaths(ID_CONTENT))

    // Brand name & CADM alias present in title, kicker, and hero.subtitle in BOTH locales
    for (const content of [EN_CONTENT, ID_CONTENT]) {
      expect(content.solutions.downloader.title).toContain('CoreAsia Download Manager (CADM)')
      expect(content.solutions.downloader.kicker).toContain('CoreAsia Download Manager (CADM)')
      expect(content.solutions.downloader.hero.subtitle).toContain('CoreAsia Download Manager (CADM)')
    }

    // directApkGuide Step 1 names the actual rendered Direct APK links instead of stale button labels
    const enStep1 = EN_CONTENT.solutions.downloader.directApkGuide.steps[0]!.body
    expect(enStep1).toContain('"Direct APK"')
    expect(enStep1).toContain('"Or download Direct APK (.apk)"')
    expect(enStep1).not.toContain('Download for Android (APK)')

    const idStep1 = ID_CONTENT.solutions.downloader.directApkGuide.steps[0]!.body
    expect(idStep1).toContain('"Direct APK"')
    expect(idStep1).toContain('"Atau unduh Direct APK (.apk)"')
    expect(idStep1).not.toContain('Unduh untuk Android (APK)')

    // ID solutions.downloader glossary & natural microcopy audit
    const idDownloaderStrings = collectStrings(ID_CONTENT.solutions.downloader)
    const idDownloaderJoined = idDownloaderStrings.join('\n')
    expect(idDownloaderJoined).toContain('Masa tenggang tanpa internet 14 hari')
    expect(idDownloaderJoined).not.toMatch(/\bluring\b/i)
    expect(idDownloaderJoined).not.toMatch(/\bberkas\b/i)
    expect(idDownloaderJoined).not.toMatch(/\btautan\b/i)
    expect(idDownloaderJoined).not.toContain('CoreAsia Downloader')
    expect(idDownloaderJoined).toMatch(/\bfile\b/i)
    expect(idDownloaderJoined).toMatch(/\blink\b/i)

    // Localized ID pricing plan names & legal labels
    expect(ID_CONTENT.solutions.downloader.pricing.plans.map(p => p.name)).toEqual([
      'Uji Coba Gratis',
      'Lisensi Desktop',
      'Lisensi Android',
    ])
    expect(ID_CONTENT.solutions.downloader.cta.termsLabel).toBe('Ketentuan')
    expect(ID_CONTENT.solutions.downloader.cta.privacyLabel).toBe('Privasi')
    expect(ID_CONTENT.solutions.downloader.cta.refundLabel).toBe('Pengembalian Dana')

    // Zero 'CoreAsia Downloader' drift or 24-stream claims in EN or ID CADM copy
    const allCadStrings = [
      ...collectStrings(EN_CONTENT.solutions.downloader),
      ...idDownloaderStrings,
      ...collectStrings(EN_CONTENT.legal.downloaderFaq),
      ...collectStrings(ID_CONTENT.legal.downloaderFaq),
    ]
    for (const s of allCadStrings) {
      expect(s).not.toContain('CoreAsia Downloader')
      expect(s).not.toMatch(/\b24(?:-|\s+)(?:parallel\s+)?(?:streams?|connections?|jalur|koneksi)\b/i)
    }
  })

  it('(i) enforces Modern Web Guidance a11y, reactive SEO (twitterImageAlt), locale-aware JSON-LD, and regional Google Ads CSP', () => {
    // Reactive useCoreSeo including twitterImageAlt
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
      ogImageAlt: () => string
      twitterImageAlt: () => string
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
    expect(seoMetaInput!.twitterImageAlt()).toBe(ID_CONTENT.solutions.downloader.title)
    expect(seoMetaInput!.ogLocale()).toBe('id_ID')
    expect(seoMetaInput!.ogUrl()).toBe('https://coreasia.id/products/downloader')
    expect(headGetter!().link[0]).toEqual({
      rel: 'canonical',
      href: 'https://coreasia.id/products/downloader',
    })

    activeLocale.value = 'en'
    expect(seoMetaInput!.title()).toBe(EN_CONTENT.solutions.downloader.title)
    expect(seoMetaInput!.twitterImageAlt()).toBe(EN_CONTENT.solutions.downloader.title)
    expect(seoMetaInput!.ogLocale()).toBe('en_US')
    expect(seoMetaInput!.ogUrl()).toBe('https://coreasia.id/products/downloader?lang=en')

    // Verify downloader.vue & changelog.vue Modern Web Guidance + a11y + JSON-LD enhancements
    const downloaderVue = readLandingFile('pages/products/downloader.vue')
    expect(downloaderVue).toContain('width="1280"')
    expect(downloaderVue).toContain('height="720"')
    expect(downloaderVue).toContain('aria-details="cadm-video-walkthrough"')
    expect(downloaderVue).toContain('prefers-reduced-motion: reduce')
    expect(downloaderVue).toContain(':aria-pressed="showcaseTheme === \'dark\'"')
    expect(downloaderVue).toContain(':aria-pressed="showcaseTheme === \'light\'"')
    expect(downloaderVue).toContain('min-h-11')
    expect((downloaderVue.match(/<svg[\s\S]*?aria-hidden="true"/g) || []).length).toBe(6)
    expect(downloaderVue).toMatch(/<h2[^>]*>\s*\{\{\s*t\('solutions\.downloader\.related\.title'\)\s*\}\}\s*<\/h2>/)
    expect(downloaderVue).toContain("name: 'CoreAsia Download Manager (CADM)'")
    expect(downloaderVue).toContain('description: () => pageDescription.value')
    expect(downloaderVue).toContain('stringifyJsonLd(')
    expect(downloaderVue).toContain("'https://coreasia.id/products/downloader?lang=en'")

    const changelogVue = readLandingFile('pages/downloader/changelog.vue')
    expect(changelogVue).toContain("primaryDl.os === 'android' ? 'lucide:external-link' : 'lucide:arrow-down-to-line'")
    expect(changelogVue).toContain(":target=\"primaryDl.os === 'android' ? '_blank' : undefined\"")

    // Verify nuxt.config.ts regional Google Ads ccTLDs in both img-src and connect-src
    const nuxtConfig = readLandingFile('nuxt.config.ts')
    expect(nuxtConfig).toContain("'/products/downloader?lang=en'")
    const publicRuleIdx = nuxtConfig.indexOf("'/**':")
    const publicRuleSlice = nuxtConfig.slice(publicRuleIdx, nuxtConfig.indexOf("'/preview/**':"))
    const cspMatch = publicRuleSlice.match(/'Content-Security-Policy':\s*`([^`]+)`/)
    expect(cspMatch).not.toBeNull()
    const directives = Object.fromEntries(
      cspMatch![1]!.split(';').map((part) => {
        const [name, ...vals] = part.trim().split(/\s+/)
        return [name, vals]
      }),
    )
    const requiredCcTlds = [
      'https://www.google.com',
      'https://www.google.co.id',
      'https://www.google.com.sg',
      'https://www.google.com.my',
      'https://www.google.com.au',
      'https://www.google.co.uk',
      'https://www.google.ca',
      'https://www.google.de',
      'https://www.google.co.in',
      'https://www.google.co.jp',
    ]
    for (const host of requiredCcTlds) {
      expect(directives['img-src'], `img-src missing ${host}`).toContain(host)
      expect(directives['connect-src'], `connect-src missing ${host}`).toContain(host)
    }
  })

  it('(j) contains zero stale "three days" or "Windows (Beta)" strings and zero em-dashes or AI buzzwords in English CADM copy', () => {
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

  it('(k) forwards ref attribution token to /dl/* gateway hrefs and enforces 44px aria-pressed FAQ filters and localePath in Header/Footer', () => {
    const gwHref = buildCadmGatewayHref(
      'android',
      { utm_source: 'threads', ref: 'founder_en' },
      { locale: 'en' },
    )
    expect(gwHref).toBe('/dl/android?utm_source=threads&ref=founder_en&lang=en')

    const faqSrc = readLandingFile('pages/downloader/faq.vue')
    expect(faqSrc).toContain(':aria-pressed="activeCategory === \'all\'"')
    expect(faqSrc).toContain(':aria-pressed="activeCategory === cat.id"')
    expect(faqSrc).toContain('min-h-11')
    expect(faqSrc).toContain('motion-reduce:transition-none')

    const headerSrc = readLandingFile('components/TheHeader.vue')
    const footerSrc = readLandingFile('components/TheFooter.vue')
    expect(headerSrc).toContain('const link = (path: string) => localePath(path)')
    expect(footerSrc).toContain('localePath(item.to)')
  })
})
