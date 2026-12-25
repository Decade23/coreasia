import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import {
  DEFAULT_CAD_PLAY_PACKAGE,
  DEFAULT_CAD_PLAY_PRODUCT_ID,
  PLAY_REVIEW_REPLY_MAX_CHARS,
  PLAY_VITALS_THRESHOLDS,
  countPlayReplyChars,
  evaluatePlayVitalStatus,
  formatPlayPriceMicros,
  formatPlayTimestampWib,
  normalizeCadPlayOverview,
  slicePlayDailyWindow,
  validatePlayReviewReply,
} from '../../utils/cadPlayConsole'
import { consoleMessages } from '../../composables/useConsoleI18n'

const EMOJI_RE = /\p{Extended_Pictographic}/u

describe('CAD Google Play Console DTO normalization', () => {
  it('normalizes empty, null, or partial payloads safely with [] arrays and 0 defaults', () => {
    const empty = normalizeCadPlayOverview(null)
    expect(empty.package_name).toBe(DEFAULT_CAD_PLAY_PACKAGE)
    expect(empty.product_id).toBe(DEFAULT_CAD_PLAY_PRODUCT_ID)
    expect(empty.sync).toEqual({
      gcs_configured: false,
      publisher_configured: false,
      rtdn_secret_configured: false,
      last_attempt: null,
      last_success: null,
      error: '',
    })
    expect(empty.kpis).toEqual({
      active_devices: 0,
      installs_30d: 0,
      uninstalls_30d: 0,
      store_visitors_30d: 0,
      store_acquisitions_30d: 0,
      store_cvr_pct: 0,
      purchases_total: 0,
      purchases_30d: 0,
      refunds_30d: 0,
      avg_rating: 0,
      reviews_count: 0,
    })
    expect(empty.vitals).toEqual({
      crash_rate_pct: 0,
      anr_rate_pct: 0,
      slow_start_rate_pct: 0,
      stuck_wakelock_rate_pct: 0,
      distinct_users_7d: 0,
      fresh_until: null,
      top_issues: [],
    })
    expect(empty.daily_installs).toEqual([])
    expect(empty.store_by_source).toEqual([])
    expect(empty.by_country).toEqual([])
    expect(empty.recent_orders).toEqual([])
    expect(empty.reviews).toEqual([])
  })

  it('normalizes full Gateway payload, sorts daily_installs chronologically, and clamps invalid bounds', () => {
    const raw = {
      package_name: 'id.coreasia.downloader',
      product_id: 'cad_android_pro_lifetime',
      sync: {
        gcs_configured: true,
        publisher_configured: true,
        rtdn_secret_configured: false,
        last_attempt: '2026-12-25T05:30:00Z',
        last_success: '2026-12-25T05:30:00Z',
        error: '',
      },
      kpis: {
        active_devices: 412,
        installs_30d: 530,
        uninstalls_30d: 48,
        store_visitors_30d: 2400,
        store_acquisitions_30d: 504,
        store_cvr_pct: '21.0',
        purchases_total: 86,
        purchases_30d: 34,
        refunds_30d: 1,
        avg_rating: 4.85,
        reviews_count: 27,
      },
      vitals: {
        crash_rate_pct: '0.18',
        anr_rate_pct: '0.04',
        slow_start_rate_pct: 3.4,
        stuck_wakelock_rate_pct: 0.01,
        distinct_users_7d: 295,
        fresh_until: '2026-12-24T23:59:59Z',
        top_issues: [
          {
            issue_id: 'iss-1',
            type: 'CRASH',
            title: 'java.lang.IllegalStateException',
            subtitle: 'id.coreasia.downloader.EngineService.onStart',
            version_code: '10002',
            error_count: 3,
            affected_users: 2,
          },
        ],
      },
      daily_installs: [
        { day: '2026-12-25T00:00:00Z', daily_installs: 28, daily_uninstalls: 2, active_devices: 412 },
        { day: '2026-12-23', daily_installs: 19, daily_uninstalls: 1, active_devices: 380 },
        { day: '2026-12-24', daily_installs: 24, daily_uninstalls: 3, active_devices: 396 },
      ],
      store_by_source: [
        { source: 'Google Play search', visitors: 1500, acquisitions: 360, cvr_pct: 24.0 },
      ],
      by_country: [
        { country: 'id', installs: 340, purchases: 62 },
        { country: 'us', installs: 95, purchases: 14 },
      ],
      recent_orders: [
        {
          id: '4f3b6a48-90c2-42f0-90a2-0f1234567890',
          order_id: 'GPA.3312-8841-9920-11024',
          product_id: 'cad_android_pro_lifetime',
          purchase_state: 'purchased',
          region_code: 'id',
          currency: 'idr',
          price_micros: 99_000_000_000,
          acknowledgement_state: 'acknowledged',
          notification_type: 1,
          event_at: '2026-12-25T04:15:00Z',
        },
      ],
      reviews: [
        {
          review_id: 'rev-101',
          author_name: 'Rizky Pratama',
          star_rating: 9,
          comment: 'Unduhan stabil di latar belakang dan hemat baterai.',
          app_version_name: '1.0.2',
          app_version_code: 10003,
          device: 'a56x',
          reviewed_at: '2026-12-25T03:00:00Z',
          reply_text: '   ',
          replied_at: null,
        },
      ],
    }

    const norm = normalizeCadPlayOverview(raw)
    expect(norm.kpis.store_cvr_pct).toBe(21)
    expect(norm.vitals.crash_rate_pct).toBe(0.18)
    expect(norm.vitals.top_issues[0]?.version_code).toBe(10002)
    expect(norm.daily_installs.map(d => d.day)).toEqual(['2026-12-23', '2026-12-24', '2026-12-25'])
    expect(norm.by_country[0]?.country).toBe('ID')
    expect(norm.recent_orders[0]?.region_code).toBe('ID')
    expect(norm.recent_orders[0]?.currency).toBe('IDR')
    expect(norm.reviews[0]?.star_rating).toBe(5)
    expect(norm.reviews[0]?.reply_text).toBeNull()
  })

  it('slices 14d and 30d daily windows without mutating source data', () => {
    const points = Array.from({ length: 20 }, (_, i) => ({
      day: `2026-12-${String(i + 1).padStart(2, '0')}`,
      daily_installs: i + 1,
      daily_uninstalls: 0,
      active_devices: 100 + i,
    }))
    const w14 = slicePlayDailyWindow(points, 14)
    const w30 = slicePlayDailyWindow(points, 30)
    expect(w14).toHaveLength(14)
    expect(w14[0]?.day).toBe('2026-12-07')
    expect(w14[13]?.day).toBe('2026-12-20')
    expect(w30).toHaveLength(20)
  })
})

