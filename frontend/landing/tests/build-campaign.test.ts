import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PAGE_LABELS, useWhatsAppLink } from '../composables/useWhatsAppLink'
import ID_CONTENT from '../utils/content.id'
import EN_CONTENT from '../utils/content.en'
import { ROLE_PERMISSIONS } from '../utils/rbac'

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..')
const readLandingFile = (relPath: string) => readFileSync(resolve(ROOT, relPath), 'utf8')

function collectStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(collectStrings)
  if (value && typeof value === 'object') {
    return Object.values(value).flatMap(collectStrings)
  }
  return []
}

function collectShapeKeys(value: unknown, prefix = ''): string[] {
  if (!value || typeof value !== 'object') return []
  if (Array.isArray(value)) {
    return value.length > 0 ? collectShapeKeys(value[0], `${prefix}[]`) : []
  }
  const keys: string[] = []
  for (const [k, v] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${k}` : k
    keys.push(path)
    keys.push(...collectShapeKeys(v, path))
  }
  return keys.sort()
}

describe('Build by CoreAsia Fase 1 — WhatsApp contextual link', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('PAGE_LABELS mencakup /products/build untuk ID dan EN', () => {
    expect(PAGE_LABELS['/products/build']).toEqual({
      id: 'Build by CoreAsia',
      en: 'Build by CoreAsia',
    })
  })

  it('useWhatsAppLink menyisipkan asal halaman Build by CoreAsia di ID dan EN', () => {
    vi.stubGlobal('useRoute', () => ({ path: '/products/build' }))
    vi.stubGlobal('useCoreI18n', () => ({ locale: { value: 'id' } }))

    const urlId = useWhatsAppLink().buildContextualUrl()
    expect(decodeURIComponent(urlId)).toContain('Saya datang dari halaman Build by CoreAsia.')

    vi.stubGlobal('useCoreI18n', () => ({ locale: { value: 'en' } }))
    const urlEn = useWhatsAppLink().buildContextualUrl()
    expect(decodeURIComponent(urlEn)).toContain('I came from your Build by CoreAsia page.')
  })
})

describe('Build by CoreAsia Fase 1 — CSP /preview/** & template B2B', () => {
  it('nuxt.config.ts /preview/** CSP mengizinkan media & poster R2 tanpa melonggarkan script-src', () => {
    const config = readLandingFile('nuxt.config.ts')
    const previewIdx = config.indexOf("'/preview/**':")
    expect(previewIdx).toBeGreaterThan(-1)
    const previewSlice = config.slice(previewIdx, previewIdx + 3000)
    const cspMatch = previewSlice.match(/'Content-Security-Policy':\s*`([^`]+)`/)
    expect(cspMatch, 'CSP /preview/** tidak ditemukan di nuxt.config.ts').not.toBeNull()

    const csp = cspMatch![1]!
    const directives = Object.fromEntries(
      csp.split(';').map((part) => {
        const [name, ...values] = part.trim().split(/\s+/)
        return [name, values]
      }),
    )

    expect(directives['default-src']).toEqual(["'self'"])
    expect(directives['script-src']).toEqual(["'self'"])
    expect(directives['script-src']).not.toContain("'unsafe-inline'")
    expect(directives['script-src']).not.toContain("'unsafe-eval'")
    expect(directives['img-src']).toEqual(expect.arrayContaining(["'self'", 'data:', 'https://assets.coreasia.id']))
    expect(directives['media-src']).toEqual(expect.arrayContaining(["'self'", 'https://assets.coreasia.id']))
    expect(directives['connect-src']).toEqual(["'none'"])
    expect(directives['frame-ancestors']).toEqual(["'self'"])
  })

  it('public/preview/_template-b2b/index.html bebas inline script dan memuat theme.js eksternal', () => {
    const html = readLandingFile('public/preview/_template-b2b/index.html')
    const themeJsPath = resolve(ROOT, 'public/preview/_template-b2b/theme.js')

    expect(existsSync(themeJsPath)).toBe(true)
    expect(readFileSync(themeJsPath, 'utf8')).toContain('toggleTheme')
    expect(html).toContain('<script src="/preview/_template-b2b/theme.js" defer></script>')

    const scriptTags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    expect(scriptTags.length).toBeGreaterThan(0)
    for (const [, attrs, body] of scriptTags) {
      expect(attrs, 'Setiap tag <script> wajib memakai src eksternal').toMatch(/\bsrc\s*=/)
      expect(body!.trim(), 'Tidak boleh ada inline <script> body di template pratinjau').toBe('')
    }

    expect(html).toContain('Harga bersih (netto), invoice resmi atas nama PT Inti Asia Teknologi (non-PKP / tanpa PPN).')
    expect(html).not.toContain('Faktur Pajak PPN 11%')
  })
})

