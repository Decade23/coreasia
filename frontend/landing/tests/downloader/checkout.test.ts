import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as constants from '../../utils/constants'
import { detectOS } from '../../composables/useOS'
import {
  buildCheckoutUrl,
  isIdrCheckoutEnabled,
  normalizePlatformBreakdown,
  resolveAndroidCheckout,
  resolveOtherDownload,
  resolveOtherDownloads,
  resolvePrimaryDownload,
  sanitizeCheckoutToken,
} from '../../utils/cadCheckout'
import { CAD_CHANGELOG } from '../../utils/cadChangelog'
import contentId from '../../utils/content.id'
import contentEn from '../../utils/content.en'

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

const EMOJI_RE = /\p{Extended_Pictographic}/u

describe('CAD OS detection (Android / Windows / macOS)', () => {
  it('detects Android user agents cleanly before desktop OS fallbacks', () => {
    expect(
      detectOS('Mozilla/5.0 (Linux; Android 15; SM-A566B) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36'),
    ).toBe('android')
    expect(
      detectOS('Mozilla/5.0 (Linux; Android 14; Pixel 8) Gecko/130.0 Firefox/130.0'),
    ).toBe('android')
  })

  it('detects Windows, macOS desktop, and excludes iOS from macOS', () => {
    expect(detectOS('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36')).toBe('windows')
    expect(detectOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15')).toBe('mac')
    expect(detectOS('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15')).toBe('other')
    expect(detectOS('Mozilla/5.0 (X11; Ubuntu; Linux x86_64) Gecko/20100101 Firefox/131.0')).toBe('other')
  })
})

describe('CAD checkout helper, 3-platform downloads & attribution', () => {
  it('appends default ref and forwards sanitized UTM parameters', () => {
    const out = buildCheckoutUrl('https://getcadm.coreasia.id', 'landing-en', {
      utm_source: 'product hunt;drop',
      utm_medium: 'launch_2026',
      utm_campaign: 'wave-3',
    })
    const u = new URL(out)
    expect(u.origin).toBe('https://getcadm.coreasia.id')
    expect(u.searchParams.get('ref')).toBe('landing-en')
    expect(u.searchParams.get('utm_source')).toBe('producthuntdrop')
    expect(u.searchParams.get('utm_medium')).toBe('launch_2026')
    expect(u.searchParams.get('utm_campaign')).toBe('wave-3')
  })

  it('prefers explicit sanitized query ref over defaultRef and caps at 64 chars', () => {
    const longRef = 'a'.repeat(100)
    expect(sanitizeCheckoutToken(longRef).length).toBe(64)

    const out = buildCheckoutUrl('https://getcadm.coreasia.id', 'landing-id', {
      ref: 'paywall-win',
    })
    expect(new URL(out).searchParams.get('ref')).toBe('paywall-win')
  })

  it('enforces strict ID-only Mayar checkout firewall (NEVER enabled on EN)', () => {
    const validMayar = 'https://coreasia.myr.id/pl/cadm-lifetime'
    expect(isIdrCheckoutEnabled('id', validMayar)).toBe(true)
    expect(isIdrCheckoutEnabled('ID', validMayar)).toBe(true)
    expect(isIdrCheckoutEnabled('en', validMayar)).toBe(false)
    expect(isIdrCheckoutEnabled('EN', validMayar)).toBe(false)
    expect(isIdrCheckoutEnabled('id', '')).toBe(false)
    expect(isIdrCheckoutEnabled('id', 'http://insecure.example')).toBe(false)
    expect(isIdrCheckoutEnabled('id', 'javascript:alert(1)')).toBe(false)
  })

  it('resolves standalone Android checkout strictly isolated from Desktop checkout & enforces EN firewall', () => {
    expect(constants.CAD_ANDROID_PRICING.launchPriceIdr).toBe(99_000)
    expect(constants.CAD_ANDROID_PRICING.launchPriceDisplay).toBe('Rp99.000')
    expect(constants.CAD_ANDROID_PRICING.launchQuota).toBe(100)
    expect(constants.CAD_ANDROID_PRICING.normalPriceIdr).toBe(149_000)
    expect(constants.CAD_ANDROID_PRICING.normalPriceDisplay).toBe('Rp149.000')
    expect(constants.CAD_ANDROID_PRICING.globalPriceUsd).toBe(12)
    expect(constants.CAD_ANDROID_PRICING.globalPriceDisplay).toBe('$12')

    // When Android checkout URLs are unset, NEVER falls back to Desktop checkout (getcadm.coreasia.id).
    const unsetId = resolveAndroidCheckout('id', { mayarUrl: '', gumroadUrl: '' })
    expect(unsetId.hasCheckout).toBe(false)
    expect(unsetId.showMayarIdr).toBe(false)
    expect(unsetId.mayarHref).toBe('')
    expect(unsetId.gumroadHref).toBe('')

    // ID locale with both Mayar & Gumroad configured.
    const fullId = resolveAndroidCheckout(
      'id',
      {
        mayarUrl: 'https://coreasia.myr.id/pl/cad-android',
        gumroadUrl: 'https://coreasia.gumroad.com/l/cad-android',
      },
      { utm_source: 'instagram' },
    )
    expect(fullId.hasCheckout).toBe(true)
    expect(fullId.showMayarIdr).toBe(true)
    expect(new URL(fullId.mayarHref).searchParams.get('ref')).toBe('landing-android-id')
    expect(new URL(fullId.mayarHref).searchParams.get('utm_source')).toBe('instagram')
    expect(new URL(fullId.gumroadHref).searchParams.get('ref')).toBe('landing-android-id')

    // EN locale MUST NEVER enable Mayar IDR even when Android Mayar URL is configured.
    const fullEn = resolveAndroidCheckout('en', {
      mayarUrl: 'https://coreasia.myr.id/pl/cad-android',
      gumroadUrl: 'https://coreasia.gumroad.com/l/cad-android',
    })
    expect(fullEn.showMayarIdr).toBe(false)
    expect(fullEn.mayarHref).toBe('')
    expect(fullEn.hasCheckout).toBe(true)
    expect(new URL(fullEn.gumroadHref).searchParams.get('ref')).toBe('landing-android-en')
  })

  it('resolves OS-aware primary & other downloads via /dl/{mac,windows,android} gateway with Google Play primary on Android', () => {
    expect(constants.DOWNLOADS.windowsBeta).toBe(false)
    expect(constants.DOWNLOADS.android).toBe('https://assets.coreasia.id/CoreAsia-Download-Manager.apk')
    expect(constants.DOWNLOADS.androidPlayStore).toBe('https://play.google.com/store/apps/details?id=id.coreasia.downloader')
    expect(constants.DOWNLOADS.androidDirectApk).toBe(true)

    const labels = { mac: 'Download Mac', win: 'Download Win', android: 'Get it on Google Play' }

    const androidPrimary = resolvePrimaryDownload('android', labels)
    expect(androidPrimary.os).toBe('android')
    expect(androidPrimary.url).toBe('/dl/android')
    expect(androidPrimary.label).toBe('Get it on Google Play')
    expect(androidPrimary.directApk).toBe(false)
    expect(androidPrimary.directApkUrl).toBe('/dl/android?direct=1')
    expect(androidPrimary.beta).toBe(false)
    expect(resolveOtherDownloads('android').map(d => d.os)).toEqual(['macos', 'windows'])

    const winPrimary = resolvePrimaryDownload('windows', labels)
    expect(winPrimary.os).toBe('windows')
    expect(winPrimary.url).toBe('/dl/windows')
    expect(winPrimary.beta).toBe(false)
    expect(resolveOtherDownloads('windows').map(d => d.os)).toEqual(['macos', 'android'])

    const macPrimary = resolvePrimaryDownload('mac', labels)
    expect(macPrimary.os).toBe('macos')
    expect(macPrimary.url).toBe('/dl/mac')
    expect(macPrimary.beta).toBe(false)
    expect(resolveOtherDownloads('mac').map(d => d.os)).toEqual(['windows', 'android'])

    expect(resolveOtherDownload('windows').os).toBe('macos')
    expect(resolveOtherDownload('macos').beta).toBe(false)
  })
})

describe('CAD Console by_platform analytics & device platform filter contract', () => {
  it('normalizes missing, partial, or full by_platform payloads safely with 0 defaults', () => {
    expect(normalizePlatformBreakdown(undefined)).toEqual([
      { key: 'macos', label: 'macOS', count: 0 },
      { key: 'windows', label: 'Windows', count: 0 },
      { key: 'android', label: 'Android', count: 0 },
    ])
    expect(normalizePlatformBreakdown({ android: 7 })).toEqual([
      { key: 'macos', label: 'macOS', count: 0 },
      { key: 'windows', label: 'Windows', count: 0 },
      { key: 'android', label: 'Android', count: 7 },
    ])
    expect(normalizePlatformBreakdown({ macos: 15, windows: 9, android: 12 })).toEqual([
      { key: 'macos', label: 'macOS', count: 15 },
      { key: 'windows', label: 'Windows', count: 9 },
      { key: 'android', label: 'Android', count: 12 },
    ])
  })

  it('wires by_platform, events_by_platform, and ?platform= query in CAD Console', () => {
    const composableSrc = readFileSync(resolve(__dirname, '../../composables/useCadConsole.ts'), 'utf8')
    const consolePageSrc = readFileSync(resolve(__dirname, '../../pages/console/cad/index.vue'), 'utf8')

    expect(composableSrc).toContain('by_platform?: CadPlatformCounts')
    expect(composableSrc).toContain('events_by_platform?: CadPlatformCounts')
    expect(composableSrc).toContain('engagement?: CadEngagementSummary')
    expect(composableSrc).toContain('trial_cohorts?: CadTrialCohortSummary')
    expect(composableSrc).toContain('download_health?: CadDownloadHealthSummary')
    expect(composableSrc).toContain('daily_installs?: CadTimePoint[]')
    expect(composableSrc).toContain('daily_activations?: CadTimePoint[]')
    expect(composableSrc).toContain('platform: devicePlatform.value')

    expect(consolePageSrc).toContain('summary.value?.by_platform')
    expect(consolePageSrc).toContain('summary.value?.events_by_platform')
    expect(consolePageSrc).toContain('summary?.trial_cohorts?.active_trials')
    expect(consolePageSrc).toContain('summary?.engagement?.dau')
    expect(consolePageSrc).toContain('summary?.download_health?.success_rate_pct')
    expect(consolePageSrc).toContain("value: 'android'")
    expect(consolePageSrc).toContain("value: 'cad_android'")
    expect(consolePageSrc).toContain('CAD Android')
    expect(consolePageSrc).toContain('cad.fetchDevices(val)')
  })
})

describe('CAD constants & landing page hygiene', () => {
  it('removes dead FASTSPRING export and exposes CAD_LINKS + MERCHANT', () => {
    expect('FASTSPRING' in constants).toBe(false)
    expect(constants.MERCHANT.buyUrl).toBe('https://getcadm.coreasia.id')
    expect(constants.CAD_LINKS.faq).toBe('/downloader/faq')
    expect(constants.CAD_LINKS.changelog).toBe('/downloader/changelog')
    expect(constants.CAD_LINKS.recover).toBe('/downloader/recover')
    expect(constants.CAD_LINKS.checkout).toBe('/downloader/checkout')
  })

  it('keeps downloader.vue clean with 3 platform cards, collapsible APK guide, zero em-dashes & zero emojis', () => {
    const vuePath = resolve(__dirname, '../../pages/products/downloader.vue')
    const src = readFileSync(vuePath, 'utf8')
    expect(src).not.toContain('AggregateOffer')
    expect(src).not.toContain('9.90')
    expect(src).not.toContain('FASTSPRING')
    expect(src).not.toContain('CoreAsia-Download-Manager.dmg')
    expect(src).not.toContain('CoreAsia-Download-Manager.apk')
    expect(src).not.toContain('—')
    expect(src).not.toMatch(EMOJI_RE)
    expect(src).not.toContain('PT Inti Asia Teknologi')
    expect(src).toContain('/images/cadm/cadm-desktop-dark.webp')
    expect(src).toContain('/images/cadm/cadm-desktop-light.webp')
    expect(src).toContain('showApkGuide')
    expect(src).toContain('solutions.downloader.directApkGuide.title')
    expect(src).toContain('Android 8.0+')
    expect(src).toContain('resolveAndroidCheckout')
    expect(src).toContain('DOWNLOADS.androidPlayStore')
    expect(src).toContain('buy_android')
    expect(src).toContain('buy_desktop')
    expect(src).toContain('id="pricing"')
  })
})

describe('CAD bilingual content, EN regional firewall, standalone Android pricing & copy compliance gates', () => {
  it('shows all 3 platforms (macOS, Windows, Android), Direct APK guide, and 3 separated pricing plans in both ID and EN', () => {
    for (const content of [contentId, contentEn]) {
      const platformKeys = content.solutions.downloader.platforms.items.map(p => p.os)
      expect(platformKeys).toEqual(['macos', 'windows', 'android'])
      expect(content.solutions.downloader.platforms.items.every(p => p.available)).toBe(true)

      const planActions = content.solutions.downloader.pricing.plans.map(p => p.action)
      expect(planActions).toEqual(['download', 'buy_desktop', 'buy_android'])
      expect(content.solutions.downloader.pricing.plans[1]?.price).toBe('$29')
      expect(content.solutions.downloader.pricing.plans[2]?.price).toBe('$12')

      const guide = content.solutions.downloader.directApkGuide
      expect(guide.steps.length).toBe(3)
      const guideText = collectStrings(guide).join('\n')
      expect(guideText).toContain('SHA-256')
      expect(guideText).toMatch(/unknown apps/i)
    }

    // ID-only Android pricing matches CAD_ANDROID_PRICING constants; EN explicitly disables androidIdrCheckout.
    expect(contentId.solutions.downloader.pricing.androidIdrCheckout?.price).toBe('Rp99.000')
    expect(contentId.solutions.downloader.pricing.androidIdrCheckout?.description).toContain('Rp149.000')
    expect(contentEn.solutions.downloader.pricing.idrCheckout).toBeNull()
    expect(contentEn.solutions.downloader.pricing.androidIdrCheckout).toBeNull()
  })

  it('contains ZERO cross-bundle promises (Desktop and Android licenses are strictly separated)', () => {
    const allTexts = [
      ...collectStrings(contentId.productsPage.macApps[0]),
      ...collectStrings(contentEn.productsPage.macApps[0]),
      ...collectStrings(contentId.solutions.downloader),
      ...collectStrings(contentEn.solutions.downloader),
      ...collectStrings(contentId.legal.downloaderPrivacy),
      ...collectStrings(contentEn.legal.downloaderPrivacy),
      ...collectStrings(contentId.legal.downloaderTerms),
      ...collectStrings(contentEn.legal.downloaderTerms),
      ...collectStrings(contentId.legal.downloaderRecover),
      ...collectStrings(contentEn.legal.downloaderRecover),
      ...collectStrings(contentId.legal.downloaderRefund),
      ...collectStrings(contentEn.legal.downloaderRefund),
      ...collectStrings(contentId.legal.downloaderFaq),
      ...collectStrings(contentEn.legal.downloaderFaq),
      ...collectStrings(contentId.legal.downloaderChangelog),
      ...collectStrings(contentEn.legal.downloaderChangelog),
      ...collectStrings(contentId.legal.downloaderCheckout),
      ...collectStrings(contentEn.legal.downloaderCheckout),
      ...collectStrings(CAD_CHANGELOG),
    ]
    const bannedCrossBundle = /1 Mac \+ 1 Windows \+ 1 Android|Universal Pro|upgraded to 3 devices|naik ke 3 perangkat/i
    for (const s of allTexts) {
      expect(s, `Cross-bundle claim must be removed: ${s}`).not.toMatch(bannedCrossBundle)
    }
  })

  it('NEVER leaks Rp/IDR/Mayar/QRIS/phantom 1-Day Pass into English CAD copy or legal pages', () => {
    const enTexts = [
      ...collectStrings(contentEn.productsPage.macApps[0]),
      ...collectStrings(contentEn.solutions.downloader),
      ...collectStrings(contentEn.legal.downloaderPrivacy),
      ...collectStrings(contentEn.legal.downloaderTerms),
      ...collectStrings(contentEn.legal.downloaderRecover),
      ...collectStrings(contentEn.legal.downloaderRefund),
      ...collectStrings(contentEn.legal.downloaderFaq),
      ...collectStrings(contentEn.legal.downloaderChangelog),
      ...collectStrings(contentEn.legal.downloaderCheckout),
      ...CAD_CHANGELOG.flatMap(entry => [entry.summary.en, ...entry.highlights.en]),
    ]
    const forbiddenEn = /\bRp\s?\d|\bIDR\b|\bMayar\b|\bQRIS\b|\bLynk\b|9\.90|1-Day/i
    for (const s of enTexts) {
      expect(s, `Unexpected EN regional/phantom leak: ${s}`).not.toMatch(forbiddenEn)
    }
  })

  it('keeps all CAD consumer copy free of forbidden platform/tool names, emojis, and em-dashes', () => {
    const allTexts = [
      ...collectStrings(contentId.productsPage.macApps[0]),
      ...collectStrings(contentEn.productsPage.macApps[0]),
      ...collectStrings(contentId.solutions.downloader),
      ...collectStrings(contentEn.solutions.downloader),
      ...collectStrings(contentId.legal.downloaderPrivacy),
      ...collectStrings(contentEn.legal.downloaderPrivacy),
      ...collectStrings(contentId.legal.downloaderTerms),
      ...collectStrings(contentEn.legal.downloaderTerms),
      ...collectStrings(contentId.legal.downloaderRecover),
      ...collectStrings(contentEn.legal.downloaderRecover),
      ...collectStrings(contentId.legal.downloaderRefund),
      ...collectStrings(contentEn.legal.downloaderRefund),
      ...collectStrings(contentId.legal.downloaderFaq),
      ...collectStrings(contentEn.legal.downloaderFaq),
      ...collectStrings(contentId.legal.downloaderChangelog),
      ...collectStrings(contentEn.legal.downloaderChangelog),
      ...collectStrings(contentId.legal.downloaderCheckout),
      ...collectStrings(contentEn.legal.downloaderCheckout),
      ...collectStrings(CAD_CHANGELOG),
    ]
    const banned = /yt-dlp|aria2c?|gallery-dl|ffmpeg|\bPaddle\b|\bPolar\b|LemonSqueezy|FastSpring|\bDownie\b|4K Video Downloader|YouTube|TikTok|Instagram|Netflix|situs berbagi video|video sharing sites/i
    for (const s of allTexts) {
      expect(s, `Banned brand/engine term found: ${s}`).not.toMatch(banned)
      expect(s, `Em-dash found in CAD copy: ${s}`).not.toContain('—')
      expect(s, `Emoji found in CAD copy: ${s}`).not.toMatch(EMOJI_RE)
    }
  })

  it('keeps Privacy Policy aligned with 3-platform online activation, Firefox extension, and 10 telemetry events', () => {
    const idPriv = collectStrings(contentId.legal.downloaderPrivacy).join('\n')
    const enPriv = collectStrings(contentEn.legal.downloaderPrivacy).join('\n')

    for (const text of [idPriv, enPriv]) {
      expect(text).toContain('Firefox')
      expect(text).toContain('Android')
      expect(text).toContain('webNavigation')
      expect(text).toContain('scripting')
      expect(text).toContain('127.0.0.1:15151')
      expect(text).toContain('paywall_shown')
      expect(text).toContain('buy_click')
      expect(text).toContain('trial_expired')
      expect(text).toContain('deactivate')
      expect(text).not.toMatch(/OFF by default|MATI secara default/i)
    }

    expect(collectStrings(contentId.solutions.downloader).join('\n')).not.toContain('PT Inti Asia Teknologi')
    expect(collectStrings(contentEn.solutions.downloader).join('\n')).not.toContain('PT Inti Asia Teknologi')
    expect(collectStrings(contentId.solutions.downloader).join('\n')).toContain('5 hari')
    expect(collectStrings(contentEn.solutions.downloader).join('\n')).toContain('5 days')
    expect(collectStrings(contentId.legal.downloaderFaq).join('\n')).not.toMatch(/SmartScreen|unidentified developer|code signing/i)
    expect(collectStrings(contentEn.legal.downloaderFaq).join('\n')).not.toMatch(/SmartScreen|unidentified developer|code signing/i)
  })

  it('maintains ID/EN parity for FAQ (incl. Android & 14-day grace) and changelog v1.0.0 Android launch', () => {
    const idCats = contentId.legal.downloaderFaq.categories.map(c => c.id)
    const enCats = contentEn.legal.downloaderFaq.categories.map(c => c.id)
    expect(idCats).toEqual(enCats)
    expect(idCats).toEqual(['install', 'license', 'transfer', 'extension', 'billing', 'troubleshooting'])

    const idFaqAll = collectStrings(contentId.legal.downloaderFaq).join('\n')
    const enFaqAll = collectStrings(contentEn.legal.downloaderFaq).join('\n')
    for (const faqText of [idFaqAll, enFaqAll]) {
      expect(faqText).toContain('1 Mac')
      expect(faqText).toContain('arm64-v8a')
      expect(faqText).toMatch(/14/)
      expect(faqText).toContain('SHA-256')
    }
    expect(idFaqAll).toContain('Rp99.000')
    expect(enFaqAll).toContain('$12')
    expect(enFaqAll).toContain('$29')

    expect(CAD_CHANGELOG.length).toBeGreaterThanOrEqual(10)
    expect(CAD_CHANGELOG[0]?.version).toBe('1.0.0')
    expect(CAD_CHANGELOG[0]?.platforms).toContain('Android')
    expect(CAD_CHANGELOG[CAD_CHANGELOG.length - 1]?.version).toBe('1.6.7')
  })
})
