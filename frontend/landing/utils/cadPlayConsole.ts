/**
 * Pure domain helpers, zero-trust DTO normalizers, currency formatters,
 * Vitals bad-behavior threshold evaluators, and 350-char review reply
 * validators for the CAD Google Play Console tab.
 */

import type {
  CadPlayCountryRow,
  CadPlayDailyPoint,
  CadPlayIssue,
  CadPlayKpis,
  CadPlayOrderRow,
  CadPlayOverview,
  CadPlayReviewRow,
  CadPlayStoreSource,
  CadPlaySyncInfo,
  CadPlayVitals,
} from '~/composables/useCadConsole'

export const DEFAULT_CAD_PLAY_PACKAGE = 'id.coreasia.downloader'
export const DEFAULT_CAD_PLAY_PRODUCT_ID = 'cad_android_pro_lifetime'
export const PLAY_REVIEW_REPLY_MAX_CHARS = 350

/**
 * Official Google Play Android Vitals overall bad-behavior thresholds (%).
 * Crash < 1.09%, ANR < 0.47%, Slow Cold Start < 20.0%, Stuck Background Wakelock < 0.10%.
 */
export const PLAY_VITALS_THRESHOLDS = {
  crash: 1.09,
  anr: 0.47,
  slow_start: 20.0,
  stuck_wakelock: 0.10,
} as const

export type PlayVitalMetricKey = keyof typeof PLAY_VITALS_THRESHOLDS
export type PlayVitalHealth = 'healthy' | 'warning' | 'critical'

export interface PlayVitalEvaluation {
  metric: PlayVitalMetricKey
  ratePct: number
  thresholdPct: number
  thresholdLabel: string
  status: PlayVitalHealth
  withinThreshold: boolean
}

export interface PlayReplyValidation {
  valid: boolean
  trimmed: string
  charCount: number
  remaining: number
  reason: 'ok' | 'empty' | 'too_long'
}

const DOT_GROUPED_ZERO_DECIMAL = new Set(['IDR', 'VND'])
const COMMA_GROUPED_ZERO_DECIMAL = new Set(['JPY', 'KRW', 'CLP', 'ISK', 'UGX'])

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function toNonNegNumber(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) && n >= 0 ? n : fallback
}

function toNonNegInt(v: unknown, fallback = 0): number {
  return Math.trunc(toNonNegNumber(v, fallback))
}

function toSignedInt(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  return Number.isFinite(n) ? Math.trunc(n) : fallback
}

function toNullableInt(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN
  return Number.isFinite(n) ? Math.trunc(n) : null
}

function toCleanString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback
}

function toNullableString(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const trimmed = v.trim()
  return trimmed.length > 0 ? v : null
}

function formatDotThousands(intVal: number): string {
  const sign = intVal < 0 ? '-' : ''
  const digits = String(Math.abs(Math.trunc(intVal)))
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/**
 * Formats Google Play `price_micros` (`amount = price_micros / 1_000_000`) cleanly
 * per ISO-4217 currency without float drift.
 * Examples:
 * - `(99_000_000_000, 'IDR')` -> `'IDR 99.000'`
 * - `(11_990_000, 'USD')`     -> `'USD 11.99'`
 */
export function formatPlayPriceMicros(
  priceMicros?: number | string | null,
  currency?: string | null,
): string {
  const code = (currency ?? '').trim().toUpperCase()
  const rawNum =
    typeof priceMicros === 'number'
      ? priceMicros
      : typeof priceMicros === 'string' && priceMicros.trim() !== ''
        ? Number(priceMicros)
        : NaN

  if (!Number.isFinite(rawNum)) {
    return code ? `${code} 0` : '-'
  }

  const micros = Math.round(rawNum)
  const amount = micros / 1_000_000

  if (!code) {
    if (micros === 0) return '-'
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  }

  if (DOT_GROUPED_ZERO_DECIMAL.has(code)) {
    return `${code} ${formatDotThousands(Math.round(amount))}`
  }

  if (COMMA_GROUPED_ZERO_DECIMAL.has(code)) {
    const formatted = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Math.round(amount))
    return `${code} ${formatted}`
  }

  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
  return `${code} ${formatted}`
}

/**
 * Evaluates a Play Developer Reporting rate (%) against Google Play's
 * bad-behavior threshold (`< 1.09%` crash, `< 0.47%` ANR, etc.).
 */
