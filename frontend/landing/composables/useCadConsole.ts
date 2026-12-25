/**
 * CoreAsia Download Manager (CAD) console composable —
 * licenses, devices/installations, analytics, and Google Play (Android) operations.
 */

import type { CadPlatformCounts } from '~/utils/cadCheckout'
import {
  normalizeCadPlayOverview,
  normalizeCadPlayReviewRow,
  validatePlayReviewReply,
} from '~/utils/cadPlayConsole'

export interface CadLicense {
  id: string
  key_masked: string
  email: string | null
  holder_name?: string | null
  tier: string
  /** "cad" | "cad_android" | "mounter" — baris lama tanpa field ini dianggap "cad". */
  product?: string
  status: string
  order_ref: string | null
  device_limit: number
  device_count: number
  platform: string | null
  expires_at: string | null
  last_transfer_at?: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export interface CadDevice {
  id: string
  license_id: string | null
  device_hash: string
  app_version: string | null
  os_version: string | null
  platform: string | null
  revoked: boolean
  first_seen: string
  last_seen: string
}

export interface CadCount {
  label: string
  count: number
}

export interface CadTimePoint {
  date: string
  count: number
}

export interface CadEngagementSummary {
  dau: number
  wau: number
  mau: number
  installs_7d: number
  installs_30d: number
  stickiness_pct: number
}

export interface CadTrialCohortSummary {
  trial_window_days: number
  active_trials: number
  expired_unconverted: number
  converted_paid_30d: number
  trial_expired_30d: number
  conversion_rate_pct: number
  paywall_to_buy_pct: number
  buy_to_activate_pct: number
}

export interface CadDownloadHealthSummary {
  started_30d: number
  completed_30d: number
  success_rate_pct: number
  crashes_30d: number
  updates_30d: number
}

export interface CadSummary {
  total_licenses: number
  active_licenses: number
  unsold_pool: number
  total_devices: number
  active_devices: number
  engagement?: CadEngagementSummary
  trial_cohorts?: CadTrialCohortSummary
  download_health?: CadDownloadHealthSummary
  by_platform?: CadPlatformCounts
  events_by_platform?: CadPlatformCounts
  by_version: CadCount[]
  by_os: CadCount[]
  by_country: CadCount[]
  daily_active: CadTimePoint[]
  daily_installs?: CadTimePoint[]
  daily_activations?: CadTimePoint[]
  funnel_30d: CadCount[]
  sales_by_ref: CadCount[]
}

export interface CadPlaySyncInfo {
  gcs_configured: boolean
  publisher_configured: boolean
  rtdn_secret_configured: boolean
  last_attempt: string | null
  last_success: string | null
  error: string
}

export interface CadPlayKpis {
  active_devices: number
  installs_30d: number
  uninstalls_30d: number
  store_visitors_30d: number
  store_acquisitions_30d: number
  store_cvr_pct: number
  purchases_total: number
  purchases_30d: number
  refunds_30d: number
  avg_rating: number
  reviews_count: number
}

export interface CadPlayIssue {
  issue_id: string
  type: string
  title: string
  subtitle: string
  version_code: number
  error_count: number
  affected_users: number
}

export interface CadPlayVitals {
  crash_rate_pct: number
  anr_rate_pct: number
  slow_start_rate_pct: number
  stuck_wakelock_rate_pct: number
  distinct_users_7d: number
  fresh_until: string | null
  top_issues: CadPlayIssue[]
}

export interface CadPlayDailyPoint {
  day: string
  daily_installs: number
  daily_uninstalls: number
  active_devices: number
}

export interface CadPlayStoreSource {
  source: string
  visitors: number
  acquisitions: number
  cvr_pct: number
}

export interface CadPlayCountryRow {
  country: string
  installs: number
  purchases: number
}

export interface CadPlayOrderRow {
  id: string
  order_id: string | null
  product_id: string
  purchase_state: string
  region_code: string | null
  currency: string | null
  price_micros: number
  acknowledgement_state: string
  notification_type: number
  event_at: string
}

export interface CadPlayReviewRow {
  review_id: string
  author_name: string
  star_rating: number
  comment: string
  app_version_name: string | null
  app_version_code: number | null
  device: string | null
  reviewed_at: string
  reply_text: string | null
  replied_at: string | null
}

export interface CadPlayOverview {
  package_name: string
  product_id: string
  sync: CadPlaySyncInfo
  kpis: CadPlayKpis
  vitals: CadPlayVitals
  daily_installs: CadPlayDailyPoint[]
  store_by_source: CadPlayStoreSource[]
  by_country: CadPlayCountryRow[]
  recent_orders: CadPlayOrderRow[]
  reviews: CadPlayReviewRow[]
}

interface CadPlaySyncResponse {
  synced?: boolean
  overview?: CadPlayOverview
}

function extractApiErrorMessage(err: unknown, fallback: string): string {
  const response = err as { data?: { errors?: { message?: unknown } } } | null
  const msg = response?.data?.errors?.message
  return typeof msg === 'string' && msg.trim().length > 0 ? msg : fallback
}

export const useCadConsole = () => {
  const api = useAdminApi()
  const toast = useToast()
  const { tc } = useConsoleI18n()

  const licenses = ref<CadLicense[]>([])
  const devices = ref<CadDevice[]>([])
  const summary = ref<CadSummary | null>(null)
  const loading = ref(false)
  const saving = ref(false)

  const playOverview = ref<CadPlayOverview | null>(null)
  const playLoading = ref(false)
  const playSyncing = ref(false)
  const replyingReviewId = ref<string | null>(null)

  // Filter produk aktif untuk list lisensi ('' = semua). Diingat di sini supaya
  // refetch internal setelah mutasi (generate/import/revoke/delete) tetap memakai
  // filter yang sedang aktif di UI.
  const licenseProduct = ref('')
  const devicePlatform = ref('')

  const fetchLicenses = async (product?: string) => {
    if (product !== undefined) licenseProduct.value = product
    loading.value = true
    try {
      const res = await api.get<CadLicense[]>(
        '/admin/cad/licenses',
        licenseProduct.value ? { product: licenseProduct.value } : undefined,
      )
      licenses.value = res.data || []
    } catch {
      toast.error(tc('cad.loadFailed'))
    } finally {
      loading.value = false
    }
  }

  const fetchDevices = async (platform?: string) => {
    if (platform !== undefined) devicePlatform.value = platform
    loading.value = true
    try {
      const res = await api.get<CadDevice[]>(
        '/admin/cad/devices',
        devicePlatform.value ? { platform: devicePlatform.value } : undefined,
      )
      devices.value = res.data || []
    } catch {
      toast.error(tc('cad.loadFailed'))
    } finally {
      loading.value = false
    }
  }

  const fetchAnalytics = async () => {
    loading.value = true
    try {
      const res = await api.get<CadSummary>('/admin/cad/analytics')
      summary.value = res.data
    } catch {
      toast.error(tc('cad.loadFailed'))
    } finally {
      loading.value = false
    }
  }

  const fetchPlayOverview = async (): Promise<CadPlayOverview | null> => {
    playLoading.value = true
    try {
      const res = await api.get<CadPlayOverview>('/admin/cad/play/overview')
      const normalized = normalizeCadPlayOverview(res.data)
      playOverview.value = normalized
      return normalized
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, tc('cad.loadFailed')))
      return null
    } finally {
      playLoading.value = false
    }
  }

  const syncPlayNow = async (): Promise<boolean> => {
    playSyncing.value = true
    try {
      const res = await api.post<CadPlaySyncResponse | CadPlayOverview>('/admin/cad/play/sync')
      const payload = res.data
      if (payload && typeof payload === 'object' && 'overview' in payload && payload.overview) {
        playOverview.value = normalizeCadPlayOverview(payload.overview)
      } else if (payload && typeof payload === 'object' && 'package_name' in payload) {
        playOverview.value = normalizeCadPlayOverview(payload)
      } else {
        await fetchPlayOverview()
      }
      toast.success(tc('cad.playSyncSuccess'))
      return true
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, tc('cad.playSyncFailed')))
      return false
    } finally {
      playSyncing.value = false
    }
  }

  const replyPlayReview = async (reviewId: string, replyText: string): Promise<boolean> => {
    const cleanId = reviewId.trim()
    if (!cleanId) {
      toast.error(tc('cad.playReplyFailed'))
      return false
    }
    const validation = validatePlayReviewReply(replyText)
    if (!validation.valid) {
      toast.error(validation.reason === 'too_long' ? tc('cad.playReplyTooLong') : tc('cad.playReplyEmpty'))
      return false
    }

    replyingReviewId.value = cleanId
    try {
      const res = await api.post<CadPlayReviewRow | { review?: CadPlayReviewRow }>(
        `/admin/cad/play/reviews/${encodeURIComponent(cleanId)}/reply`,
        { reply_text: validation.trimmed },
      )
      const data = res.data
      const returnedReview =
        data && typeof data === 'object' && 'review' in data && data.review
          ? data.review
          : (data as CadPlayReviewRow | undefined)

      if (playOverview.value) {
        const idx = playOverview.value.reviews.findIndex(r => r.review_id === cleanId)
        if (idx >= 0) {
          const current = playOverview.value.reviews[idx]!
          const merged = returnedReview && returnedReview.review_id
            ? normalizeCadPlayReviewRow(returnedReview)
            : normalizeCadPlayReviewRow({
                ...current,
                reply_text: validation.trimmed,
                replied_at: new Date().toISOString(),
              })
          const nextReviews = [...playOverview.value.reviews]
          nextReviews.splice(idx, 1, merged)
          playOverview.value = {
            ...playOverview.value,
            reviews: nextReviews,
          }
        }
      }

      toast.success(tc('cad.playReplySent'))
      return true
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, tc('cad.playReplyFailed')))
      return false
    } finally {
      replyingReviewId.value = null
    }
  }

  const importKeys = async (keys: string[], tier = 'lifetime'): Promise<boolean> => {
    saving.value = true
    try {
      const res = await api.post<{ imported: number; submitted: number }>('/admin/cad/licenses/import', { keys, tier })
      toast.success(tc('cad.imported', { n: res.data?.imported ?? 0, total: res.data?.submitted ?? keys.length }))
      await fetchLicenses()
      return true
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, tc('cad.actionFailed')))
      return false
    } finally {
      saving.value = false
    }
  }

  const generateKeys = async (email: string, tier = 'lifetime', count = 1, sendEmail = false, product = 'cad'): Promise<string[]> => {
    saving.value = true
    try {
      const res = await api.post<{ keys: string[]; count: number; emailed: number }>('/admin/cad/licenses/generate', { email, tier, count, send_email: sendEmail, product })
      const keys = res.data?.keys ?? []
      toast.success(sendEmail && (res.data?.emailed ?? 0) > 0
        ? tc('cad.generatedEmailed', { n: keys.length })
        : tc('cad.generated', { n: keys.length }))
      await fetchLicenses()
      return keys
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, tc('cad.actionFailed')))
      return []
    } finally {
      saving.value = false
    }
  }

  const setStatus = async (id: string, status: string): Promise<boolean> => {
    saving.value = true
    try {
      await api.put(`/admin/cad/licenses/${id}`, { status })
      toast.success(tc('cad.updated'))
      await fetchLicenses()
      return true
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, tc('cad.actionFailed')))
      return false
    } finally {
      saving.value = false
    }
  }

  const deleteLicense = async (id: string): Promise<boolean> => {
    saving.value = true
    try {
      await api.del(`/admin/cad/licenses/${id}`)
      toast.success(tc('cad.deleted'))
      await fetchLicenses()
      return true
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, tc('cad.actionFailed')))
      return false
    } finally {
      saving.value = false
    }
  }

  const deactivateDevice = async (deviceId: string): Promise<boolean> => {
    saving.value = true
    try {
      await api.post('/admin/cad/devices/' + deviceId + '/deactivate')
      toast.success(tc('cad.deviceReleased'))
      await fetchDevices()
      return true
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, tc('cad.actionFailed')))
      return false
    } finally {
      saving.value = false
    }
  }

  const copyKey = async (id: string): Promise<void> => {
    try {
      const res = await api.get<{ license_key: string }>(`/admin/cad/licenses/${id}/copy`)
      if (res.data?.license_key) {
        await navigator.clipboard.writeText(res.data.license_key)
        toast.success(tc('cad.copied'))
      }
    } catch {
      toast.error(tc('cad.actionFailed'))
    }
  }

  return {
    licenses,
    devices,
    summary,
    loading,
    saving,
    playOverview,
    playLoading,
    playSyncing,
    replyingReviewId,
    fetchLicenses,
    fetchDevices,
    fetchAnalytics,
    fetchPlayOverview,
    syncPlayNow,
    replyPlayReview,
    importKeys,
    generateKeys,
    setStatus,
    deleteLicense,
    copyKey,
    deactivateDevice,
  }
}
