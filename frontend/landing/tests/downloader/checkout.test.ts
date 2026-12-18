import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as constants from '../../utils/constants'
import {
  buildCheckoutUrl,
  isIdrCheckoutEnabled,
  resolveOtherDownload,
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

describe('CAD checkout helper & attribution', () => {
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

  it('resolves OS-aware primary & other downloads while preserving windowsBeta=true', () => {
    expect(constants.DOWNLOADS.windowsBeta).toBe(true)

    const winPrimary = resolvePrimaryDownload('windows', { mac: 'Download Mac', win: 'Download Win' })
    expect(winPrimary.os).toBe('windows')
    expect(winPrimary.url).toBe(constants.DOWNLOADS.windows)
    expect(winPrimary.beta).toBe(true)

    const macPrimary = resolvePrimaryDownload('macos', { mac: 'Download Mac', win: 'Download Win' })
    expect(macPrimary.os).toBe('macos')
    expect(macPrimary.url).toBe(constants.DOWNLOADS.mac)
    expect(macPrimary.beta).toBe(false)

    expect(resolveOtherDownload('windows').os).toBe('macos')
    expect(resolveOtherDownload('macos').beta).toBe(true)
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

  it('keeps downloader.vue free of phantom $9.90 AggregateOffer and hardcoded .dmg links', () => {
    const vuePath = resolve(__dirname, '../../pages/products/downloader.vue')
    const src = readFileSync(vuePath, 'utf8')
    expect(src).not.toContain('AggregateOffer')
    expect(src).not.toContain('9.90')
    expect(src).not.toContain('FASTSPRING')
    expect(src).not.toContain('CoreAsia-Download-Manager.dmg')
  })
})

describe('CAD bilingual content, EN regional firewall & legal accuracy', () => {
  it('NEVER leaks IDR/Mayar/phantom 1-Day Pass into English CAD copy or legal pages', () => {
    const enTexts = [
      ...collectStrings(contentEn.solutions.downloader),
      ...collectStrings(contentEn.legal.downloaderPrivacy),
      ...collectStrings(contentEn.legal.downloaderTerms),
      ...collectStrings(contentEn.legal.downloaderRecover),
      ...collectStrings(contentEn.legal.downloaderRefund),
      ...collectStrings(contentEn.legal.downloaderFaq),
      ...collectStrings(contentEn.legal.downloaderChangelog),
      ...collectStrings(contentEn.legal.downloaderCheckout),
    ]
    const forbiddenEn = /\bRp\s?\d|\bIDR\b|\bMayar\b|\bLynk\b|9\.90|1-Day/i
    for (const s of enTexts) {
      expect(s, `Unexpected EN regional/phantom leak: ${s}`).not.toMatch(forbiddenEn)
    }
  })

  it('keeps all CAD copy white-labeled (zero engine names, MoR rejections, or competitor names)', () => {
    const allTexts = [
      ...collectStrings(contentId.solutions.downloader),
      ...collectStrings(contentEn.solutions.downloader),
      ...collectStrings(contentId.legal.downloaderPrivacy),
      ...collectStrings(contentEn.legal.downloaderPrivacy),
      ...collectStrings(contentId.legal.downloaderFaq),
      ...collectStrings(contentEn.legal.downloaderFaq),
      ...collectStrings(CAD_CHANGELOG),
    ]
    const banned = /yt-dlp|aria2|ffmpeg|\bPaddle\b|\bPolar\b|LemonSqueezy|FastSpring|\bDownie\b|4K Video Downloader|YouTube|Netflix|situs berbagi video|video sharing sites/i
    for (const s of allTexts) {
      expect(s, `Banned white-label/AUP term found: ${s}`).not.toMatch(banned)
    }
  })

  it('keeps Privacy Policy aligned with actual online activation, Firefox extension, and 10 telemetry events', () => {
    const idPriv = collectStrings(contentId.legal.downloaderPrivacy).join('\n')
    const enPriv = collectStrings(contentEn.legal.downloaderPrivacy).join('\n')

    for (const text of [idPriv, enPriv]) {
      expect(text).toContain('Firefox')
      expect(text).toContain('webNavigation')
      expect(text).toContain('scripting')
      expect(text).toContain('127.0.0.1:15151')
      expect(text).toContain('paywall_shown')
      expect(text).toContain('buy_click')
      expect(text).not.toMatch(/OFF by default|MATI secara default/i)
    }
  })

  it('maintains ID/EN parity for FAQ categories and complete changelog entries', () => {
    const idCats = contentId.legal.downloaderFaq.categories.map(c => c.id)
    const enCats = contentEn.legal.downloaderFaq.categories.map(c => c.id)
    expect(idCats).toEqual(enCats)
    expect(idCats).toEqual(['install', 'license', 'transfer', 'extension', 'billing', 'troubleshooting'])

    expect(CAD_CHANGELOG.length).toBeGreaterThanOrEqual(9)
    expect(CAD_CHANGELOG[0]?.version).toBe('1.9.2')
    expect(CAD_CHANGELOG[CAD_CHANGELOG.length - 1]?.version).toBe('1.6.7')
  })
})