export function evaluatePlayVitalStatus(
  metric: PlayVitalMetricKey,
  ratePct?: number | null,
): PlayVitalEvaluation {
  const thresholdPct = PLAY_VITALS_THRESHOLDS[metric]
  const safeRate = toNonNegNumber(ratePct, 0)
  const decimals = metric === 'slow_start' ? 1 : 2
  const thresholdLabel = `< ${thresholdPct.toFixed(decimals)}%`

  if (safeRate >= thresholdPct) {
    return {
      metric,
      ratePct: safeRate,
      thresholdPct,
      thresholdLabel,
      status: 'critical',
      withinThreshold: false,
    }
  }

  if (safeRate >= thresholdPct * 0.75) {
    return {
      metric,
      ratePct: safeRate,
      thresholdPct,
      thresholdLabel,
      status: 'warning',
      withinThreshold: true,
    }
  }

  return {
    metric,
    ratePct: safeRate,
    thresholdPct,
    thresholdLabel,
    status: 'healthy',
    withinThreshold: true,
  }
}

/**
 * Counts Unicode code points (runes) so client validation matches Go's
 * `utf8.RuneCountInString` 1..350 rune enforcement on Play review replies.
 */
export function countPlayReplyChars(text?: string | null): number {
  return [...(text ?? '')].length
}

/**
 * Validates a Google Play developer reply draft (1..350 Unicode characters, non-blank).
 */
export function validatePlayReviewReply(text?: string | null): PlayReplyValidation {
  const raw = text ?? ''
  const trimmed = raw.trim()
  const charCount = countPlayReplyChars(raw)
  const trimmedCount = countPlayReplyChars(trimmed)
  const remaining = PLAY_REVIEW_REPLY_MAX_CHARS - charCount

  if (trimmedCount === 0) {
    return {
      valid: false,
      trimmed: '',
      charCount,
      remaining,
      reason: 'empty',
    }
  }

  if (charCount > PLAY_REVIEW_REPLY_MAX_CHARS || trimmedCount > PLAY_REVIEW_REPLY_MAX_CHARS) {
    return {
      valid: false,
      trimmed,
      charCount,
      remaining,
      reason: 'too_long',
    }
  }

  return {
    valid: true,
    trimmed,
    charCount,
    remaining,
    reason: 'ok',
  }
}

/**
 * Formats an ISO/RFC3339 timestamp explicitly in `Asia/Jakarta` (WIB)
 * regardless of the browser or test runner's local TZ.
 */
export function formatPlayTimestampWib(
  value?: string | null,
  locale: 'id' | 'en' = 'id',
): string {
  if (!value || typeof value !== 'string') return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '-'

  const formatted = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d)

  return `${formatted} WIB`
}

export function normalizeCadPlaySyncInfo(raw: unknown): CadPlaySyncInfo {
  const obj = isRecord(raw) ? raw : {}
  return {
    gcs_configured: obj.gcs_configured === true,
    publisher_configured: obj.publisher_configured === true,
    rtdn_secret_configured: obj.rtdn_secret_configured === true,
    last_attempt: toNullableString(obj.last_attempt),
    last_success: toNullableString(obj.last_success),
    error: toCleanString(obj.error, ''),
  }
}

export function normalizeCadPlayKpis(raw: unknown): CadPlayKpis {
  const obj = isRecord(raw) ? raw : {}
  return {
    active_devices: toNonNegInt(obj.active_devices),
    installs_30d: toNonNegInt(obj.installs_30d),
    uninstalls_30d: toNonNegInt(obj.uninstalls_30d),
    store_visitors_30d: toNonNegInt(obj.store_visitors_30d),
    store_acquisitions_30d: toNonNegInt(obj.store_acquisitions_30d),
    store_cvr_pct: toNonNegNumber(obj.store_cvr_pct),
    purchases_total: toNonNegInt(obj.purchases_total),
    purchases_30d: toNonNegInt(obj.purchases_30d),
    refunds_30d: toNonNegInt(obj.refunds_30d),
    avg_rating: Math.min(5, toNonNegNumber(obj.avg_rating)),
    reviews_count: toNonNegInt(obj.reviews_count),
  }
}

export function normalizeCadPlayIssue(raw: unknown): CadPlayIssue {
  const obj = isRecord(raw) ? raw : {}
  return {
    issue_id: toCleanString(obj.issue_id),
    type: toCleanString(obj.type, 'CRASH'),
    title: toCleanString(obj.title),
    subtitle: toCleanString(obj.subtitle),
    version_code: toNonNegInt(obj.version_code),
    error_count: toNonNegInt(obj.error_count),
    affected_users: toNonNegInt(obj.affected_users),
  }
}

export function normalizeCadPlayVitals(raw: unknown): CadPlayVitals {
  const obj = isRecord(raw) ? raw : {}
  const issues = Array.isArray(obj.top_issues)
    ? obj.top_issues.map(normalizeCadPlayIssue)
    : []
  return {
    crash_rate_pct: toNonNegNumber(obj.crash_rate_pct),
    anr_rate_pct: toNonNegNumber(obj.anr_rate_pct),
    slow_start_rate_pct: toNonNegNumber(obj.slow_start_rate_pct),
    stuck_wakelock_rate_pct: toNonNegNumber(obj.stuck_wakelock_rate_pct),
    distinct_users_7d: toNonNegInt(obj.distinct_users_7d),
    fresh_until: toNullableString(obj.fresh_until),
    top_issues: issues,
  }
}

