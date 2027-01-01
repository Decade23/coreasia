/**
 * Anti-unfurl resolver & OpenGraph preview generator for `/dl/{mac,windows,android}`.
 *
 * Social link-preview crawlers (Meta/Facebook/Instagram/Threads, LinkedIn, X/Twitter,
 * WhatsApp, Telegram, Slack, Discord) otherwise follow direct R2 installer URLs and
 * download the full ~100 MB `.dmg` / `.exe` binary on every post or comment preview.
 *
 * - Crawlers receive a `< 2 KB` `200 OK` OpenGraph HTML document (no meta-refresh).
 * - Human browsers (including in-app webviews like FBAN/Instagram) receive `302 Found`
 *   straight to the official R2 installer or Google Play Store listing.
 */
import { DOWNLOADS } from '~/utils/constants'

const SITE_ORIGIN = 'https://coreasia.id'

export type CadmDownloadPlatform = 'mac' | 'windows' | 'android'

export interface CadmDownloadResolution {
  kind: 'preview' | 'redirect'
  platform: CadmDownloadPlatform
  statusCode: 200 | 302
  location?: string
  html?: string
}

const PREVIEW_BOT_UA_RE =
  /(?:facebookexternalhit|meta-externalagent|facebot|linkedinbot|twitterbot|whatsapp|telegrambot|slackbot|discordbot|pinterestbot|skypeuripreview|vkshare|embedly|quora link preview|cardyb|bsky|applebot|mastodon|redditbot)/i

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const
const ATTRIBUTION_KEYS = [...UTM_KEYS, 'ref'] as const

const PLATFORM_ALIASES: Record<string, CadmDownloadPlatform> = {
  mac: 'mac',
  macos: 'mac',
  osx: 'mac',
  windows: 'windows',
  win: 'windows',
  win64: 'windows',
  android: 'android',
  apk: 'android',
}

interface PlatformCopy {
  titleId: string
  descId: string
  titleEn: string
  descEn: string
}

const PLATFORM_COPY: Record<CadmDownloadPlatform, PlatformCopy> = {
  mac: {
    titleId: 'CADM - CoreAsia Download Manager untuk macOS',
    descId:
      'Unduh berkas besar di macOS Apple Silicon tetap stabil dan bisa disambung lagi saat koneksi terputus. Coba gratis 5 hari.',
    titleEn: 'CADM - CoreAsia Download Manager for macOS',
    descEn:
      'Fast multi-connection download manager for macOS Apple Silicon with instant pause and resume. Free 5-day trial.',
  },
  windows: {
    titleId: 'CADM - CoreAsia Download Manager untuk Windows',
    descId:
      'Unduh berkas besar di Windows 10/11 (64-bit) lebih cepat tanpa hak admin dan sambung lagi saat sinyal putus. Coba gratis 5 hari.',
    titleEn: 'CADM - CoreAsia Download Manager for Windows',
    descEn:
      'Fast per-user download manager for Windows 10/11 (64-bit) with reliable pause and resume. Free 5-day trial.',
  },
  android: {
    titleId: 'CADM - CoreAsia Downloader untuk Android',
    descId:
      'Tersedia resmi di Google Play: unduhan 8 jalur paralel, Browser Grabber bebas iklan, dan pratinjau berkas bawaan.',
    titleEn: 'CADM - CoreAsia Downloader for Android',
    descEn:
      'Available on Google Play: 8-stream parallel downloads, ad-free Browser Grabber, and built-in file preview.',
  },
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function normalizeCadmPlatform(raw: string | undefined | null): CadmDownloadPlatform | null {
  if (!raw) return null
  const key = raw.trim().toLowerCase()
  return PLATFORM_ALIASES[key] ?? null
}

export function isSocialPreviewBot(userAgent: string | undefined | null): boolean {
  if (!userAgent) return false
  return PREVIEW_BOT_UA_RE.test(userAgent)
}

function firstQueryString(val: unknown): string {
  if (Array.isArray(val)) return firstQueryString(val[0])
  if (typeof val === 'string') return val.trim()
  if (typeof val === 'number' || typeof val === 'boolean') return String(val)
  return ''
}

function sanitizeUtmValue(raw: string): string {
  return raw.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 64)
}

