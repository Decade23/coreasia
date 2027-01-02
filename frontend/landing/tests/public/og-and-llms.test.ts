import * as h3 from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HEADER_KEAMANAN_DASAR } from '../../server/lib/konsol/header'
import { buildOgCardSvg, sanitizeOgText, wrapWeightedLines } from '../../server/lib/og/card-svg'
import articleOgHandler from '../../server/routes/og/artikel/[slug].get'
import pageOgHandler from '../../server/routes/og/page/[locale]/[...key].get'
import llmsHandler from '../../server/routes/llms.txt.get'

function createOgAndLlmsTestApp() {
  const app = h3.createApp()
  const router = h3.createRouter()
  router.get('/og/page/:locale/**:key', pageOgHandler)
  router.get('/og/artikel/:slug', articleOgHandler)
  router.get('/llms.txt', llmsHandler)
  app.use(router)
  return h3.toWebHandler(app)
}

function inspectPng(bytes: Uint8Array) {
  expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const chunkType = Buffer.from(bytes.subarray(12, 16)).toString('ascii')
  expect(chunkType).toBe('IHDR')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const width = view.getUint32(16, false)
  const height = view.getUint32(20, false)
  return { width, height, byteLength: bytes.byteLength }
}

function expectSecurityHeaders(headers: Headers) {
  for (const [key, expected] of Object.entries(HEADER_KEAMANAN_DASAR)) {
    expect(headers.get(key.toLowerCase()), key).toBe(expected)
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('SVG OG card builder & WASM rasterizer routes', () => {
  const webHandler = createOgAndLlmsTestApp()

  it('sanitizes HTML, smart quotes, arrows, emojis, and XML characters while keeping bare C emblem', () => {
    const cleaned = sanitizeOgText('<b>“Website” — Prospek → Kas 🚀</b> & <script>alert(1)</script>')
    expect(cleaned).toBe('"Website" - Prospek ke Kas & alert(1)')

    const lines = wrapWeightedLines(
      'Panduan Lengkap Menghubungkan Website, Prospek WhatsApp, dan Pencatatan Usaha Harian di Satu Alur Bisnis',
      28,
      3,
    )
    expect(lines.length).toBeLessThanOrEqual(3)
    expect(lines.at(-1)).toMatch(/\.\.\.$/)

    const svg = buildOgCardSvg({
      kicker: 'ARTIKEL · BISNIS',
      title: 'Judul <script> 3 < 5 & "Kutipan"',
      subtitle: 'Subjudul bersih untuk kartu sosial.',
      chips: ['2 Januari 2027', '6 menit baca'],
      footerPath: 'coreasia.id/artikel',
    })
    expect(svg).not.toContain('<script>')
    expect(svg).toContain('3 &lt; 5 &amp; &quot;Kutipan&quot;')
    const nestedMark = svg.match(/<svg x="64" y="53"[^>]*>([\s\S]*?)<\/svg>/)
    expect(nestedMark).not.toBeNull()
    expect(nestedMark![1]).not.toContain('<rect')
  })

  it('renders 1200x630 PNG (< 100 KB) for static catalog pages in ID & EN and rejects invalid locales/keys', async () => {
    for (const path of [
      '/og/page/id/products/downloader.png',
      '/og/page/en/products/downloader.png',
      '/og/page/id/dl/mac.png',
      '/og/page/id/privasi/berkaskilat.png',
    ]) {
      const res = await webHandler(new Request(`http://localhost${path}`))
      expect(res.status, path).toBe(200)
      expect(res.headers.get('content-type')).toBe('image/png')
      expect(res.headers.get('cache-control')).toContain('s-maxage=604800')
      expectSecurityHeaders(res.headers)

      const buf = new Uint8Array(await res.arrayBuffer())
      const info = inspectPng(buf)
      expect(info.width).toBe(1200)
      expect(info.height).toBe(630)
      expect(info.byteLength).toBeGreaterThan(8_000)
      expect(info.byteLength).toBeLessThan(100_000)
    }

    const resUnsupportedEn = await webHandler(new Request('http://localhost/og/page/en/coreasia-pages/privacy.png'))
    expect(resUnsupportedEn.status).toBe(404)
    expect(resUnsupportedEn.headers.get('cache-control')).toBe('no-store')

    const resUnknown = await webHandler(new Request('http://localhost/og/page/id/tidak-ada.png'))
    expect(resUnknown.status).toBe(404)
    expect(resUnknown.headers.get('cache-control')).toBe('no-store')
  })

  it('renders dynamic CMS article OG PNG, enforces ?v=<8-hex> query firewall, and protects CDN cache during gateway errors', async () => {
    let activeGateway = 'http://gw-og-ok/api'
    vi.stubGlobal('useRuntimeConfig', () => ({
      public: {
        siteUrl: 'https://coreasia.id',
        gatewayUrl: activeGateway,
      },
    }))

    vi.stubGlobal('$fetch', async (url: string) => {
      if (url.startsWith('http://gw-og-ok/api')) {
        if (url.endsWith('/articles')) {
          return {
            data: [
              {
                slug: 'alur-bisnis-website-prospek-pencatatan-usaha',
                title: 'Alur Bisnis: Website → Prospek “WhatsApp” & Pencatatan 🚀',
                description: 'Menghubungkan situs publik, tindak lanjut sales, dan pencatatan kas.',
                seo_description: 'Cara menghubungkan website perusahaan, prospek WhatsApp, dan pencatatan usaha.',
                category: 'bisnis',
                author: 'Tim CoreAsia',
                read_time: 6,
                published_at: '2026-12-20T04:00:00Z',
                updated_at: '2026-12-21T04:00:00Z',
                content: 'Isi artikel lengkap.',
                status: 'published',
              },
            ],
            meta: { total: 1 },
          }
        }
        throw Object.assign(new Error('Not Found'), { statusCode: 404 })
      }
      throw Object.assign(new Error('Gateway Timeout'), { statusCode: 504 })
    })

    // 1) Valid CMS article request with valid 8-hex version token
    const okRes = await webHandler(
      new Request('http://localhost/og/artikel/alur-bisnis-website-prospek-pencatatan-usaha.png?v=1a2b3c4d'),
    )
    expect(okRes.status).toBe(200)
    expect(okRes.headers.get('content-type')).toBe('image/png')
    expect(okRes.headers.get('cache-control')).toContain('s-maxage=604800')
    expectSecurityHeaders(okRes.headers)
    const pngInfo = inspectPng(new Uint8Array(await okRes.arrayBuffer()))
    expect(pngInfo.width).toBe(1200)
    expect(pngInfo.height).toBe(630)
    expect(pngInfo.byteLength).toBeLessThan(100_000)

    // 2) Reject cache-busting arbitrary query params with 400 no-store
    for (const badQuery of ['?acak=1', '?v=INVALID!', '?v=123', '?v=1a2b3c4d&extra=1']) {
      const badRes = await webHandler(
        new Request(`http://localhost/og/artikel/alur-bisnis-website-prospek-pencatatan-usaha.png${badQuery}`),
      )
      expect(badRes.status, badQuery).toBe(400)
      expect(badRes.headers.get('cache-control')).toBe('no-store')
    }

    // 3) Genuine 404 slug returns 404 no-store
    const notFoundRes = await webHandler(new Request('http://localhost/og/artikel/slug-tidak-ada.png'))
    expect(notFoundRes.status).toBe(404)
    expect(notFoundRes.headers.get('cache-control')).toBe('no-store')

    // 4) Gateway outage on non-seed CMS slug returns 503 no-store + Retry-After: 30
    activeGateway = 'http://gw-og-down/api'
    const outageCmsRes = await webHandler(new Request('http://localhost/og/artikel/artikel-cms-baru.png'))
    expect(outageCmsRes.status).toBe(503)
    expect(outageCmsRes.headers.get('cache-control')).toBe('no-store')
    expect(outageCmsRes.headers.get('retry-after')).toBe('30')

    // 5) Gateway outage on authored seed slug serves split-illustration PNG (< 250 KB) with short 60s TTL
    const outageSeedRes = await webHandler(
      new Request('http://localhost/og/artikel/panduan-memilih-software-house-indonesia.png'),
    )
    expect(outageSeedRes.status).toBe(200)
    expect(outageSeedRes.headers.get('cache-control')).toBe('public, max-age=60, s-maxage=60')
    const seedPngInfo = inspectPng(new Uint8Array(await outageSeedRes.arrayBuffer()))
    expect(seedPngInfo.width).toBe(1200)
    expect(seedPngInfo.height).toBe(630)
    expect(seedPngInfo.byteLength).toBeGreaterThan(pngInfo.byteLength)
    expect(seedPngInfo.byteLength).toBeLessThan(250_000)
  })

  it('serves llmstxt.org Markdown on GET /llms.txt and lowers CDN TTL when gateway is degraded', async () => {
    let activeGateway = 'http://gw-llms-ok/api'
    vi.stubGlobal('useRuntimeConfig', () => ({
      public: {
        siteUrl: 'https://coreasia.id',
        gatewayUrl: activeGateway,
      },
    }))

    vi.stubGlobal('$fetch', async (url: string) => {
      if (url.startsWith('http://gw-llms-ok/api')) {
        return {
          data: [
            {
              slug: 'dari-pasar-ke-warung-dua-buku-cashflow',
              title: 'Dari Pasar ke Warung: Dua Buku CashFlow',
              description: 'Memisahkan catatan uang rumah dan warung.',
              published_at: '2026-12-10T04:00:00Z',
              status: 'published',
            },
          ],
          meta: { total: 1 },
        }
      }
      throw new Error('ECONNREFUSED')
    })

    const okRes = await webHandler(new Request('http://localhost/llms.txt'))
    expect(okRes.status).toBe(200)
    expect(okRes.headers.get('content-type')).toBe('text/plain; charset=utf-8')
    expect(okRes.headers.get('cache-control')).toContain('s-maxage=3600')
    expectSecurityHeaders(okRes.headers)

    const text = await okRes.text()
    expect(text).toContain('# CoreAsia Teknologi (PT Inti Asia Teknologi)')
    expect(text).toContain('## Layanan Software Engineering B2B')
    expect(text).toContain('## Produk Perangkat Lunak')
    expect(text).toContain('CoreAsia Download Manager (CADM)')
    expect(text).toContain('RapiKontak Android')
    expect(text).toContain('BerkasKilat Android')
    expect(text).toContain('CetakKilat Android')
    expect(text).toContain('https://coreasia.id/artikel/dari-pasar-ke-warung-dua-buku-cashflow')

    activeGateway = 'http://gw-llms-down/api'
    const degradedRes = await webHandler(new Request('http://localhost/llms.txt'))
    expect(degradedRes.status).toBe(200)
    expect(degradedRes.headers.get('cache-control')).toBe('public, max-age=60, s-maxage=60')
    const degradedText = await degradedRes.text()
    expect(degradedText).toContain('https://coreasia.id/artikel/panduan-memilih-software-house-indonesia')
  })
})