export function normalizeCadPlayDailyPoint(raw: unknown): CadPlayDailyPoint {
  const obj = isRecord(raw) ? raw : {}
  const rawDay = toCleanString(obj.day)
  const day = rawDay.length >= 10 ? rawDay.slice(0, 10) : rawDay
  return {
    day,
    daily_installs: toNonNegInt(obj.daily_installs),
    daily_uninstalls: toNonNegInt(obj.daily_uninstalls),
    active_devices: toNonNegInt(obj.active_devices),
  }
}

export function normalizeCadPlayStoreSource(raw: unknown): CadPlayStoreSource {
  const obj = isRecord(raw) ? raw : {}
  return {
    source: toCleanString(obj.source, 'Organic'),
    visitors: toNonNegInt(obj.visitors),
    acquisitions: toNonNegInt(obj.acquisitions),
    cvr_pct: toNonNegNumber(obj.cvr_pct),
  }
}

export function normalizeCadPlayCountryRow(raw: unknown): CadPlayCountryRow {
  const obj = isRecord(raw) ? raw : {}
  return {
    country: toCleanString(obj.country, 'UN').toUpperCase(),
    installs: toNonNegInt(obj.installs),
    purchases: toNonNegInt(obj.purchases),
  }
}

export function normalizeCadPlayOrderRow(raw: unknown): CadPlayOrderRow {
  const obj = isRecord(raw) ? raw : {}
  return {
    id: toCleanString(obj.id),
    order_id: toNullableString(obj.order_id),
    product_id: toCleanString(obj.product_id, DEFAULT_CAD_PLAY_PRODUCT_ID),
    purchase_state: toCleanString(obj.purchase_state, 'unknown'),
    region_code: toNullableString(obj.region_code)?.toUpperCase() ?? null,
    currency: toNullableString(obj.currency)?.toUpperCase() ?? null,
    price_micros: toNonNegInt(obj.price_micros),
    acknowledgement_state: toCleanString(obj.acknowledgement_state, 'unknown'),
    notification_type: toSignedInt(obj.notification_type),
    event_at: toCleanString(obj.event_at),
  }
}

export function normalizeCadPlayReviewRow(raw: unknown): CadPlayReviewRow {
  const obj = isRecord(raw) ? raw : {}
  const rawStars = toNonNegInt(obj.star_rating, 5)
  const starRating = Math.min(5, Math.max(1, rawStars || 5))
  return {
    review_id: toCleanString(obj.review_id),
    author_name: toCleanString(obj.author_name),
    star_rating: starRating,
    comment: toCleanString(obj.comment),
    app_version_name: toNullableString(obj.app_version_name),
    app_version_code: toNullableInt(obj.app_version_code),
    device: toNullableString(obj.device),
    reviewed_at: toCleanString(obj.reviewed_at),
    reply_text: toNullableString(obj.reply_text),
    replied_at: toNullableString(obj.replied_at),
  }
}

export function normalizeCadPlayOverview(raw: unknown): CadPlayOverview {
  const obj = isRecord(raw) ? raw : {}
  const daily = Array.isArray(obj.daily_installs)
    ? obj.daily_installs.map(normalizeCadPlayDailyPoint).sort((a, b) => a.day.localeCompare(b.day))
    : []
  return {
    package_name: toCleanString(obj.package_name).trim() || DEFAULT_CAD_PLAY_PACKAGE,
    product_id: toCleanString(obj.product_id).trim() || DEFAULT_CAD_PLAY_PRODUCT_ID,
    sync: normalizeCadPlaySyncInfo(obj.sync),
    kpis: normalizeCadPlayKpis(obj.kpis),
    vitals: normalizeCadPlayVitals(obj.vitals),
    daily_installs: daily,
    store_by_source: Array.isArray(obj.store_by_source)
      ? obj.store_by_source.map(normalizeCadPlayStoreSource)
      : [],
    by_country: Array.isArray(obj.by_country)
      ? obj.by_country.map(normalizeCadPlayCountryRow)
      : [],
    recent_orders: Array.isArray(obj.recent_orders)
      ? obj.recent_orders.map(normalizeCadPlayOrderRow)
      : [],
    reviews: Array.isArray(obj.reviews)
      ? obj.reviews.map(normalizeCadPlayReviewRow)
      : [],
  }
}

export function slicePlayDailyWindow(
  points: readonly CadPlayDailyPoint[],
  days: 14 | 30,
): CadPlayDailyPoint[] {
  if (points.length <= days) return [...points]
  return points.slice(points.length - days)
}