describe('Build by CoreAsia Fase 1 — Kebersihan copy & paritas i18n', () => {
  const FORBIDDEN_PATTERNS: Array<{ label: string; regex: RegExp }> = [
    { label: 'kata "solusi"', regex: /\bsolusi\b/i },
    { label: 'kata "inovatif"', regex: /\binovatif\b/i },
    { label: 'kata "canggih"', regex: /\bcanggih\b/i },
    { label: 'kata "seamless"', regex: /\bseamless\b/i },
    { label: 'kata "revolusioner"', regex: /\brevolusioner\b/i },
    { label: 'kata "otomatis"', regex: /\botomatis\b/i },
    { label: 'kata "otomasi"', regex: /\botomasi\b/i },
    { label: 'kata "AI"', regex: /\bAI\b/ },
    { label: 'kata "bot"', regex: /\bbot\b/i },
    { label: 'kata "mesin"', regex: /\bmesin\b/i },
    { label: 'em-dash (—)', regex: /—/ },
    { label: 'titik koma (;)', regex: /;/ },
  ]

  it('solutions.custom di content.id.ts bersih dari kata terlarang, em-dash, dan titik koma', () => {
    const texts = collectStrings(ID_CONTENT.solutions.custom)
    expect(texts.length).toBeGreaterThan(10)
    for (const text of texts) {
      for (const rule of FORBIDDEN_PATTERNS) {
        expect(text, `Pelanggaran ${rule.label} pada: "${text}"`).not.toMatch(rule.regex)
      }
    }
  })

  it('services.jasaPembuatanAplikasiWeb di content.id.ts bersih dari kata terlarang, em-dash, dan titik koma', () => {
    const texts = collectStrings(ID_CONTENT.services.jasaPembuatanAplikasiWeb)
    expect(texts.length).toBeGreaterThan(15)
    for (const text of texts) {
      for (const rule of FORBIDDEN_PATTERNS) {
        expect(text, `Pelanggaran ${rule.label} pada: "${text}"`).not.toMatch(rule.regex)
      }
    }
  })

  it('kunci solutions.custom dan services.jasaPembuatanAplikasiWeb paritas antara ID dan EN', () => {
    expect(collectShapeKeys(EN_CONTENT.solutions.custom)).toEqual(collectShapeKeys(ID_CONTENT.solutions.custom))
    expect(collectShapeKeys(EN_CONTENT.services.jasaPembuatanAplikasiWeb)).toEqual(
      collectShapeKeys(ID_CONTENT.services.jasaPembuatanAplikasiWeb),
    )
  })

  it('services.jasaPembuatanAplikasiWeb memuat kesiapan AG2 (harga bertahap, proses 4 tahap, cakupan kota, sistem internal)', () => {
    const page = ID_CONTENT.services.jasaPembuatanAplikasiWeb
    const allCopy = collectStrings(page).join(' ').toLowerCase()

    expect(allCopy).toContain('sistem internal')
    expect(page.pricing.items).toHaveLength(3)
    expect(page.pricing.items.map(i => i.range)).toEqual(
      expect.arrayContaining(['Mulai Rp 25 juta', 'Mulai Rp 45 juta']),
    )
    expect(page.process.items.map(i => i.step)).toEqual(['01', '02', '03', '04'])
    expect(page.serviceAreas.cities).toContain('Jakarta')
  })
})

describe('Build by CoreAsia Fase 1 — Tautan CTA halaman & izin RBAC', () => {
  it('pages/products/build.vue memakai /contact?subject=website, useWhatsAppLink, pricing, dan tautan /portfolio', () => {
    const vue = readLandingFile('pages/products/build.vue')
    expect(vue).toContain('/contact?subject=website')
    expect(vue).not.toMatch(/to="\/contact"/)
    expect(vue).toContain('useWhatsAppLink')
    expect(vue).not.toContain('LINKS.whatsapp')
    expect(vue).toContain('solutions.custom.pricing')
    expect(vue).toContain('to="/portfolio"')
  })

  it('pages/portfolio/index.vue memakai /contact?subject=website dan tombol WhatsApp kontekstual', () => {
    const vue = readLandingFile('pages/portfolio/index.vue')
    expect(vue).toContain('/contact?subject=website')
    expect(vue).not.toMatch(/to="\/contact"/)
    expect(vue).toContain('useWhatsAppLink')
    expect(vue).toContain('buildContextualUrl')
  })

  it('pages/layanan/jasa-pembuatan-aplikasi-web.vue merender pricing, proses, cakupan kota, dan tautan /portfolio', () => {
    const vue = readLandingFile('pages/layanan/jasa-pembuatan-aplikasi-web.vue')
    expect(vue).toContain('services.jasaPembuatanAplikasiWeb.pricing')
    expect(vue).toContain('services.jasaPembuatanAplikasiWeb.process')
    expect(vue).toContain('services.jasaPembuatanAplikasiWeb.serviceAreas')
    expect(vue).toContain('to="/portfolio"')
  })

  it('utils/rbac.ts memasukkan leads:stats pada super_admin dan admin', () => {
    expect(ROLE_PERMISSIONS.super_admin).toContain('leads:stats')
    expect(ROLE_PERMISSIONS.admin).toContain('leads:stats')
  })
})