describe('CAD Google Play price_micros currency formatter', () => {
  it('formats IDR 99.000 from 99_000_000_000 and USD 11.99 from 11_990_000 cleanly', () => {
    expect(formatPlayPriceMicros(99_000_000_000, 'IDR')).toBe('IDR 99.000')
    expect(formatPlayPriceMicros(149_000_000_000, 'idr')).toBe('IDR 149.000')
    expect(formatPlayPriceMicros(11_990_000, 'USD')).toBe('USD 11.99')
    expect(formatPlayPriceMicros(12_000_000, 'usd')).toBe('USD 12.00')
  })

  it('handles other zero-decimal and decimal currencies plus empty/zero edge cases', () => {
    expect(formatPlayPriceMicros(1_800_000_000, 'JPY')).toBe('JPY 1,800')
    expect(formatPlayPriceMicros(249_000_000_000, 'VND')).toBe('VND 249.000')
    expect(formatPlayPriceMicros('99000000000', 'IDR')).toBe('IDR 99.000')
    expect(formatPlayPriceMicros(0, 'IDR')).toBe('IDR 0')
    expect(formatPlayPriceMicros(0, 'USD')).toBe('USD 0.00')
    expect(formatPlayPriceMicros(0, null)).toBe('-')
    expect(formatPlayPriceMicros(null, '')).toBe('-')
  })
})

