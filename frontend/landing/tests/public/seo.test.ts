import { describe, expect, it } from 'vitest'
import {
  ALL_OG_PAGE_KEYS,
  ALL_PRERENDERED_OG_PAGE_ROUTES,
  resolvePublicPageOgPath,
} from '~/utils/og-catalog'
import { getPublicNavigation } from '~/utils/navigation'
import {
  computeOgVersionHash,
  formatCoreDocumentTitle,
  normalizePublicPath,
  publicCanonical,
  publicLocales,
  stringifyJsonLd,
} from '~/utils/public-seo'

describe('public search metadata', () => {
  it('keeps one canonical for campaign, trailing-slash, and default-language URLs', () => {
    expect(normalizePublicPath('/products/pantau/?utm_source=mail#fitur')).toBe('/products/pantau')
    expect(normalizePublicPath('/')).toBe('/')
    expect(publicCanonical('https://coreasia.id', '/products/pantau?utm_source=mail#fitur', 'id')).toBe('https://coreasia.id/products/pantau')
    expect(publicCanonical('https://coreasia.id', '/products/pantau/', 'id')).toBe('https://coreasia.id/products/pantau')
    expect(publicCanonical('https://coreasia.id', '/products/pantau', 'en')).toBe('https://coreasia.id/products/pantau?lang=en')
  })

  it('does not advertise translations that are not available', () => {
    expect(publicLocales('/artikel/biaya-website')).toEqual(['id'])
    expect(publicLocales('/portfolio/leadku-crm-tim-penjualan')).toEqual(['id'])
    expect(publicLocales('/coreasia-pages/privacy')).toEqual(['id'])
    expect(publicCanonical('https://coreasia.id', '/artikel/biaya-website', 'en')).not.toContain('lang=en')
    expect(publicCanonical('https://coreasia.id', '/coreasia-pages/privacy', 'en')).toBe('https://coreasia.id/coreasia-pages/privacy')
  })

  it('formats document titles without duplicating CoreAsia branding on long titles', () => {
    expect(formatCoreDocumentTitle('')).toBe('CoreAsia Teknologi')
    expect(formatCoreDocumentTitle('Kebijakan Privasi')).toBe('Kebijakan Privasi - CoreAsia')
    expect(formatCoreDocumentTitle('CoreAsia Download Manager untuk macOS, Windows & Android')).toBe(
      'CoreAsia Download Manager untuk macOS, Windows & Android',
    )
    const longTitle = 'Panduan Lengkap Mengelola Operasional Penjualan dan Pencatatan Bisnis'
    expect(longTitle.length).toBeGreaterThan(58)
    expect(formatCoreDocumentTitle(longTitle)).toBe(longTitle)
  })

  it('generates deterministic 8-hex version hashes and prerender-backed OG URLs', () => {
    const h1 = computeOgVersionHash(['v1', 'id', 'home'])
    const h2 = computeOgVersionHash(['v1', 'id', 'home'])
    const h3 = computeOgVersionHash(['v1', 'en', 'home'])
    expect(h1).toMatch(/^[0-9a-f]{8}$/)
    expect(h1).toBe(h2)
    expect(h1).not.toBe(h3)

    const prerenderSet = new Set(ALL_PRERENDERED_OG_PAGE_ROUTES)
    for (const key of ALL_OG_PAGE_KEYS) {
      if (key === 'default') continue
      const routePath = key === 'home' ? '/' : `/${key}`
      for (const lang of ['id', 'en'] as const) {
        const ogUrl = resolvePublicPageOgPath(routePath, lang)
        expect(ogUrl).toMatch(/^\/og\/page\/(?:id|en)\/[a-z0-9/-]+\.png\?v=[0-9a-f]{8}$/)
        const cleanPath = ogUrl.split(/[?#]/)[0] || ''
        expect(cleanPath.endsWith('.png')).toBe(true)
        expect(prerenderSet.has(cleanPath), `missing prerender route for ${cleanPath}`).toBe(true)
      }
    }

    const fallbackId = resolvePublicPageOgPath('/register', 'id')
    const fallbackEn = resolvePublicPageOgPath('/unmapped/utility-page', 'en')
    expect(fallbackId).toMatch(/^\/og\/page\/id\/default\.png\?v=[0-9a-f]{8}$/)
    expect(fallbackEn).toMatch(/^\/og\/page\/en\/default\.png\?v=[0-9a-f]{8}$/)
    expect(prerenderSet.has(fallbackId.split('?')[0]!)).toBe(true)
    expect(prerenderSet.has(fallbackEn.split('?')[0]!)).toBe(true)
  })

  it('keeps an untrusted title inside JSON-LD instead of ending the script', () => {
    const name = '</script><script>alert(1)</script>'
    const json = stringifyJsonLd({ name })
    expect(json).not.toContain('<')
    expect(JSON.parse(json).name).toBe(name)
  })

  it('uses the approved menu order and keeps destinations in both languages', () => {
    expect(getPublicNavigation().map(n => n.label)).toEqual(['Layanan', 'Portofolio', 'Produk', 'Harga', 'Artikel', 'Tentang'])
    const id = getPublicNavigation().flatMap(n => n.children?.map(c => c.to) || [n.to])
    const en = getPublicNavigation('en').flatMap(n => n.children?.map(c => c.to) || [n.to])
    expect(en).toEqual(id)
    expect(id).toContain('/layanan/jasa-pembuatan-aplikasi-web')
    expect(id).toContain('/products/beres')
  })
})