export function buildEnCadmLandingTarget(query: Record<string, unknown> = {}): string {
  const params = new URLSearchParams()
  for (const key of ATTRIBUTION_KEYS) {
    const val = sanitizeUtmValue(firstQueryString(query[key]))
    if (val) params.set(key, val)
  }
  params.set('lang', 'en')
  return `/products/downloader?${params.toString()}`
}

export function buildAndroidPlayStoreUrl(query: Record<string, unknown> = {}): string {
  const base = DOWNLOADS.androidPlayStore
  const explicitReferrer = firstQueryString(query.referrer)
  if (explicitReferrer) {
    const cleaned = explicitReferrer.slice(0, 256)
    return `${base}&referrer=${encodeURIComponent(cleaned)}`
  }

  const refParams = new URLSearchParams()
  for (const key of UTM_KEYS) {
    const val = sanitizeUtmValue(firstQueryString(query[key]))
    if (val) refParams.set(key, val)
  }
  const refStr = refParams.toString()
  return refStr ? `${base}&referrer=${encodeURIComponent(refStr)}` : base
}

export function resolveCadmRedirectTarget(
  platform: CadmDownloadPlatform,
  query: Record<string, unknown> = {},
  rawSlug?: string | null,
): string {
  if (platform === 'mac') return DOWNLOADS.mac
  if (platform === 'windows') return DOWNLOADS.windows

  const directVal = firstQueryString(query.direct).toLowerCase()
  const apkFlag = firstQueryString(query.apk).toLowerCase()
  const slugIsApk = (rawSlug ?? '').trim().toLowerCase() === 'apk'
  if (slugIsApk || directVal === '1' || directVal === 'true' || apkFlag === '1' || apkFlag === 'true') {
    return DOWNLOADS.android
  }
  return buildAndroidPlayStoreUrl(query)
}

export function buildCadmPreviewHtml(
  platform: CadmDownloadPlatform,
  queryOrIsEn: Record<string, unknown> | boolean = {},
): string {
  const isEn =
    typeof queryOrIsEn === 'boolean'
      ? queryOrIsEn
      : firstQueryString(queryOrIsEn.lang).toLowerCase() === 'en'
  const copy = PLATFORM_COPY[platform]
  const title = escapeHtml(isEn ? copy.titleEn : copy.titleId)
  const desc = escapeHtml(isEn ? copy.descEn : copy.descId)
  const langAttr = isEn ? 'en' : 'id'
  const ogLocale = isEn ? 'en_US' : 'id_ID'
  const langSuffix = isEn ? '?lang=en' : ''
  const shareUrl = `${SITE_ORIGIN}/dl/${platform}${langSuffix}`
  const productUrl = `${SITE_ORIGIN}/products/downloader${langSuffix}`
  const ogImage = `${SITE_ORIGIN}/social/og-image.png`

  return [
    '<!doctype html>',
    `<html lang="${langAttr}"><head><meta charset="utf-8">`,
    `<title>${title}</title>`,
    `<meta name="description" content="${desc}">`,
    '<meta name="robots" content="noindex,nofollow">',
    `<link rel="canonical" href="${productUrl}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="CoreAsia Teknologi">',
    `<meta property="og:locale" content="${ogLocale}">`,
    `<meta property="og:url" content="${shareUrl}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${desc}">`,
    `<meta property="og:image" content="${ogImage}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${title}">`,
    `<meta name="twitter:description" content="${desc}">`,
    `<meta name="twitter:image" content="${ogImage}">`,
    `</head><body><p><a href="${productUrl}">${title}</a></p></body></html>`,
  ].join('')
}

export function resolveCadmDownloadRequest(input: {
  rawPlatform: string | undefined | null
  userAgent: string | undefined | null
  query?: Record<string, unknown>
}): CadmDownloadResolution | null {
  const platform = normalizeCadmPlatform(input.rawPlatform)
  if (!platform) return null

  const query = input.query ?? {}
  if (isSocialPreviewBot(input.userAgent)) {
    return {
      kind: 'preview',
      platform,
      statusCode: 200,
      html: buildCadmPreviewHtml(platform, query),
    }
  }

  return {
    kind: 'redirect',
    platform,
    statusCode: 302,
    location: resolveCadmRedirectTarget(platform, query, input.rawPlatform),
  }
}