describe('Android Vitals bad-behavior threshold helpers', () => {
  it('evaluates Crash Rate (< 1.09%) and ANR Rate (< 0.47%) across healthy, warning, and critical zones', () => {
    expect(PLAY_VITALS_THRESHOLDS.crash).toBe(1.09)
    expect(PLAY_VITALS_THRESHOLDS.anr).toBe(0.47)

    const crashHealthy = evaluatePlayVitalStatus('crash', 0.15)
    expect(crashHealthy.status).toBe('healthy')
    expect(crashHealthy.withinThreshold).toBe(true)
    expect(crashHealthy.thresholdLabel).toBe('< 1.09%')

    const crashWarn = evaluatePlayVitalStatus('crash', 0.92)
    expect(crashWarn.status).toBe('warning')
    expect(crashWarn.withinThreshold).toBe(true)

    const crashCrit = evaluatePlayVitalStatus('crash', 1.09)
    expect(crashCrit.status).toBe('critical')
    expect(crashCrit.withinThreshold).toBe(false)

    const anrHealthy = evaluatePlayVitalStatus('anr', 0.05)
    expect(anrHealthy.status).toBe('healthy')
    expect(anrHealthy.withinThreshold).toBe(true)
    expect(anrHealthy.thresholdLabel).toBe('< 0.47%')

    const anrWarn = evaluatePlayVitalStatus('anr', 0.4)
    expect(anrWarn.status).toBe('warning')
    expect(anrWarn.withinThreshold).toBe(true)

    const anrCrit = evaluatePlayVitalStatus('anr', 0.47)
    expect(anrCrit.status).toBe('critical')
    expect(anrCrit.withinThreshold).toBe(false)
  })

  it('evaluates Slow Cold Start and Stuck Background Wakelock safely including null/negative inputs', () => {
    expect(evaluatePlayVitalStatus('slow_start', null).status).toBe('healthy')
    expect(evaluatePlayVitalStatus('slow_start', 21.5).status).toBe('critical')
    expect(evaluatePlayVitalStatus('stuck_wakelock', 0.02).status).toBe('healthy')
    expect(evaluatePlayVitalStatus('stuck_wakelock', 0.12).status).toBe('critical')
  })
})

describe('Play Store 350-character review reply validator & WIB timestamps', () => {
  it('enforces 1..350 Unicode character limits accurately', () => {
    expect(PLAY_REVIEW_REPLY_MAX_CHARS).toBe(350)

    expect(validatePlayReviewReply('')).toMatchObject({
      valid: false,
      reason: 'empty',
      charCount: 0,
      remaining: 350,
    })

    expect(validatePlayReviewReply('   \n\t  ')).toMatchObject({
      valid: false,
      reason: 'empty',
    })

    const okReply = validatePlayReviewReply('  Terima kasih atas masukannya, sudah kami perbaiki di v1.0.2.  ')
    expect(okReply.valid).toBe(true)
    expect(okReply.reason).toBe('ok')
    expect(okReply.trimmed).toBe('Terima kasih atas masukannya, sudah kami perbaiki di v1.0.2.')

    const exact350 = 'a'.repeat(350)
    expect(validatePlayReviewReply(exact350)).toMatchObject({
      valid: true,
      reason: 'ok',
      charCount: 350,
      remaining: 0,
    })

    const over351 = 'a'.repeat(351)
    expect(validatePlayReviewReply(over351)).toMatchObject({
      valid: false,
      reason: 'too_long',
      charCount: 351,
      remaining: -1,
    })

    // Multi-byte surrogate pair code points counted as single runes (matching Go utf8.RuneCountInString)
    const multiByte350 = '★'.repeat(350)
    expect(countPlayReplyChars(multiByte350)).toBe(350)
    expect(validatePlayReviewReply(multiByte350).valid).toBe(true)
  })

  it('formats UTC timestamps in WIB (Asia/Jakarta) deterministically regardless of process TZ', () => {
    expect(formatPlayTimestampWib(null)).toBe('-')
    expect(formatPlayTimestampWib('not-a-date')).toBe('-')
    const idFormatted = formatPlayTimestampWib('2026-12-25T05:30:00Z', 'id')
    const enFormatted = formatPlayTimestampWib('2026-12-25T05:30:00Z', 'en')
    expect(idFormatted).toContain('2026')
    expect(idFormatted).toContain('WIB')
    expect(idFormatted).toMatch(/12[:.]30/)
    expect(enFormatted).toContain('12:30')
    expect(enFormatted).toContain('WIB')
  })
})

