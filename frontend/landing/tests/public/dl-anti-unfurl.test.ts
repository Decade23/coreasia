import * as h3 from 'h3'
import { describe, expect, it } from 'vitest'
import { DOWNLOADS } from '~/utils/constants'
import {
  buildCadmPreviewHtml,
  isSocialPreviewBot,
  resolveCadmDownloadRequest,
} from '../../server/lib/dl/cadm-download'
import dlRouteHandler from '../../server/routes/dl/[platform].get'
import dlHeadRouteHandler from '../../server/routes/dl/[platform].head'

function createTestRouterApp() {
  const app = h3.createApp()
  const router = h3.createRouter()
  router.get('/dl/:platform', dlRouteHandler)
  router.head('/dl/:platform', dlHeadRouteHandler)
  app.use(router)
  return h3.toWebHandler(app)
}

describe('/dl/[platform] anti-unfurl route & OpenGraph preview', () => {
  const webHandler = createTestRouterApp()

  const REQUIRED_BOT_USER_AGENTS = [
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
    'Facebot Twitterbot/1.0',
    'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
    'Twitterbot/1.0',
    'WhatsApp/2.24.25.77 A',
    'TelegramBot (like TwitterBot)',
    'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
    'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
  ]

  const HUMAN_USER_AGENTS = [
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Edg/131.0.0.0',
    'Mozilla/5.0 (Linux; Android 15; SM-A566B) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
    // Real humans tapping inside Instagram / Facebook mobile in-app webviews MUST still get 302
    'Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537.36 [FB_IAB/FB4A;FBAV/490.0.0.0]',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) Instagram 361.0.0.0 Mobile',
  ]

  it('detects all social preview crawlers without false-positiving human in-app browsers', () => {
    for (const ua of REQUIRED_BOT_USER_AGENTS) {
      expect(isSocialPreviewBot(ua), `expected bot: ${ua}`).toBe(true)
    }
    for (const ua of HUMAN_USER_AGENTS) {
      expect(isSocialPreviewBot(ua), `expected human: ${ua}`).toBe(false)
    }
    expect(isSocialPreviewBot('')).toBe(false)
    expect(isSocialPreviewBot(undefined)).toBe(false)
  })

  it('serves < 2 KB 200 OK OpenGraph HTML (without meta-refresh or binary redirect) to social crawlers', async () => {
    for (const platform of ['mac', 'windows', 'android'] as const) {
      for (const ua of REQUIRED_BOT_USER_AGENTS) {
        const res = await webHandler(
          new Request(`http://localhost/dl/${platform}?utm_source=threads`, {
            headers: { 'user-agent': ua },
          }),
        )
        expect(res.status).toBe(200)
        expect(res.headers.get('location')).toBeNull()
        expect(res.headers.get('content-type')).toContain('text/html')
        expect(res.headers.get('cache-control')).toBe('private, no-store, max-age=0')
        expect(res.headers.get('cdn-cache-control')).toBe('no-store')
        expect(res.headers.get('vary')).toBe('User-Agent')
        expect(res.headers.get('x-content-type-options')).toBe('nosniff')

        const html = await res.text()
        const byteLen = Buffer.byteLength(html, 'utf8')
        expect(byteLen).toBeGreaterThan(300)
        expect(byteLen).toBeLessThan(2048)
        expect(html).toContain('<meta property="og:title"')
        expect(html).toContain('<meta property="og:description"')
        expect(html).toContain(`<meta property="og:url" content="https://coreasia.id/dl/${platform}">`)
        expect(html).toMatch(
          new RegExp(`<meta property="og:image" content="https://coreasia\\.id/og/page/id/dl/${platform}\\.png\\?v=[0-9a-f]{8}">`),
        )
        expect(html).toContain('<meta property="og:image:type" content="image/png">')
        expect(html).toContain('<meta property="og:image:alt"')
        expect(html).toContain('<meta name="twitter:image:alt"')
        expect(html.toLowerCase()).not.toContain('http-equiv="refresh"')
      }
    }
  })

  it('supports English OpenGraph copy when ?lang=en is passed and stays < 2 KB', () => {
    const html = buildCadmPreviewHtml('windows', { lang: 'en' })
    expect(Buffer.byteLength(html, 'utf8')).toBeLessThan(2048)
    expect(html).toContain('<html lang="en">')
    expect(html).toContain('CADM - CoreAsia Download Manager for Windows')
    expect(html).toMatch(
      /<meta property="og:image" content="https:\/\/coreasia\.id\/og\/page\/en\/dl\/windows\.png\?v=[0-9a-f]{8}">/,
    )
  })

  it('redirects human browsers with 302 Found to R2 dmg/exe, Google Play Store (with UTM referrer), or direct APK', async () => {
    const humanUa = HUMAN_USER_AGENTS[0]!

    // 1) macOS -> R2 .dmg
    const resMac = await webHandler(
      new Request('http://localhost/dl/mac', {
        headers: { 'user-agent': humanUa },
        redirect: 'manual',
      }),
    )
    expect(resMac.status).toBe(302)
    expect(resMac.headers.get('location')).toBe(DOWNLOADS.mac)
    expect(resMac.headers.get('cache-control')).toBe('private, no-store, max-age=0')
    expect(resMac.headers.get('vary')).toBe('User-Agent')

    // 2) Windows (including /dl/win alias) -> R2 -Setup.exe
    for (const slug of ['windows', 'win']) {
      const resWin = await webHandler(
        new Request(`http://localhost/dl/${slug}`, {
          headers: { 'user-agent': humanUa },
          redirect: 'manual',
        }),
      )
      expect(resWin.status).toBe(302)
      expect(resWin.headers.get('location')).toBe(DOWNLOADS.windows)
    }

    // 3) Android default -> Google Play Store, forwarding UTM query into Play `referrer`
    const resPlay = await webHandler(
      new Request('http://localhost/dl/android?utm_source=instagram&utm_medium=social&utm_campaign=cadm_2027', {
        headers: { 'user-agent': HUMAN_USER_AGENTS[3]! },
        redirect: 'manual',
      }),
    )
    expect(resPlay.status).toBe(302)
    expect(resPlay.headers.get('location')).toBe(
      `${DOWNLOADS.androidPlayStore}&referrer=${encodeURIComponent('utm_source=instagram&utm_medium=social&utm_campaign=cadm_2027')}`,
    )

    // 4) Android without UTM -> clean Google Play Store URL
    const resPlayClean = await webHandler(
      new Request('http://localhost/dl/android', {
        headers: { 'user-agent': humanUa },
        redirect: 'manual',
      }),
    )
    expect(resPlayClean.status).toBe(302)
    expect(resPlayClean.headers.get('location')).toBe(DOWNLOADS.androidPlayStore)

    // 5) Android `?direct=1` -> R2 Direct APK fallback
    const resApk = await webHandler(
      new Request('http://localhost/dl/android?direct=1', {
        headers: { 'user-agent': humanUa },
        redirect: 'manual',
      }),
    )
    expect(resApk.status).toBe(302)
    expect(resApk.headers.get('location')).toBe(DOWNLOADS.android)
  })

  it('returns 404 Not Found with no-store for unsupported platform slugs', async () => {
    expect(resolveCadmDownloadRequest({ rawPlatform: 'ios', userAgent: 'Mozilla/5.0' })).toBeNull()

    const res404 = await webHandler(
      new Request('http://localhost/dl/ios', {
        headers: { 'user-agent': HUMAN_USER_AGENTS[0]! },
        redirect: 'manual',
      }),
    )
    expect(res404.status).toBe(404)
    expect(res404.headers.get('cache-control')).toBe('private, no-store, max-age=0')
  })
})