describe('useCadConsole Google Play actions (fetchPlayOverview, syncPlayNow, replyPlayReview)', () => {
  const apiGet = vi.fn()
  const apiPost = vi.fn()
  const toastSuccess = vi.fn()
  const toastError = vi.fn()

  let createCadConsole: typeof import('../../composables/useCadConsole').useCadConsole

  beforeAll(async () => {
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('useAdminApi', () => ({
      get: apiGet,
      post: apiPost,
      put: vi.fn(),
      del: vi.fn(),
    }))
    vi.stubGlobal('useToast', () => ({
      success: toastSuccess,
      error: toastError,
      warning: vi.fn(),
    }))
    vi.stubGlobal('useConsoleI18n', () => ({
      tc: (key: string) => key,
      locale: ref<'id' | 'en'>('id'),
    }))
    const mod = await import('../../composables/useCadConsole')
    createCadConsole = mod.useCadConsole
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  beforeEach(() => {
    apiGet.mockReset()
    apiPost.mockReset()
    toastSuccess.mockReset()
    toastError.mockReset()
  })

  it('fetches, syncs, and replies to reviews in-place with proper URL encoding and validation', async () => {
    const cad = createCadConsole()

    apiGet.mockResolvedValueOnce({
      data: {
        package_name: 'id.coreasia.downloader',
        product_id: 'cad_android_pro_lifetime',
        reviews: [
          {
            review_id: 'rev_abc-123',
            author_name: 'Andi',
            star_rating: 5,
            comment: 'Mantap dan cepat',
            app_version_name: '1.0.2',
            app_version_code: 10003,
            device: 'Pixel 8',
            reviewed_at: '2026-12-25T02:00:00Z',
            reply_text: null,
            replied_at: null,
          },
        ],
      },
    })

    await cad.fetchPlayOverview()
    expect(apiGet).toHaveBeenCalledWith('/admin/cad/play/overview')
    expect(cad.playLoading.value).toBe(false)
    expect(cad.playOverview.value?.reviews).toHaveLength(1)

    // Client-side guard blocks > 350 chars before hitting API
    const tooLongOk = await cad.replyPlayReview('rev_abc-123', 'x'.repeat(351))
    expect(tooLongOk).toBe(false)
    expect(apiPost).not.toHaveBeenCalled()
    expect(toastError).toHaveBeenCalledWith('cad.playReplyTooLong')

    // Valid reply updates playOverview.value.reviews in-place
    apiPost.mockResolvedValueOnce({
      data: {
        review_id: 'rev_abc-123',
        author_name: 'Andi',
        star_rating: 5,
        comment: 'Mantap dan cepat',
        app_version_name: '1.0.2',
        app_version_code: 10003,
        device: 'Pixel 8',
        reviewed_at: '2026-12-25T02:00:00Z',
        reply_text: 'Terima kasih sudah memakai CoreAsia Download Manager.',
        replied_at: '2026-12-25T05:45:00Z',
      },
    })

    const replyOk = await cad.replyPlayReview(
      'rev_abc-123',
      '  Terima kasih sudah memakai CoreAsia Download Manager.  ',
    )
    expect(replyOk).toBe(true)
    expect(apiPost).toHaveBeenCalledWith('/admin/cad/play/reviews/rev_abc-123/reply', {
      reply_text: 'Terima kasih sudah memakai CoreAsia Download Manager.',
    })
    expect(cad.replyingReviewId.value).toBeNull()
    expect(cad.playOverview.value?.reviews[0]?.reply_text).toBe(
      'Terima kasih sudah memakai CoreAsia Download Manager.',
    )
    expect(toastSuccess).toHaveBeenCalledWith('cad.playReplySent')

    // syncPlayNow updates playOverview from { synced: true, overview }
    apiPost.mockResolvedValueOnce({
      data: {
        synced: true,
        overview: {
          package_name: 'id.coreasia.downloader',
          product_id: 'cad_android_pro_lifetime',
          kpis: { active_devices: 512 },
        },
      },
    })
    const syncOk = await cad.syncPlayNow()
    expect(syncOk).toBe(true)
    expect(apiPost).toHaveBeenLastCalledWith('/admin/cad/play/sync')
    expect(cad.playOverview.value?.kpis.active_devices).toBe(512)
    expect(cad.playSyncing.value).toBe(false)
    expect(toastSuccess).toHaveBeenCalledWith('cad.playSyncSuccess')
  })

  it('handles gateway errors gracefully on fetchPlayOverview, syncPlayNow, and replyPlayReview', async () => {
    const cad = createCadConsole()

    apiGet.mockRejectedValueOnce(new Error('network down'))
    const res = await cad.fetchPlayOverview()
    expect(res).toBeNull()
    expect(cad.playLoading.value).toBe(false)
    expect(toastError).toHaveBeenCalledWith('cad.loadFailed')

    apiPost.mockRejectedValueOnce({ data: { errors: { message: 'GCS bucket forbidden' } } })
    const syncOk = await cad.syncPlayNow()
    expect(syncOk).toBe(false)
    expect(cad.playSyncing.value).toBe(false)
    expect(toastError).toHaveBeenLastCalledWith('GCS bucket forbidden')
  })
})

describe('CAD Play Console source craft, strict TypeScript & bilingual microcopy verification', () => {
  it('ensures pages/console/cad/index.vue has zero native <select>, alert(, prompt(, confirm(, or native HTML title tooltips', () => {
    const pageSrc = readFileSync(resolve(__dirname, '../../pages/console/cad/index.vue'), 'utf8')

    expect(pageSrc).not.toMatch(/<select[\s>]/i)
    expect(pageSrc).not.toMatch(/\b(?:window\.)?alert\s*\(/)
    expect(pageSrc).not.toMatch(/\b(?:window\.)?prompt\s*\(/)
    expect(pageSrc).not.toMatch(/\b(?:window\.)?confirm\s*\(/)
    expect(pageSrc).not.toMatch(/type=["']checkbox["']/)
    expect(pageSrc).not.toMatch(EMOJI_RE)
    expect(pageSrc).not.toContain('—')

    // Only ConsoleModal is allowed to pass :title="..."; zero native HTML title attributes on buttons/divs
    const titleMatches = [...pageSrc.matchAll(/<[a-zA-Z0-9-]+[^>]*\s:?title=/g)]
    for (const m of titleMatches) {
      expect(m[0]).toMatch(/^<ConsoleModal\b/)
    }

    expect(pageSrc).toContain("key: 'play'")
    expect(pageSrc).toContain('cad.fetchPlayOverview()')
    expect(pageSrc).toContain('cad.syncPlayNow()')
    expect(pageSrc).toContain('cad.replyPlayReview(')
    expect(pageSrc).toContain('PLAY_REVIEW_REPLY_MAX_CHARS')
    expect(pageSrc).toContain('ca-shimmer')
    expect(pageSrc).toContain('tabular-nums')
  })

  it('ensures useCadConsole.ts and cadPlayConsole.ts export all 10 Play interfaces with zero any', () => {
    const composableSrc = readFileSync(resolve(__dirname, '../../composables/useCadConsole.ts'), 'utf8')
    const helperSrc = readFileSync(resolve(__dirname, '../../utils/cadPlayConsole.ts'), 'utf8')

    for (const iface of [
      'CadPlayOverview',
      'CadPlaySyncInfo',
      'CadPlayKpis',
      'CadPlayVitals',
      'CadPlayIssue',
      'CadPlayDailyPoint',
      'CadPlayStoreSource',
      'CadPlayCountryRow',
      'CadPlayOrderRow',
      'CadPlayReviewRow',
    ]) {
      expect(composableSrc).toContain(`export interface ${iface}`)
    }

    // Strip comments before checking for TypeScript `any`
    const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')
    expect(stripComments(composableSrc)).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>/)
    expect(stripComments(helperSrc)).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>/)
  })

  it('maintains 100% ID/EN key parity, zero emojis, and zero stiff dictionary terms in cad console i18n', () => {
    const idKeys = Object.keys(consoleMessages.id.cad).sort()
    const enKeys = Object.keys(consoleMessages.en.cad).sort()
    expect(idKeys).toEqual(enKeys)

    const allCadStrings = [
      ...Object.values(consoleMessages.id.cad),
      ...Object.values(consoleMessages.en.cad),
    ]
    const stiffTerms = /\b(?:peramban|papan klip|baki sistem|luring|daring|entitas|eksekusi|loopback)\b/i

    for (const text of allCadStrings) {
      expect(text).not.toMatch(EMOJI_RE)
      expect(text).not.toMatch(stiffTerms)
    }
  })
})
