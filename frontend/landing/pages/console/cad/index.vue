<script setup lang="ts">
import { normalizePlatformBreakdown } from '~/utils/cadCheckout'
import {
  DEFAULT_CAD_PLAY_PACKAGE,
  DEFAULT_CAD_PLAY_PRODUCT_ID,
  PLAY_REVIEW_REPLY_MAX_CHARS,
  evaluatePlayVitalStatus,
  formatPlayPriceMicros,
  formatPlayTimestampWib,
  slicePlayDailyWindow,
  validatePlayReviewReply,
  type PlayVitalHealth,
} from '~/utils/cadPlayConsole'
import type { CadPlayDailyPoint, CadPlayReviewRow } from '~/composables/useCadConsole'

definePageMeta({ layout: 'console', middleware: 'console' })

const route = useRoute()
const { tc, locale } = useConsoleI18n()
const { can } = usePermissions()
const cad = useCadConsole()
const {
  licenses,
  devices,
  summary,
  loading,
  saving,
  playOverview,
  playLoading,
  playSyncing,
  replyingReviewId,
} = cad

type Tab = 'analytics' | 'play' | 'licenses' | 'devices'
const tab = ref<Tab>('analytics')

const showImport = ref(false)
const importText = ref('')
const importTier = ref('lifetime')
const showGenerate = ref(false)
const genEmail = ref('')
const genCount = ref(1)
const genSendEmail = ref(true)
const genProduct = ref('cad')
const genResult = ref<string[]>([])
const deleteTarget = ref<string | null>(null)
const releaseTarget = ref<string | null>(null)
const revokeTarget = ref<string | null>(null)

// Filter produk untuk tab Lisensi ('' = semua). Label produk adalah nama produk resmi.
const productFilter = ref('')
const devicePlatformFilter = ref('')
const genProductOptions = [
  { label: 'CAD Desktop', value: 'cad' },
  { label: 'CAD Android', value: 'cad_android' },
  { label: 'Mounter', value: 'mounter' },
]
const productFilterOptions = computed(() => [
  { label: tc('common.all'), value: '' },
  ...genProductOptions,
])
const devicePlatformOptions = computed(() => [
  { label: tc('common.all'), value: '' },
  { label: 'macOS', value: 'macos' },
  { label: 'Windows', value: 'windows' },
  { label: 'Android', value: 'android' },
])
watch(productFilter, val => cad.fetchLicenses(val))
watch(devicePlatformFilter, val => cad.fetchDevices(val))

const platformDeviceRows = computed(() => normalizePlatformBreakdown(summary.value?.by_platform))
const platformEventRows = computed(() => normalizePlatformBreakdown(summary.value?.events_by_platform))

type TrendMetric = 'active' | 'installs' | 'activations'
const trendMetric = ref<TrendMetric>('active')

const activeTrendRows = computed(() => {
  if (trendMetric.value === 'installs') return summary.value?.daily_installs || []
  if (trendMetric.value === 'activations') return summary.value?.daily_activations || []
  return summary.value?.daily_active || []
})

const funnelStageLabel = (stage: string): string => {
  const map: Record<string, string> = {
    install: tc('cad.stageInstall'),
    download_started: tc('cad.stageDownloadStarted'),
    download_completed: tc('cad.stageDownloadCompleted'),
    paywall_shown: tc('cad.stagePaywallShown'),
    buy_click: tc('cad.stageBuyClick'),
    activate: tc('cad.stageActivate'),
  }
  return map[stage] || stage
}

const funnelRows = computed(() => {
  const raw = summary.value?.funnel_30d || []
  const topCount = Math.max(0, raw[0]?.count ?? 0)
  return raw.map((row, idx) => {
    const prevCount = idx > 0 ? (raw[idx - 1]?.count ?? 0) : row.count
    const stepPct = idx === 0
      ? (row.count > 0 ? 100 : 0)
      : prevCount > 0
        ? Math.min(100, Math.round((row.count / prevCount) * 1000) / 10)
        : 0
    const overallPct = topCount > 0
      ? Math.min(100, Math.round((row.count / topCount) * 1000) / 10)
      : 0
    return {
      ...row,
      displayLabel: funnelStageLabel(row.label),
      stepPct,
      overallPct,
    }
  })
})

const fmtPct = (v?: number | null) => `${(v ?? 0).toFixed(1)}%`
const fmtInt = (v?: number | null) =>
  new Intl.NumberFormat(locale.value === 'en' ? 'en-US' : 'id-ID').format(Math.trunc(v ?? 0))

const loadTab = async (t: Tab) => {
  tab.value = t
  if (t === 'analytics') await cad.fetchAnalytics()
  else if (t === 'play') await cad.fetchPlayOverview()
  else if (t === 'licenses') await cad.fetchLicenses(productFilter.value)
  else await cad.fetchDevices(devicePlatformFilter.value)
}

onMounted(() => {
  const q = route.query.tab
  const initialTab: Tab = q === 'play' || q === 'licenses' || q === 'devices' ? q : 'analytics'
  void loadTab(initialTab)
})

const submitImport = async () => {
  const keys = importText.value.split('\n').map(s => s.trim()).filter(Boolean)
  if (!keys.length) return
  const okk = await cad.importKeys(keys, importTier.value)
  if (okk) {
    showImport.value = false
    importText.value = ''
  }
}

const submitGenerate = async () => {
  const email = genEmail.value.trim()
  if (!email) return
  const keys = await cad.generateKeys(email, 'lifetime', genCount.value || 1, genSendEmail.value, genProduct.value)
  if (keys.length) genResult.value = keys
}
const closeGenerate = () => {
  showGenerate.value = false
  genResult.value = []
  genEmail.value = ''
  genCount.value = 1
  genSendEmail.value = true
  genProduct.value = 'cad'
}
const copyText = async (t: string) => { try { await navigator.clipboard.writeText(t) } catch { /* noop */ } }

const confirmDelete = async () => {
  if (deleteTarget.value) {
    await cad.deleteLicense(deleteTarget.value)
    deleteTarget.value = null
  }
}

const confirmRelease = async () => {
  if (releaseTarget.value) {
    await cad.deactivateDevice(releaseTarget.value)
    releaseTarget.value = null
  }
}

const confirmRevoke = async () => {
  if (revokeTarget.value) {
    await cad.setStatus(revokeTarget.value, 'revoked')
    revokeTarget.value = null
  }
}

const barWidth = (count: number, arr: { count: number }[]) => {
  const max = Math.max(1, ...arr.map(a => a.count))
  return Math.round((count / max) * 100)
}
const fmtDate = (s: string | null) =>
  s ? new Date(s).toLocaleDateString(locale.value === 'en' ? 'en-US' : 'id-ID') : '-'
const shortHash = (h: string) => (h ? h.slice(0, 12) + '...' : '-')
const statusClass = (s: string) =>
  s === 'active'
    ? 'bg-emerald-500/10 text-emerald-400'
    : s === 'revoked'
      ? 'bg-rose-500/10 text-rose-400'
      : 'bg-amber-500/10 text-amber-400'
const productLabel = (p?: string) => {
  if (p === 'mounter') return 'Mounter'
  if (p === 'cad_android') return 'CAD Android'
  return 'CAD Desktop'
}
const productClass = (p?: string) => {
  if (p === 'mounter') return 'bg-blue-500/10 text-blue-400'
  if (p === 'cad_android') return 'bg-emerald-500/10 text-emerald-400'
  return 'bg-[var(--ca-panel-bg-strong)] text-[var(--ca-muted)]'
}
const devicePlatformLabel = (p?: string | null) => {
  if (p === 'macos') return 'macOS'
  if (p === 'windows') return 'Windows'
  if (p === 'android') return 'Android'
  return p || '-'
}
const devicePlatformClass = (p?: string | null) => {
  if (p === 'android') return 'bg-sky-500/10 text-sky-400'
  if (p === 'windows') return 'bg-amber-500/10 text-amber-400'
  if (p === 'macos') return 'bg-emerald-500/10 text-emerald-400'
  return 'bg-[var(--ca-panel-bg-strong)] text-[var(--ca-muted)]'
}

// Pagination client-side (data tabel bisa ratusan baris, mis. pool lisensi).
const PAGE_SIZE = 25
const licPage = ref(1)
const devPage = ref(1)
const pageCount = (n: number) => Math.max(1, Math.ceil(n / PAGE_SIZE))
const licPages = computed(() => pageCount(licenses.value.length))
const devPages = computed(() => pageCount(devices.value.length))
const pagedLicenses = computed(() => {
  const p = Math.min(licPage.value, licPages.value)
  return licenses.value.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE)
})
const pagedDevices = computed(() => {
  const p = Math.min(devPage.value, devPages.value)
  return devices.value.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE)
})
watch(licenses, () => { licPage.value = 1 })
watch(devices, () => { devPage.value = 1 })

const tabs = computed<{ key: Tab; label: string; icon: string; perm: string }[]>(() => [
  { key: 'analytics', label: tc('cad.tabAnalytics'), icon: 'lucide:bar-chart-3', perm: 'cad:analytics:view' },
  { key: 'play', label: tc('cad.tabPlay'), icon: 'lucide:smartphone', perm: 'cad:analytics:view' },
  { key: 'licenses', label: tc('cad.tabLicenses'), icon: 'lucide:key-round', perm: 'cad:licenses:list' },
  { key: 'devices', label: tc('cad.tabDevices'), icon: 'lucide:monitor-smartphone', perm: 'cad:devices:list' },
])

/* ── Google Play (Android) computed helpers & inline reply state ── */
const playWindowDays = ref<14 | 30>(14)
const hoveredDailyPoint = ref<CadPlayDailyPoint | null>(null)
const activeReplyReviewId = ref<string | null>(null)
const replyDraft = ref('')

const missingPlayEnvVars = computed(() => {
  const sync = playOverview.value?.sync
  if (!sync) return []
  const missing: string[] = []
  if (!sync.gcs_configured) missing.push('CAD_PLAY_REPORT_BUCKET')
  if (!sync.publisher_configured) missing.push('CAD_PLAY_SERVICE_ACCOUNT')
  if (!sync.rtdn_secret_configured) missing.push('CAD_PLAY_RTDN_TOKEN')
  return missing
})

const playLastSyncLabel = computed(() => {
  const ts = playOverview.value?.sync.last_success || playOverview.value?.sync.last_attempt
  if (!ts) return tc('cad.playNeverSynced')
  return tc('cad.playLastSync', { time: formatPlayTimestampWib(ts, locale.value) })
})

const vitalHealthPillClass = (status: PlayVitalHealth): string => {
  if (status === 'critical') return 'ca-pill-danger'
  if (status === 'warning') return 'ca-pill-gold'
  return 'ca-pill-emerald'
}

const vitalHealthToneClass = (status: PlayVitalHealth): string => {
  if (status === 'critical') return 'ca-tone-danger'
  if (status === 'warning') return 'ca-tone-gold'
  return 'text-[var(--ca-text)]'
}

const vitalHealthLabel = (status: PlayVitalHealth): string => {
  if (status === 'critical') return tc('cad.playVitalCritical')
  if (status === 'warning') return tc('cad.playVitalWarning')
  return tc('cad.playVitalHealthy')
}

const playVitalCards = computed(() => {
  const v = playOverview.value?.vitals
  return [
    {
      key: 'crash',
      label: tc('cad.playVitalCrash'),
      eval: evaluatePlayVitalStatus('crash', v?.crash_rate_pct),
    },
    {
      key: 'anr',
      label: tc('cad.playVitalAnr'),
      eval: evaluatePlayVitalStatus('anr', v?.anr_rate_pct),
    },
    {
      key: 'slow_start',
      label: tc('cad.playVitalSlowStart'),
      eval: evaluatePlayVitalStatus('slow_start', v?.slow_start_rate_pct),
    },
    {
      key: 'stuck_wakelock',
      label: tc('cad.playVitalWakelock'),
      eval: evaluatePlayVitalStatus('stuck_wakelock', v?.stuck_wakelock_rate_pct),
    },
  ]
})

const visibleDailyPoints = computed(() =>
  slicePlayDailyWindow(playOverview.value?.daily_installs ?? [], playWindowDays.value),
)

const activeDailyReadout = computed<CadPlayDailyPoint | null>(() => {
  if (hoveredDailyPoint.value) return hoveredDailyPoint.value
  const pts = visibleDailyPoints.value
  return pts.length > 0 ? pts[pts.length - 1]! : null
})

const maxDailyBarValue = computed(() => {
  let max = 1
  for (const pt of visibleDailyPoints.value) {
    if (pt.daily_installs > max) max = pt.daily_installs
    if (pt.daily_uninstalls > max) max = pt.daily_uninstalls
  }
  return max
})

const dailyBarPct = (val: number): number => {
  if (val <= 0) return 3
  return Math.max(8, Math.round((val / maxDailyBarValue.value) * 100))
}

const shouldShowDayTick = (idx: number, total: number): boolean => {
  if (total <= 7) return true
  if (idx === 0 || idx === total - 1) return true
  const step = total > 16 ? 6 : 3
  return idx % step === 0 && total - 1 - idx >= 2
}

const maxCountryInstalls = computed(() => {
  const rows = playOverview.value?.by_country ?? []
  return Math.max(1, ...rows.map(r => r.installs))
})

const latestPriceByCountry = computed<Record<string, string>>(() => {
  const out: Record<string, string> = {}
  for (const ord of playOverview.value?.recent_orders ?? []) {
    const code = (ord.region_code ?? '').toUpperCase()
    if (code && !out[code] && ord.price_micros > 0 && ord.currency) {
      out[code] = formatPlayPriceMicros(ord.price_micros, ord.currency)
    }
  }
  return out
})

const countryDisplayName = (code: string): string => {
  const clean = (code || '').trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(clean) || clean === 'UN') return clean || '-'
  try {
    const dn = new Intl.DisplayNames([locale.value === 'en' ? 'en' : 'id'], { type: 'region' })
    const resolved = dn.of(clean)
    return resolved && resolved !== clean ? `${resolved} (${clean})` : clean
  } catch {
    return clean
  }
}

const issueTypePillClass = (type: string): string => {
  const upper = (type || '').toUpperCase()
  if (upper.includes('ANR')) return 'ca-pill-gold'
  if (upper.includes('CRASH')) return 'ca-pill-danger'
  return 'ca-pill-info'
}

const orderPurchaseStateLabel = (state: string): string => {
  const s = (state || '').toLowerCase()
  if (s === 'purchased' || s === 'active' || s === 'completed') return tc('cad.playOrderStatePurchased')
  if (s === 'pending') return tc('cad.playOrderStatePending')
  if (s === 'voided' || s === 'refunded' || s === 'revoked') return tc('cad.playOrderStateVoided')
  if (s === 'canceled' || s === 'cancelled') return tc('cad.playOrderStateCanceled')
  return state || '-'
}

const orderPurchasePillClass = (state: string): string => {
  const s = (state || '').toLowerCase()
  if (s === 'purchased' || s === 'active' || s === 'completed') return 'ca-pill-emerald'
  if (s === 'pending') return 'ca-pill-gold'
  if (s === 'voided' || s === 'refunded' || s === 'revoked' || s === 'canceled' || s === 'cancelled') {
    return 'ca-pill-danger'
  }
  return 'ca-pill-muted'
}

const orderAckStateLabel = (state: string): string => {
  const s = (state || '').toLowerCase()
  if (s === 'acknowledged') return tc('cad.playAckAcknowledged')
  if (s === 'pending' || s === 'unacknowledged') return tc('cad.playAckPending')
  return tc('cad.playAckUnknown')
}

const orderAckPillClass = (state: string): string => {
  const s = (state || '').toLowerCase()
  if (s === 'acknowledged') return 'ca-pill-info'
  if (s === 'pending' || s === 'unacknowledged') return 'ca-pill-gold'
  return 'ca-pill-muted'
}

const activeReplyValidation = computed(() => validatePlayReviewReply(replyDraft.value))

const openReplyComposer = (rev: CadPlayReviewRow) => {
  activeReplyReviewId.value = rev.review_id
  replyDraft.value = rev.reply_text ?? ''
}

const cancelReplyComposer = () => {
  activeReplyReviewId.value = null
  replyDraft.value = ''
}

const submitReplyReview = async (reviewId: string) => {
  if (!activeReplyValidation.value.valid) return
  const ok = await cad.replyPlayReview(reviewId, replyDraft.value)
  if (ok) {
    activeReplyReviewId.value = null
    replyDraft.value = ''
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="font-display text-2xl font-bold text-[var(--ca-text)]">{{ tc('cad.title') }}</h1>
        <p class="mt-1 text-sm text-[var(--ca-muted)]">{{ tc('cad.subtitle') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          v-if="can('cad:licenses:create')"
          type="button"
          class="ca-btn-primary"
          @click="showGenerate = true"
        >
          <Icon name="lucide:sparkles" class="h-4 w-4" />
          {{ tc('cad.generate') }}
        </button>
        <button
          v-if="can('cad:licenses:import')"
          type="button"
          class="ca-btn-secondary"
          @click="showImport = true"
        >
          <Icon name="lucide:upload" class="h-4 w-4" />
          {{ tc('cad.import') }}
        </button>
      </div>
    </div>

    <!-- Tabs -->
    <div class="flex flex-wrap gap-2" role="tablist">
      <button
        v-for="t in tabs"
        :key="t.key"
        v-show="can(t.perm)"
        type="button"
        role="tab"
        :aria-selected="tab === t.key"
        :data-tab="t.key"
        class="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition"
        :class="tab === t.key
          ? 'border-[color:var(--ca-gold-border)] bg-[var(--ca-panel-bg-strong)] text-[var(--ca-text)]'
          : 'border-[color:var(--ca-border)] text-[var(--ca-muted)] hover:text-[var(--ca-text)]'"
        @click="loadTab(t.key)"
      >
        <Icon :name="t.icon" class="h-4 w-4" />
        {{ t.label }}
      </button>
    </div>

    <!-- ANALYTICS -->
    <div v-if="tab === 'analytics'" class="space-y-5">
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <div class="ca-card p-5">
          <p class="text-xs uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.totalLicenses') }}</p>
          <p class="mt-2 text-2xl font-bold tabular-nums text-[var(--ca-text)]">{{ summary?.total_licenses ?? 0 }}</p>
        </div>
        <div class="ca-card p-5">
          <p class="text-xs uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.activeLicenses') }}</p>
          <p class="mt-2 text-2xl font-bold tabular-nums text-[var(--ca-text)]">{{ summary?.active_licenses ?? 0 }}</p>
        </div>
        <div class="ca-card p-5">
          <p class="text-xs uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.unsoldPool') }}</p>
          <p
            class="mt-2 text-2xl font-bold tabular-nums"
            :class="(summary?.unsold_pool ?? 0) < 20 ? 'text-amber-400' : 'text-[var(--ca-text)]'"
          >{{ summary?.unsold_pool ?? 0 }}</p>
          <p v-if="(summary?.unsold_pool ?? 0) < 20" class="mt-1 text-[0.7rem] font-medium text-amber-400">
            {{ tc('cad.unsoldPoolLow') }}
          </p>
        </div>
        <div class="ca-card p-5">
          <p class="text-xs uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.totalDevices') }}</p>
          <p class="mt-2 text-2xl font-bold tabular-nums text-[var(--ca-text)]">{{ summary?.total_devices ?? 0 }}</p>
        </div>
        <div class="ca-card p-5">
          <p class="text-xs uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.activeDevices') }}</p>
          <p class="mt-2 text-2xl font-bold tabular-nums text-[var(--ca-text)]">{{ summary?.active_devices ?? 0 }}</p>
        </div>
        <div class="ca-card p-5">
          <p class="text-xs uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.conversionRate') }}</p>
          <p class="mt-2 text-2xl font-bold tabular-nums text-emerald-400">
            {{ fmtPct(summary?.trial_cohorts?.conversion_rate_pct) }}
          </p>
          <p class="mt-1 text-[0.7rem] tabular-nums text-[var(--ca-subtle)]">
            {{ summary?.trial_cohorts?.converted_paid_30d ?? 0 }} / {{ summary?.engagement?.installs_30d ?? 0 }}
          </p>
        </div>
      </div>

      <!-- Engagement & 5-Day Trial Cohorts -->
      <div class="grid gap-4 lg:grid-cols-2">
        <div class="ca-card p-5">
          <h3 class="mb-4 text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.engagementTitle') }}</h3>
          <div class="grid grid-cols-3 gap-3">
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.dauLabel') }}</p>
              <p class="mt-1 text-xl font-bold tabular-nums text-[var(--ca-text)]">{{ summary?.engagement?.dau ?? 0 }}</p>
            </div>
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.wauLabel') }}</p>
              <p class="mt-1 text-xl font-bold tabular-nums text-[var(--ca-text)]">{{ summary?.engagement?.wau ?? 0 }}</p>
            </div>
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.mauLabel') }}</p>
              <p class="mt-1 text-xl font-bold tabular-nums text-[var(--ca-text)]">{{ summary?.engagement?.mau ?? 0 }}</p>
            </div>
          </div>
          <div class="mt-3 grid grid-cols-3 gap-3 text-xs">
            <div class="rounded-lg bg-[var(--ca-panel-bg-strong)] px-3 py-2">
              <span class="block text-[var(--ca-subtle)]">{{ tc('cad.stickinessLabel') }}</span>
              <span class="mt-0.5 block font-semibold tabular-nums text-[var(--ca-text)]">{{ fmtPct(summary?.engagement?.stickiness_pct) }}</span>
            </div>
            <div class="rounded-lg bg-[var(--ca-panel-bg-strong)] px-3 py-2">
              <span class="block text-[var(--ca-subtle)]">{{ tc('cad.installs7dLabel') }}</span>
              <span class="mt-0.5 block font-semibold tabular-nums text-[var(--ca-text)]">{{ summary?.engagement?.installs_7d ?? 0 }}</span>
            </div>
            <div class="rounded-lg bg-[var(--ca-panel-bg-strong)] px-3 py-2">
              <span class="block text-[var(--ca-subtle)]">{{ tc('cad.installs30dLabel') }}</span>
              <span class="mt-0.5 block font-semibold tabular-nums text-[var(--ca-text)]">{{ summary?.engagement?.installs_30d ?? 0 }}</span>
            </div>
          </div>
        </div>

        <div class="ca-card p-5">
          <h3 class="mb-4 text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.trialCohortsTitle') }}</h3>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] text-[var(--ca-subtle)]">{{ tc('cad.activeTrialsLabel') }}</p>
              <p class="mt-1 text-xl font-bold tabular-nums text-amber-400">{{ summary?.trial_cohorts?.active_trials ?? 0 }}</p>
            </div>
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] text-[var(--ca-subtle)]">{{ tc('cad.expiredUnconvertedLabel') }}</p>
              <p class="mt-1 text-xl font-bold tabular-nums text-rose-400">{{ summary?.trial_cohorts?.expired_unconverted ?? 0 }}</p>
            </div>
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] text-[var(--ca-subtle)]">{{ tc('cad.convertedPaidLabel') }}</p>
              <p class="mt-1 text-xl font-bold tabular-nums text-emerald-400">{{ summary?.trial_cohorts?.converted_paid_30d ?? 0 }}</p>
            </div>
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] text-[var(--ca-subtle)]">{{ tc('cad.trialExpiredHitLabel') }}</p>
              <p class="mt-1 text-xl font-bold tabular-nums text-[var(--ca-text)]">{{ summary?.trial_cohorts?.trial_expired_30d ?? 0 }}</p>
            </div>
          </div>
          <div class="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div class="flex items-center justify-between rounded-lg bg-[var(--ca-panel-bg-strong)] px-3 py-2">
              <span class="text-[var(--ca-subtle)]">{{ tc('cad.paywallToBuyLabel') }}</span>
              <span class="font-semibold tabular-nums text-[var(--ca-text)]">{{ fmtPct(summary?.trial_cohorts?.paywall_to_buy_pct) }}</span>
            </div>
            <div class="flex items-center justify-between rounded-lg bg-[var(--ca-panel-bg-strong)] px-3 py-2">
              <span class="text-[var(--ca-subtle)]">{{ tc('cad.buyToActivateLabel') }}</span>
              <span class="font-semibold tabular-nums text-[var(--ca-text)]">{{ fmtPct(summary?.trial_cohorts?.buy_to_activate_pct) }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="grid gap-4 lg:grid-cols-2">
        <div class="ca-card p-5">
          <h3 class="mb-3 text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.funnel30d') }}</h3>
          <p v-if="!funnelRows.length" class="text-sm text-[var(--ca-muted)]">{{ tc('cad.noData') }}</p>
          <div v-for="(row, idx) in funnelRows" :key="row.label" class="mb-3">
            <div class="flex items-center justify-between gap-2 text-xs text-[var(--ca-muted)]">
              <span class="font-medium text-[var(--ca-text)]">{{ row.displayLabel }}</span>
              <span class="font-mono tabular-nums">
                {{ row.count }}
                <span v-if="idx > 0" class="ml-1 text-[var(--ca-subtle)]">({{ row.stepPct.toFixed(1) }}%)</span>
              </span>
            </div>
            <div class="mt-1 h-2 rounded-full bg-[var(--ca-panel-bg-strong)]">
              <div class="h-2 rounded-full bg-emerald-400" :style="{ width: barWidth(row.count, funnelRows) + '%' }" />
            </div>
          </div>
        </div>

        <div class="ca-card p-5">
          <h3 class="mb-3 text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.downloadHealthTitle') }}</h3>
          <div class="grid grid-cols-2 gap-3">
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] text-[var(--ca-subtle)]">{{ tc('cad.downloadsStartedLabel') }}</p>
              <p class="mt-1 text-xl font-bold tabular-nums text-[var(--ca-text)]">{{ summary?.download_health?.started_30d ?? 0 }}</p>
            </div>
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] text-[var(--ca-subtle)]">{{ tc('cad.downloadsCompletedLabel') }}</p>
              <p class="mt-1 text-xl font-bold tabular-nums text-emerald-400">{{ summary?.download_health?.completed_30d ?? 0 }}</p>
            </div>
          </div>
          <div class="mt-3">
            <div class="flex justify-between text-xs text-[var(--ca-muted)]">
              <span>{{ tc('cad.downloadSuccessLabel') }}</span>
              <span class="font-mono font-semibold tabular-nums text-[var(--ca-text)]">{{ fmtPct(summary?.download_health?.success_rate_pct) }}</span>
            </div>
            <div class="mt-1 h-2 rounded-full bg-[var(--ca-panel-bg-strong)]">
              <div
                class="h-2 rounded-full bg-teal-400"
                :style="{ width: Math.min(100, Math.round(summary?.download_health?.success_rate_pct ?? 0)) + '%' }"
              />
            </div>
          </div>
          <div class="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div class="flex items-center justify-between rounded-lg bg-[var(--ca-panel-bg-strong)] px-3 py-2">
              <span class="text-[var(--ca-subtle)]">{{ tc('cad.updatesAppliedLabel') }}</span>
              <span class="font-semibold tabular-nums text-[var(--ca-text)]">{{ summary?.download_health?.updates_30d ?? 0 }}</span>
            </div>
            <div class="flex items-center justify-between rounded-lg bg-[var(--ca-panel-bg-strong)] px-3 py-2">
              <span class="text-[var(--ca-subtle)]">{{ tc('cad.crashesLabel') }}</span>
              <span
                class="font-semibold tabular-nums"
                :class="(summary?.download_health?.crashes_30d ?? 0) > 0 ? 'text-rose-400' : 'text-emerald-400'"
              >{{ summary?.download_health?.crashes_30d ?? 0 }}</span>
            </div>
          </div>
        </div>

        <div class="ca-card p-5">
          <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.dailyTrendsTitle') }}</h3>
            <div class="flex gap-1">
              <button
                v-for="opt in ([
                  { key: 'active', label: tc('cad.trendActive') },
                  { key: 'installs', label: tc('cad.trendInstalls') },
                  { key: 'activations', label: tc('cad.trendActivations') },
                ] as const)"
                :key="opt.key"
                type="button"
                class="rounded-full px-2.5 py-1 text-[0.7rem] font-semibold transition"
                :class="trendMetric === opt.key
                  ? 'bg-[var(--ca-accent)] !text-white'
                  : 'bg-[var(--ca-panel-bg-strong)] text-[var(--ca-muted)] hover:text-[var(--ca-text)]'"
                @click="trendMetric = opt.key"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>
          <p v-if="!activeTrendRows.length" class="text-sm text-[var(--ca-muted)]">{{ tc('cad.noData') }}</p>
          <div v-for="row in activeTrendRows" :key="row.date" class="mb-2">
            <div class="flex justify-between text-xs text-[var(--ca-muted)]">
              <span class="font-mono tabular-nums">{{ row.date }}</span><span class="tabular-nums">{{ row.count }}</span>
            </div>
            <div class="mt-1 h-2 rounded-full bg-[var(--ca-panel-bg-strong)]">
              <div class="h-2 rounded-full bg-[var(--ca-accent)]" :style="{ width: barWidth(row.count, activeTrendRows) + '%' }" />
            </div>
          </div>
        </div>

        <div class="ca-card p-5">
          <h3 class="mb-3 text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.salesByRef') }}</h3>
          <p v-if="!summary?.sales_by_ref?.length" class="text-sm text-[var(--ca-muted)]">{{ tc('cad.noData') }}</p>
          <div v-for="row in summary?.sales_by_ref || []" :key="row.label" class="mb-2">
            <div class="flex justify-between text-xs text-[var(--ca-muted)]">
              <span class="truncate pr-2 font-mono">{{ row.label }}</span><span class="tabular-nums">{{ row.count }}</span>
            </div>
            <div class="mt-1 h-2 rounded-full bg-[var(--ca-panel-bg-strong)]">
              <div class="h-2 rounded-full bg-amber-400" :style="{ width: barWidth(row.count, summary?.sales_by_ref || []) + '%' }" />
            </div>
          </div>
        </div>

        <div class="ca-card p-5">
          <h3 class="mb-3 text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.byPlatform') }}</h3>
          <div v-for="row in platformDeviceRows" :key="row.key" class="mb-2">
            <div class="flex justify-between text-xs text-[var(--ca-muted)]">
              <span>{{ row.label }}</span><span class="tabular-nums">{{ row.count }}</span>
            </div>
            <div class="mt-1 h-2 rounded-full bg-[var(--ca-panel-bg-strong)]">
              <div class="h-2 rounded-full bg-sky-400" :style="{ width: barWidth(row.count, platformDeviceRows) + '%' }" />
            </div>
          </div>
        </div>
        <div class="ca-card p-5">
          <h3 class="mb-3 text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.eventsByPlatform') }}</h3>
          <div v-for="row in platformEventRows" :key="row.key" class="mb-2">
            <div class="flex justify-between text-xs text-[var(--ca-muted)]">
              <span>{{ row.label }}</span><span class="tabular-nums">{{ row.count }}</span>
            </div>
            <div class="mt-1 h-2 rounded-full bg-[var(--ca-panel-bg-strong)]">
              <div class="h-2 rounded-full bg-teal-400" :style="{ width: barWidth(row.count, platformEventRows) + '%' }" />
            </div>
          </div>
        </div>
        <div class="ca-card p-5">
          <h3 class="mb-3 text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.byVersion') }}</h3>
          <p v-if="!summary?.by_version?.length" class="text-sm text-[var(--ca-muted)]">{{ tc('cad.noData') }}</p>
          <div v-for="row in summary?.by_version || []" :key="row.label" class="mb-2">
            <div class="flex justify-between text-xs text-[var(--ca-muted)]">
              <span>{{ row.label }}</span><span class="tabular-nums">{{ row.count }}</span>
            </div>
            <div class="mt-1 h-2 rounded-full bg-[var(--ca-panel-bg-strong)]">
              <div class="h-2 rounded-full bg-[var(--ca-accent)]" :style="{ width: barWidth(row.count, summary?.by_version || []) + '%' }" />
            </div>
          </div>
        </div>
        <div class="ca-card p-5">
          <h3 class="mb-3 text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.byOs') }}</h3>
          <p v-if="!summary?.by_os?.length" class="text-sm text-[var(--ca-muted)]">{{ tc('cad.noData') }}</p>
          <div v-for="row in summary?.by_os || []" :key="row.label" class="mb-2">
            <div class="flex justify-between text-xs text-[var(--ca-muted)]">
              <span>{{ row.label }}</span><span class="tabular-nums">{{ row.count }}</span>
            </div>
            <div class="mt-1 h-2 rounded-full bg-[var(--ca-panel-bg-strong)]">
              <div class="h-2 rounded-full bg-[var(--ca-accent)]" :style="{ width: barWidth(row.count, summary?.by_os || []) + '%' }" />
            </div>
          </div>
        </div>
        <div class="ca-card p-5">
          <h3 class="mb-3 text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.byCountry') }}</h3>
          <p v-if="!summary?.by_country?.length" class="text-sm text-[var(--ca-muted)]">{{ tc('cad.noData') }}</p>
          <div v-for="row in summary?.by_country || []" :key="row.label" class="mb-2">
            <div class="flex justify-between text-xs text-[var(--ca-muted)]">
              <span>{{ row.label }}</span><span class="tabular-nums">{{ row.count }}</span>
            </div>
            <div class="mt-1 h-2 rounded-full bg-[var(--ca-panel-bg-strong)]">
              <div class="h-2 rounded-full bg-[var(--ca-accent)]" :style="{ width: barWidth(row.count, summary?.by_country || []) + '%' }" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- GOOGLE PLAY (ANDROID) -->
    <div v-else-if="tab === 'play'" class="space-y-5" data-testid="cad-play-tab">
      <!-- 100% Skeleton Shimmer State -->
      <div v-if="playLoading && !playOverview" class="space-y-5" aria-busy="true">
        <div class="ca-card p-5 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="h-5 w-64 max-w-full rounded-lg ca-shimmer" />
            <div class="h-9 w-40 rounded-xl ca-shimmer" />
          </div>
          <div class="flex flex-wrap gap-2">
            <div v-for="n in 3" :key="n" class="h-7 w-44 rounded-full ca-shimmer" />
          </div>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div v-for="n in 4" :key="n" class="ca-card p-5 space-y-3">
            <div class="h-3.5 w-32 rounded ca-shimmer" />
            <div class="h-8 w-24 rounded-lg ca-shimmer" />
            <div class="h-3 w-44 max-w-full rounded ca-shimmer" />
          </div>
        </div>
        <div class="ca-card p-5 space-y-4">
          <div class="h-5 w-72 max-w-full rounded-lg ca-shimmer" />
          <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div v-for="n in 4" :key="n" class="h-24 rounded-xl ca-shimmer" />
          </div>
        </div>
        <div class="grid gap-4 lg:grid-cols-2">
          <div class="ca-card p-5 h-60 ca-shimmer" />
          <div class="ca-card p-5 h-60 ca-shimmer" />
        </div>
      </div>

      <template v-else>
        <!-- 1. Connection & Sync Status Header Bar -->
        <section class="ca-card p-5 space-y-4" aria-labelledby="cad-play-sync-heading">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="min-w-0 space-y-1.5">
              <div class="flex items-center gap-2">
                <Icon name="lucide:activity" class="h-4 w-4 shrink-0 ca-tone-emerald" />
                <h2 id="cad-play-sync-heading" class="font-display text-base font-bold text-[var(--ca-text)]">
                  {{ tc('cad.playHeaderTitle') }}
                </h2>
              </div>
              <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ca-muted)]">
                <span class="inline-flex items-center gap-1.5">
                  <span class="text-[var(--ca-subtle)]">{{ tc('cad.playPackageLabel') }}:</span>
                  <code class="font-mono font-semibold text-[var(--ca-text)]">{{ playOverview?.package_name || DEFAULT_CAD_PLAY_PACKAGE }}</code>
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <span class="text-[var(--ca-subtle)]">{{ tc('cad.playProductLabel') }}:</span>
                  <code class="font-mono font-semibold text-[var(--ca-text)]">{{ playOverview?.product_id || DEFAULT_CAD_PLAY_PRODUCT_ID }}</code>
                </span>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <span class="text-xs tabular-nums text-[var(--ca-subtle)]">
                {{ playLastSyncLabel }}
              </span>
              <CaTooltip v-if="can('cad:licenses:update')" :text="tc('cad.tooltipSyncPlay')" position="bottom">
                <button
                  type="button"
                  class="ca-btn-secondary !px-3.5 !py-2 text-xs"
                  :disabled="playSyncing || playLoading"
                  data-testid="cad-play-sync-btn"
                  @click="cad.syncPlayNow()"
                >
                  <Icon name="lucide:refresh-cw" class="h-3.5 w-3.5" :class="playSyncing ? 'animate-spin' : ''" />
                  {{ playSyncing ? tc('cad.playSyncingBtn') : tc('cad.playSyncBtn') }}
                </button>
              </CaTooltip>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <span :class="playOverview?.sync.gcs_configured ? 'ca-pill-emerald' : 'ca-pill-muted'">
              <span
                class="h-1.5 w-1.5 rounded-full"
                :class="playOverview?.sync.gcs_configured ? 'bg-emerald-400' : 'bg-[var(--ca-subtle)]'"
              />
              {{ tc('cad.playFeedGcs') }} · {{ playOverview?.sync.gcs_configured ? tc('cad.playStatusConfigured') : tc('cad.playStatusPending') }}
            </span>
            <span :class="playOverview?.sync.publisher_configured ? 'ca-pill-emerald' : 'ca-pill-muted'">
              <span
                class="h-1.5 w-1.5 rounded-full"
                :class="playOverview?.sync.publisher_configured ? 'bg-emerald-400' : 'bg-[var(--ca-subtle)]'"
              />
              {{ tc('cad.playFeedPublisher') }} · {{ playOverview?.sync.publisher_configured ? tc('cad.playStatusConfigured') : tc('cad.playStatusPending') }}
            </span>
            <span :class="playOverview?.sync.rtdn_secret_configured ? 'ca-pill-emerald' : 'ca-pill-muted'">
              <span
                class="h-1.5 w-1.5 rounded-full"
                :class="playOverview?.sync.rtdn_secret_configured ? 'bg-emerald-400' : 'bg-[var(--ca-subtle)]'"
              />
              {{ tc('cad.playFeedRtdn') }} · {{ playOverview?.sync.rtdn_secret_configured ? tc('cad.playStatusConfigured') : tc('cad.playStatusPending') }}
            </span>
          </div>

          <div v-if="missingPlayEnvVars.length" class="ca-console-note ca-console-note-info flex items-start gap-3 text-xs">
            <Icon name="lucide:info" class="mt-0.5 h-4 w-4 shrink-0 ca-tone-info" />
            <div class="min-w-0 space-y-0.5">
              <p class="font-semibold text-[var(--ca-text)]">{{ tc('cad.playSetupHintTitle') }}</p>
              <p class="leading-relaxed text-[var(--ca-muted)]">
                {{ tc('cad.playSetupHintBody', { missing: missingPlayEnvVars.join(', ') }) }}
              </p>
            </div>
          </div>

          <div v-if="playOverview?.sync.error" class="ca-console-note ca-console-note-warning flex items-start gap-3 text-xs">
            <Icon name="lucide:alert-triangle" class="mt-0.5 h-4 w-4 shrink-0 ca-tone-gold" />
            <div class="min-w-0 space-y-0.5">
              <p class="font-semibold text-[var(--ca-text)]">{{ tc('cad.playSyncErrorTitle') }}</p>
              <p class="break-words font-mono text-[var(--ca-muted)]">{{ playOverview.sync.error }}</p>
            </div>
          </div>
        </section>

        <!-- 2. 4-Card Top KPI Row -->
        <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div class="ca-card p-5">
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs font-medium uppercase tracking-wide text-[var(--ca-subtle)]">
                {{ tc('cad.playKpiActiveDevices') }}
              </p>
              <Icon name="lucide:smartphone" class="h-4 w-4 shrink-0 ca-tone-emerald" />
            </div>
            <p class="mt-2 text-2xl font-bold tabular-nums text-[var(--ca-text)]">
              {{ fmtInt(playOverview?.kpis.active_devices) }}
            </p>
            <p class="mt-1.5 text-xs tabular-nums text-[var(--ca-muted)]">
              {{ tc('cad.playKpiInstallsUninstalls30d', {
                installs: fmtInt(playOverview?.kpis.installs_30d),
                uninstalls: fmtInt(playOverview?.kpis.uninstalls_30d),
              }) }}
            </p>
          </div>

          <div class="ca-card p-5">
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs font-medium uppercase tracking-wide text-[var(--ca-subtle)]">
                {{ tc('cad.playKpiStoreListing') }}
              </p>
              <Icon name="lucide:trending-up" class="h-4 w-4 shrink-0 ca-tone-info" />
            </div>
            <p class="mt-2 text-2xl font-bold tabular-nums ca-tone-emerald">
              {{ fmtPct(playOverview?.kpis.store_cvr_pct) }}
            </p>
            <p class="mt-1.5 text-xs tabular-nums text-[var(--ca-muted)]">
              {{ tc('cad.playKpiStoreSub', {
                visitors: fmtInt(playOverview?.kpis.store_visitors_30d),
                acquisitions: fmtInt(playOverview?.kpis.store_acquisitions_30d),
              }) }}
            </p>
          </div>

          <div class="ca-card p-5">
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs font-medium uppercase tracking-wide text-[var(--ca-subtle)]">
                {{ tc('cad.playKpiOrders') }}
              </p>
              <Icon name="lucide:shopping-bag" class="h-4 w-4 shrink-0 ca-tone-gold" />
            </div>
            <p class="mt-2 text-2xl font-bold tabular-nums text-[var(--ca-text)]">
              {{ fmtInt(playOverview?.kpis.purchases_total) }}
            </p>
            <p
              class="mt-1.5 text-xs tabular-nums"
              :class="(playOverview?.kpis.refunds_30d ?? 0) > 0 ? 'ca-tone-danger font-medium' : 'text-[var(--ca-muted)]'"
            >
              {{ tc('cad.playKpiOrdersSub', {
                orders30d: fmtInt(playOverview?.kpis.purchases_30d),
                refunds30d: fmtInt(playOverview?.kpis.refunds_30d),
              }) }}
            </p>
          </div>

          <div class="ca-card p-5">
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs font-medium uppercase tracking-wide text-[var(--ca-subtle)]">
                {{ tc('cad.playKpiRating') }}
              </p>
              <div class="flex items-center gap-0.5" aria-hidden="true">
                <svg
                  v-for="s in 5"
                  :key="s"
                  viewBox="0 0 24 24"
                  class="h-3.5 w-3.5"
                  :class="s <= Math.round(playOverview?.kpis.avg_rating ?? 0) ? 'ca-tone-gold fill-current' : 'text-[var(--ca-border)] fill-current'"
                >
                  <path d="M12 2.5l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.38 6.16 20.46l1.11-6.5-4.72-4.6 6.53-.95L12 2.5z" />
                </svg>
              </div>
            </div>
            <p class="mt-2 text-2xl font-bold tabular-nums text-[var(--ca-text)]">
              {{ (playOverview?.kpis.reviews_count ?? 0) > 0 ? (playOverview?.kpis.avg_rating ?? 0).toFixed(2) : '-' }}
            </p>
            <p class="mt-1.5 text-xs tabular-nums text-[var(--ca-muted)]">
              {{ (playOverview?.kpis.reviews_count ?? 0) > 0
                ? tc('cad.playKpiRatingSub', { count: fmtInt(playOverview?.kpis.reviews_count) })
                : tc('cad.playKpiNoReviews') }}
            </p>
          </div>
        </section>

        <!-- 3. Android Vitals & Stability Panel -->
        <section class="ca-card p-5 space-y-4" aria-labelledby="cad-play-vitals-heading">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 id="cad-play-vitals-heading" class="font-display text-base font-bold text-[var(--ca-text)]">
                {{ tc('cad.playVitalsTitle') }}
              </h3>
              <p class="mt-0.5 text-xs text-[var(--ca-muted)]">{{ tc('cad.playVitalsSubtitle') }}</p>
            </div>
            <div class="flex flex-wrap items-center gap-2 text-xs tabular-nums">
              <span class="ca-pill-muted">
                {{ tc('cad.playVitalsUsers7d', { count: fmtInt(playOverview?.vitals.distinct_users_7d) }) }}
              </span>
              <span v-if="playOverview?.vitals.fresh_until" class="ca-pill-muted">
                {{ tc('cad.playVitalsFreshUntil', { time: formatPlayTimestampWib(playOverview.vitals.fresh_until, locale) }) }}
              </span>
            </div>
          </div>

          <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div
              v-for="item in playVitalCards"
              :key="item.key"
              class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-4 space-y-2"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-semibold text-[var(--ca-muted)]">{{ item.label }}</span>
                <span :class="vitalHealthPillClass(item.eval.status)">
                  {{ vitalHealthLabel(item.eval.status) }}
                </span>
              </div>
              <p class="text-2xl font-bold tabular-nums" :class="vitalHealthToneClass(item.eval.status)">
                {{ item.eval.ratePct.toFixed(2) }}%
              </p>
              <p class="text-xs font-mono tabular-nums text-[var(--ca-subtle)]">
                {{ tc('cad.playVitalThreshold', { limit: item.eval.thresholdLabel }) }}
              </p>
            </div>
          </div>

          <div class="space-y-2.5 pt-1">
            <h4 class="text-xs font-semibold uppercase tracking-wider text-[var(--ca-subtle)]">
              {{ tc('cad.playTopIssuesTitle') }}
            </h4>

            <div
              v-if="!(playOverview?.vitals.top_issues?.length)"
              class="flex items-start gap-3 rounded-xl border border-[color:var(--ca-emerald-border)] bg-[var(--ca-emerald-bg)] px-4 py-3.5"
            >
              <Icon name="lucide:shield-check" class="mt-0.5 h-5 w-5 shrink-0 ca-tone-emerald" />
              <div class="min-w-0">
                <p class="text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.playIssuesHealthyTitle') }}</p>
                <p class="mt-0.5 text-xs text-[var(--ca-muted)]">{{ tc('cad.playIssuesHealthyDesc') }}</p>
              </div>
            </div>

            <div v-else>
              <!-- Mobile compact issue cards (0 clipped text at 390px) -->
              <div class="space-y-2.5 sm:hidden">
                <div
                  v-for="iss in playOverview.vitals.top_issues"
                  :key="(iss.issue_id || iss.title) + '-m'"
                  class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3.5 space-y-2"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span :class="issueTypePillClass(iss.type)">{{ iss.type || 'CRASH' }}</span>
                    <span class="font-mono text-xs tabular-nums text-[var(--ca-muted)]">
                      {{ iss.version_code > 0 ? `v${iss.version_code}` : '-' }}
                    </span>
                  </div>
                  <p class="break-words font-mono text-xs font-semibold text-[var(--ca-text)]">{{ iss.title || '-' }}</p>
                  <p v-if="iss.subtitle" class="break-all font-mono text-[0.7rem] text-[var(--ca-subtle)]">{{ iss.subtitle }}</p>
                  <div class="flex items-center justify-between border-t border-[color:var(--ca-border)]/60 pt-2 text-xs tabular-nums text-[var(--ca-muted)]">
                    <span>{{ tc('cad.playIssueColErrors') }}: <strong class="text-[var(--ca-text)]">{{ fmtInt(iss.error_count) }}</strong></span>
                    <span>{{ tc('cad.playIssueColUsers') }}: <strong class="text-[var(--ca-text)]">{{ fmtInt(iss.affected_users) }}</strong></span>
                  </div>
                </div>
              </div>

              <!-- Desktop table -->
              <div class="hidden overflow-x-auto rounded-xl border border-[color:var(--ca-border)] sm:block">
                <table class="w-full text-left text-sm">
                  <thead class="bg-[var(--ca-panel-bg-strong)] text-xs uppercase text-[var(--ca-subtle)]">
                    <tr class="border-b border-[color:var(--ca-border)]">
                      <th class="px-3.5 py-2.5">{{ tc('cad.playIssueColType') }}</th>
                      <th class="px-3.5 py-2.5">{{ tc('cad.playIssueColIssue') }}</th>
                      <th class="px-3.5 py-2.5 text-right">{{ tc('cad.playIssueColVersion') }}</th>
                      <th class="px-3.5 py-2.5 text-right">{{ tc('cad.playIssueColErrors') }}</th>
                      <th class="px-3.5 py-2.5 text-right">{{ tc('cad.playIssueColUsers') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="iss in playOverview.vitals.top_issues"
                      :key="iss.issue_id || iss.title"
                      class="border-b border-[color:var(--ca-border)]/60 last:border-b-0"
                    >
                      <td class="px-3.5 py-2.5 whitespace-nowrap">
                        <span :class="issueTypePillClass(iss.type)">{{ iss.type || 'CRASH' }}</span>
                      </td>
                      <td class="px-3.5 py-2.5 min-w-[14rem] max-w-md">
                        <p class="truncate font-mono text-xs font-semibold text-[var(--ca-text)]">{{ iss.title || '-' }}</p>
                        <p v-if="iss.subtitle" class="mt-0.5 truncate font-mono text-[0.7rem] text-[var(--ca-subtle)]">{{ iss.subtitle }}</p>
                      </td>
                      <td class="px-3.5 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--ca-muted)]">
                        {{ iss.version_code > 0 ? `v${iss.version_code}` : '-' }}
                      </td>
                      <td class="px-3.5 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-[var(--ca-text)]">
                        {{ fmtInt(iss.error_count) }}
                      </td>
                      <td class="px-3.5 py-2.5 text-right font-mono text-xs tabular-nums text-[var(--ca-muted)]">
                        {{ fmtInt(iss.affected_users) }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        <!-- 4. Acquisition & Daily Installs Breakdown -->
        <section class="ca-card p-5 space-y-4" aria-labelledby="cad-play-daily-heading">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="space-y-1">
              <h3 id="cad-play-daily-heading" class="font-display text-base font-bold text-[var(--ca-text)]">
                {{ tc('cad.playDailyTitle') }}
              </h3>
              <div class="flex flex-wrap items-center gap-3 text-xs text-[var(--ca-muted)]">
                <span class="inline-flex items-center gap-1.5">
                  <span class="h-2 w-2 rounded-full bg-emerald-400" />
                  {{ tc('cad.playLegendInstalls') }}
                </span>
                <span class="inline-flex items-center gap-1.5">
                  <span class="h-2 w-2 rounded-full bg-rose-400" />
                  {{ tc('cad.playLegendUninstalls') }}
                </span>
                <span
                  v-if="activeDailyReadout"
                  class="rounded-full bg-[var(--ca-panel-bg-strong)] px-2.5 py-0.5 font-mono text-[0.7rem] tabular-nums text-[var(--ca-text)]"
                >
                  {{ activeDailyReadout.day }} · +{{ fmtInt(activeDailyReadout.daily_installs) }} / -{{ fmtInt(activeDailyReadout.daily_uninstalls) }} · {{ tc('cad.playDailyActiveHint', { active: fmtInt(activeDailyReadout.active_devices) }) }}
                </span>
              </div>
            </div>

            <div class="flex items-center gap-1">
              <button
                v-for="win in ([
                  { days: 14 as const, label: tc('cad.playWindow14d') },
                  { days: 30 as const, label: tc('cad.playWindow30d') },
                ])"
                :key="win.days"
                type="button"
                class="rounded-full px-3 py-1 text-xs font-semibold transition"
                :class="playWindowDays === win.days
                  ? 'border border-[color:var(--ca-gold-border)] bg-[var(--ca-panel-bg-strong)] text-[var(--ca-text)]'
                  : 'text-[var(--ca-muted)] hover:text-[var(--ca-text)]'"
                @click="playWindowDays = win.days; hoveredDailyPoint = null"
              >
                {{ win.label }}
              </button>
            </div>
          </div>

          <p v-if="!visibleDailyPoints.length" class="py-4 text-sm text-[var(--ca-muted)]">
            {{ tc('cad.playDailyEmpty') }}
          </p>
          <div
            v-else
            class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] px-3 pt-4 pb-2.5"
            @mouseleave="hoveredDailyPoint = null"
          >
            <div class="flex h-36 items-end gap-1 sm:gap-1.5">
              <button
                v-for="(pt, idx) in visibleDailyPoints"
                :key="pt.day || idx"
                type="button"
                class="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5 rounded-lg px-0.5 transition hover:bg-[var(--ca-panel-bg-strong)] focus:outline-none"
                :aria-label="`${pt.day}: +${pt.daily_installs} / -${pt.daily_uninstalls}`"
                @mouseenter="hoveredDailyPoint = pt"
                @focus="hoveredDailyPoint = pt"
                @click="hoveredDailyPoint = pt"
              >
                <div class="flex h-28 w-full items-end justify-center gap-0.5">
                  <span
                    class="w-1.5 rounded-t bg-emerald-400 transition-all sm:w-2.5"
                    :style="{ height: dailyBarPct(pt.daily_installs) + '%' }"
                  />
                  <span
                    class="w-1.5 rounded-t bg-rose-400/85 transition-all sm:w-2"
                    :style="{ height: dailyBarPct(pt.daily_uninstalls) + '%' }"
                  />
                </div>
                <span class="h-3.5 whitespace-nowrap text-[0.62rem] font-mono tabular-nums text-[var(--ca-subtle)]">
                  {{ shouldShowDayTick(idx, visibleDailyPoints.length) ? pt.day.slice(5) : '' }}
                </span>
              </button>
            </div>
          </div>
        </section>

        <div class="grid gap-4 lg:grid-cols-2">
          <!-- Store Traffic Sources Table -->
          <section class="ca-card p-5 space-y-3" aria-labelledby="cad-play-sources-heading">
            <h3 id="cad-play-sources-heading" class="font-display text-base font-bold text-[var(--ca-text)]">
              {{ tc('cad.playSourcesTitle') }}
            </h3>
            <p v-if="!(playOverview?.store_by_source?.length)" class="py-3 text-sm text-[var(--ca-muted)]">
              {{ tc('cad.playSourcesEmpty') }}
            </p>
            <div v-else>
              <!-- Mobile stacked source rows -->
              <div class="space-y-3 sm:hidden">
                <div
                  v-for="src in playOverview.store_by_source"
                  :key="src.source + '-m'"
                  class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3 space-y-2"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-sm font-medium text-[var(--ca-text)]">{{ src.source }}</span>
                    <span class="font-mono text-xs font-semibold tabular-nums ca-tone-emerald">{{ fmtPct(src.cvr_pct) }}</span>
                  </div>
                  <div class="h-1.5 w-full rounded-full bg-[var(--ca-panel-bg-strong)]">
                    <div
                      class="h-1.5 rounded-full bg-emerald-400"
                      :style="{ width: Math.min(100, Math.round(src.cvr_pct)) + '%' }"
                    />
                  </div>
                  <div class="flex items-center justify-between text-xs tabular-nums text-[var(--ca-muted)]">
                    <span>{{ tc('cad.playSourceColVisitors') }}: {{ fmtInt(src.visitors) }}</span>
                    <span>{{ tc('cad.playSourceColAcq') }}: <strong class="text-[var(--ca-text)]">{{ fmtInt(src.acquisitions) }}</strong></span>
                  </div>
                </div>
              </div>

              <!-- Desktop table -->
              <div class="hidden overflow-x-auto sm:block">
                <table class="w-full text-left text-sm">
                  <thead class="text-xs uppercase text-[var(--ca-subtle)]">
                    <tr class="border-b border-[color:var(--ca-border)]">
                      <th class="pb-2 pr-3">{{ tc('cad.playSourceColName') }}</th>
                      <th class="pb-2 px-2 text-right">{{ tc('cad.playSourceColVisitors') }}</th>
                      <th class="pb-2 px-2 text-right">{{ tc('cad.playSourceColAcq') }}</th>
                      <th class="pb-2 pl-3 text-right">{{ tc('cad.playSourceColCvr') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="src in playOverview.store_by_source"
                      :key="src.source"
                      class="border-b border-[color:var(--ca-border)]/60 last:border-b-0"
                    >
                      <td class="py-2.5 pr-3 font-medium text-[var(--ca-text)]">{{ src.source }}</td>
                      <td class="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[var(--ca-muted)]">
                        {{ fmtInt(src.visitors) }}
                      </td>
                      <td class="py-2.5 px-2 text-right font-mono text-xs font-semibold tabular-nums text-[var(--ca-text)]">
                        {{ fmtInt(src.acquisitions) }}
                      </td>
                      <td class="py-2.5 pl-3 min-w-[7.5rem]">
                        <div class="flex items-center justify-end gap-2">
                          <div class="h-1.5 w-14 rounded-full bg-[var(--ca-panel-bg-strong)]">
                            <div
                              class="h-1.5 rounded-full bg-emerald-400"
                              :style="{ width: Math.min(100, Math.round(src.cvr_pct)) + '%' }"
                            />
                          </div>
                          <span class="w-12 text-right font-mono text-xs font-semibold tabular-nums ca-tone-emerald">
                            {{ fmtPct(src.cvr_pct) }}
                          </span>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <!-- Top Countries Breakdown -->
          <section class="ca-card p-5 space-y-3" aria-labelledby="cad-play-countries-heading">
            <h3 id="cad-play-countries-heading" class="font-display text-base font-bold text-[var(--ca-text)]">
              {{ tc('cad.playCountriesTitle') }}
            </h3>
            <p v-if="!(playOverview?.by_country?.length)" class="py-3 text-sm text-[var(--ca-muted)]">
              {{ tc('cad.playCountriesEmpty') }}
            </p>
            <div v-else>
              <!-- Mobile stacked country rows -->
              <div class="space-y-2.5 sm:hidden">
                <div
                  v-for="row in playOverview.by_country"
                  :key="row.country + '-m'"
                  class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3 space-y-1.5"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-sm font-medium text-[var(--ca-text)]">{{ countryDisplayName(row.country) }}</span>
                    <span class="font-mono text-xs font-semibold tabular-nums text-[var(--ca-text)]">
                      {{ latestPriceByCountry[row.country] || '-' }}
                    </span>
                  </div>
                  <div class="flex items-center justify-between text-xs tabular-nums text-[var(--ca-muted)]">
                    <span>{{ tc('cad.playCountryColInstalls') }}: <strong class="text-[var(--ca-text)]">{{ fmtInt(row.installs) }}</strong></span>
                    <span>{{ tc('cad.playCountryColPurchases') }}: <strong class="ca-tone-emerald">{{ fmtInt(row.purchases) }}</strong></span>
                  </div>
                </div>
              </div>

              <!-- Desktop table -->
              <div class="hidden overflow-x-auto sm:block">
                <table class="w-full text-left text-sm">
                  <thead class="text-xs uppercase text-[var(--ca-subtle)]">
                    <tr class="border-b border-[color:var(--ca-border)]">
                      <th class="pb-2 pr-3">{{ tc('cad.playCountryColCode') }}</th>
                      <th class="pb-2 px-2 text-right">{{ tc('cad.playCountryColInstalls') }}</th>
                      <th class="pb-2 px-2 text-right">{{ tc('cad.playCountryColPurchases') }}</th>
                      <th class="pb-2 pl-3 text-right">{{ tc('cad.playCountryColLatestPrice') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="row in playOverview.by_country"
                      :key="row.country"
                      class="border-b border-[color:var(--ca-border)]/60 last:border-b-0"
                    >
                      <td class="py-2.5 pr-3">
                        <span class="font-medium text-[var(--ca-text)]">{{ countryDisplayName(row.country) }}</span>
                      </td>
                      <td class="py-2.5 px-2">
                        <div class="flex items-center justify-end gap-2">
                          <div class="h-1.5 w-14 rounded-full bg-[var(--ca-panel-bg-strong)]">
                            <div
                              class="h-1.5 rounded-full bg-[var(--ca-accent)]"
                              :style="{ width: Math.min(100, Math.round((row.installs / maxCountryInstalls) * 100)) + '%' }"
                            />
                          </div>
                          <span class="font-mono text-xs tabular-nums text-[var(--ca-text)]">{{ fmtInt(row.installs) }}</span>
                        </div>
                      </td>
                      <td class="py-2.5 px-2 text-right font-mono text-xs font-semibold tabular-nums ca-tone-emerald">
                        {{ fmtInt(row.purchases) }}
                      </td>
                      <td class="py-2.5 pl-3 text-right font-mono text-xs tabular-nums text-[var(--ca-muted)]">
                        {{ latestPriceByCountry[row.country] || '-' }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>

        <!-- 5. Recent RTDN Play Billing Orders Table -->
        <section class="ca-card overflow-hidden" aria-labelledby="cad-play-orders-heading">
          <div class="border-b border-[color:var(--ca-border)] px-5 py-4">
            <h3 id="cad-play-orders-heading" class="font-display text-base font-bold text-[var(--ca-text)]">
              {{ tc('cad.playOrdersTitle') }}
            </h3>
            <p class="mt-0.5 text-xs text-[var(--ca-muted)]">{{ tc('cad.playOrdersSubtitle') }}</p>
          </div>

          <div
            v-if="!(playOverview?.recent_orders?.length)"
            class="px-5 py-8 text-center space-y-2"
          >
            <Icon name="lucide:receipt" class="mx-auto h-6 w-6 text-[var(--ca-subtle)]" />
            <p class="text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.playOrdersEmptyTitle') }}</p>
            <p class="mx-auto max-w-xl text-xs leading-relaxed text-[var(--ca-muted)]">
              {{ tc('cad.playOrdersEmptyDesc') }}
            </p>
          </div>

          <div v-else>
            <!-- Mobile order cards -->
            <div class="divide-y divide-[color:var(--ca-border)]/60 sm:hidden">
              <div
                v-for="ord in playOverview.recent_orders"
                :key="ord.id + '-m'"
                class="p-4 space-y-2"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="font-mono text-xs font-medium text-[var(--ca-text)]">
                    {{ ord.order_id || shortHash(ord.id) }}
                  </span>
                  <span class="font-mono text-xs font-bold tabular-nums text-[var(--ca-text)]">
                    {{ formatPlayPriceMicros(ord.price_micros, ord.currency) }}
                  </span>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="ca-pill-muted font-mono uppercase">{{ ord.region_code || '-' }}</span>
                  <span :class="orderPurchasePillClass(ord.purchase_state)">
                    {{ orderPurchaseStateLabel(ord.purchase_state) }}
                  </span>
                  <span :class="orderAckPillClass(ord.acknowledgement_state)">
                    {{ orderAckStateLabel(ord.acknowledgement_state) }}
                  </span>
                </div>
                <p class="text-xs tabular-nums text-[var(--ca-subtle)]">
                  {{ formatPlayTimestampWib(ord.event_at, locale) }}
                </p>
              </div>
            </div>

            <!-- Desktop table -->
            <div class="hidden overflow-x-auto sm:block">
              <table class="w-full text-left text-sm">
                <thead class="bg-[var(--ca-panel-bg-strong)] text-xs uppercase text-[var(--ca-subtle)]">
                  <tr class="border-b border-[color:var(--ca-border)]">
                    <th class="px-4 py-2.5">{{ tc('cad.playOrderColId') }}</th>
                    <th class="px-4 py-2.5">{{ tc('cad.playOrderColRegion') }}</th>
                    <th class="px-4 py-2.5 text-right">{{ tc('cad.playOrderColPrice') }}</th>
                    <th class="px-4 py-2.5">{{ tc('cad.playOrderColPurchaseState') }}</th>
                    <th class="px-4 py-2.5">{{ tc('cad.playOrderColAckState') }}</th>
                    <th class="px-4 py-2.5 text-right">{{ tc('cad.playOrderColTime') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="ord in playOverview.recent_orders"
                    :key="ord.id"
                    class="border-b border-[color:var(--ca-border)]/60 last:border-b-0"
                  >
                    <td class="px-4 py-2.5 font-mono text-xs text-[var(--ca-text)]">
                      {{ ord.order_id || shortHash(ord.id) }}
                    </td>
                    <td class="px-4 py-2.5 font-mono text-xs uppercase text-[var(--ca-muted)]">
                      {{ ord.region_code || '-' }}
                    </td>
                    <td class="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums text-[var(--ca-text)]">
                      {{ formatPlayPriceMicros(ord.price_micros, ord.currency) }}
                    </td>
                    <td class="px-4 py-2.5 whitespace-nowrap">
                      <span :class="orderPurchasePillClass(ord.purchase_state)">
                        {{ orderPurchaseStateLabel(ord.purchase_state) }}
                      </span>
                    </td>
                    <td class="px-4 py-2.5 whitespace-nowrap">
                      <span :class="orderAckPillClass(ord.acknowledgement_state)">
                        {{ orderAckStateLabel(ord.acknowledgement_state) }}
                      </span>
                    </td>
                    <td class="px-4 py-2.5 text-right text-xs tabular-nums whitespace-nowrap text-[var(--ca-muted)]">
                      {{ formatPlayTimestampWib(ord.event_at, locale) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- 6. Play Store Reviews & Inline Reply Composer -->
        <section class="ca-card p-5 space-y-4" aria-labelledby="cad-play-reviews-heading">
          <div>
            <h3 id="cad-play-reviews-heading" class="font-display text-base font-bold text-[var(--ca-text)]">
              {{ tc('cad.playReviewsTitle') }}
            </h3>
            <p class="mt-0.5 text-xs text-[var(--ca-muted)]">{{ tc('cad.playReviewsSubtitle') }}</p>
          </div>

          <div
            v-if="!(playOverview?.reviews?.length)"
            class="rounded-xl border border-dashed border-[color:var(--ca-border)] px-4 py-8 text-center space-y-2"
          >
            <Icon name="lucide:message-square-text" class="mx-auto h-6 w-6 text-[var(--ca-subtle)]" />
            <p class="text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.playReviewsEmptyTitle') }}</p>
            <p class="mx-auto max-w-lg text-xs leading-relaxed text-[var(--ca-muted)]">
              {{ tc('cad.playReviewsEmptyDesc') }}
            </p>
          </div>

          <div v-else class="space-y-3">
            <article
              v-for="rev in playOverview.reviews"
              :key="rev.review_id"
              class="rounded-2xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-4 space-y-3"
              :data-review-id="rev.review_id"
            >
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0 space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <div class="flex items-center gap-0.5" :aria-label="`${rev.star_rating} / 5`">
                      <svg
                        v-for="s in 5"
                        :key="s"
                        viewBox="0 0 24 24"
                        class="h-4 w-4"
                        :class="s <= rev.star_rating ? 'ca-tone-gold fill-current' : 'text-[var(--ca-border)] fill-current'"
                      >
                        <path d="M12 2.5l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.38 6.16 20.46l1.11-6.5-4.72-4.6 6.53-.95L12 2.5z" />
                      </svg>
                    </div>
                    <span class="text-sm font-semibold text-[var(--ca-text)]">
                      {{ rev.author_name || tc('cad.playReviewAnon') }}
                    </span>
                  </div>

                  <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-[var(--ca-subtle)]">
                    <span>{{ formatPlayTimestampWib(rev.reviewed_at, locale) }}</span>
                    <span v-if="rev.app_version_name || rev.app_version_code" class="font-mono">
                      v{{ rev.app_version_name || '?' }}<template v-if="rev.app_version_code"> ({{ rev.app_version_code }})</template>
                    </span>
                    <span v-if="rev.device" class="font-mono">{{ rev.device }}</span>
                  </div>
                </div>

                <button
                  v-if="can('cad:licenses:update') && activeReplyReviewId !== rev.review_id"
                  type="button"
                  class="ca-btn-secondary !px-3 !py-1.5 text-xs"
                  :data-testid="`cad-play-reply-open-${rev.review_id}`"
                  @click="openReplyComposer(rev)"
                >
                  <Icon name="lucide:corner-down-right" class="h-3.5 w-3.5" />
                  {{ rev.reply_text ? tc('cad.playReplyEditBtn') : tc('cad.playReplyOpenBtn') }}
                </button>
              </div>

              <p class="whitespace-pre-line text-sm leading-relaxed text-[var(--ca-text)]">
                {{ rev.comment }}
              </p>

              <!-- Existing developer reply -->
              <div
                v-if="rev.reply_text && activeReplyReviewId !== rev.review_id"
                class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg-strong)] p-3.5 space-y-1"
              >
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span class="font-semibold ca-tone-gold">{{ tc('cad.playReviewDevReplyLabel') }}</span>
                  <span v-if="rev.replied_at" class="tabular-nums text-[var(--ca-subtle)]">
                    {{ formatPlayTimestampWib(rev.replied_at, locale) }}
                  </span>
                </div>
                <p class="whitespace-pre-line text-xs leading-relaxed text-[var(--ca-muted)]">
                  {{ rev.reply_text }}
                </p>
              </div>

              <!-- Custom Inline Reply Composer (0 window.prompt) -->
              <div
                v-if="activeReplyReviewId === rev.review_id"
                class="rounded-xl border border-[color:var(--ca-gold-border)] bg-[var(--ca-panel-bg-strong)] p-3.5 space-y-2.5"
                data-testid="cad-play-reply-composer"
              >
                <textarea
                  v-model="replyDraft"
                  rows="3"
                  :placeholder="tc('cad.playReplyPlaceholder')"
                  :disabled="replyingReviewId === rev.review_id"
                  class="ca-input ca-play-textarea w-full text-sm"
                />
                <p
                  v-if="activeReplyValidation.reason === 'too_long'"
                  class="text-xs ca-tone-danger"
                  role="alert"
                >
                  {{ tc('cad.playReplyTooLong') }}
                </p>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span
                    class="font-mono text-xs tabular-nums"
                    :class="activeReplyValidation.charCount > PLAY_REVIEW_REPLY_MAX_CHARS ? 'ca-tone-danger font-semibold' : 'text-[var(--ca-subtle)]'"
                    data-testid="cad-play-reply-counter"
                  >
                    {{ activeReplyValidation.charCount }} / {{ PLAY_REVIEW_REPLY_MAX_CHARS }}
                  </span>
                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      class="ca-btn-secondary !px-3.5 !py-1.5 text-xs"
                      :disabled="replyingReviewId === rev.review_id"
                      @click="cancelReplyComposer"
                    >
                      {{ tc('common.cancel') }}
                    </button>
                    <button
                      type="button"
                      class="ca-btn-primary !px-4 !py-1.5 text-xs"
                      :disabled="!activeReplyValidation.valid || replyingReviewId === rev.review_id"
                      data-testid="cad-play-reply-submit"
                      @click="submitReplyReview(rev.review_id)"
                    >
                      {{ replyingReviewId === rev.review_id ? tc('cad.playReplySendingBtn') : tc('cad.playReplySendBtn') }}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>
      </template>
    </div>

    <!-- LICENSES -->
    <div v-else-if="tab === 'licenses'" class="space-y-3">
      <!-- Toolbar: filter produk (di luar card agar dropdown tidak terpotong overflow-hidden) -->
      <div class="flex flex-wrap items-center justify-end gap-2">
        <label for="cad-product-filter" class="text-xs text-[var(--ca-subtle)]">Product</label>
        <div class="w-44">
          <SearchSelect
            id="cad-product-filter"
            v-model="productFilter"
            :placeholder="tc('common.all')"
            :options="productFilterOptions"
          />
        </div>
      </div>
      <div class="ca-card overflow-hidden">
        <p class="border-b border-[color:var(--ca-border)] px-4 py-2 text-xs text-[var(--ca-subtle)]">{{ tc('cad.revokeNote') }}</p>
        <div v-if="loading" class="space-y-2 p-5" aria-busy="true">
          <div v-for="n in 5" :key="n" class="h-9 rounded-lg ca-shimmer" />
        </div>
        <p v-else-if="!licenses.length" class="p-6 text-sm text-[var(--ca-muted)]">{{ tc('cad.empty') }}</p>
        <div v-else class="overflow-auto max-h-[60vh]">
          <table class="w-full text-left text-sm">
            <thead class="sticky top-0 z-10 bg-[var(--ca-panel-bg-strong)] text-xs uppercase text-[var(--ca-subtle)]">
              <tr class="border-b border-[color:var(--ca-border)]">
                <th class="px-3 py-2">{{ tc('cad.colKey') }}</th>
                <th class="px-3 py-2">Product</th>
                <th class="px-3 py-2">{{ tc('cad.colEmail') }}</th>
                <th class="px-3 py-2">{{ tc('cad.colChannel') }}</th>
                <th class="px-3 py-2">{{ tc('cad.colTier') }}</th>
                <th class="px-3 py-2">{{ tc('cad.platform') }}</th>
                <th class="px-3 py-2">{{ tc('cad.colStatus') }}</th>
                <th class="px-3 py-2">{{ tc('cad.colDevices') }}</th>
                <th class="px-3 py-2">{{ tc('cad.colCreated') }}</th>
                <th class="px-3 py-2">{{ tc('cad.lastTransfer') }}</th>
                <th class="px-3 py-2 text-right">{{ tc('cad.colActions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="l in pagedLicenses" :key="l.id" class="border-b border-[color:var(--ca-border)]/60">
                <td class="px-3 py-2 font-mono text-xs text-[var(--ca-text)]">{{ l.key_masked }}</td>
                <td class="px-3 py-2">
                  <span class="rounded-full px-2 py-0.5 text-xs font-semibold" :class="productClass(l.product)">{{ productLabel(l.product) }}</span>
                </td>
                <td class="px-3 py-2 text-[var(--ca-muted)]">
                  <div>{{ l.email || '-' }}</div>
                  <div v-if="l.holder_name" class="text-[0.7rem] text-[var(--ca-subtle)]">{{ l.holder_name }}</div>
                </td>
                <td class="px-3 py-2 max-w-[180px] text-xs text-[var(--ca-muted)]">
                  <div class="truncate font-mono">{{ l.order_ref || '-' }}</div>
                  <div v-if="l.notes" class="truncate text-[0.7rem] text-[var(--ca-subtle)]">{{ l.notes }}</div>
                </td>
                <td class="px-3 py-2 text-[var(--ca-muted)]">{{ l.tier }}</td>
                <td class="px-3 py-2 text-[var(--ca-muted)]">{{ l.platform || '-' }}</td>
                <td class="px-3 py-2">
                  <span class="rounded-full px-2 py-0.5 text-xs font-semibold" :class="statusClass(l.status)">{{ l.status }}</span>
                </td>
                <td class="px-3 py-2 tabular-nums text-[var(--ca-muted)]">{{ l.device_count }} / {{ l.device_limit }}</td>
                <td class="px-3 py-2 tabular-nums text-[var(--ca-muted)]">{{ fmtDate(l.created_at) }}</td>
                <td class="px-3 py-2 tabular-nums text-[var(--ca-muted)]">{{ fmtDate(l.last_transfer_at ?? null) }}</td>
                <td class="px-3 py-2">
                  <div class="flex items-center justify-end gap-1.5">
                    <CaTooltip v-if="can('cad:licenses:copy')" :text="tc('cad.tooltipCopyKey')" position="left">
                      <button type="button" class="ca-header-btn !h-8 !min-w-8" :aria-label="tc('cad.copy')" @click="cad.copyKey(l.id)">
                        <Icon name="lucide:copy" class="h-3.5 w-3.5" />
                      </button>
                    </CaTooltip>
                    <CaTooltip v-if="can('cad:licenses:update') && l.status === 'active'" :text="tc('cad.tooltipRevokeKey')" position="left">
                      <button type="button" class="ca-header-btn !h-8 !min-w-8 text-amber-400" :aria-label="tc('cad.revoke')" :disabled="saving" @click="revokeTarget = l.id">
                        <Icon name="lucide:ban" class="h-3.5 w-3.5" />
                      </button>
                    </CaTooltip>
                    <CaTooltip v-if="can('cad:licenses:update') && l.status !== 'active'" :text="tc('cad.tooltipActivateKey')" position="left">
                      <button type="button" class="ca-header-btn !h-8 !min-w-8" :aria-label="tc('cad.activate')" :disabled="saving" @click="cad.setStatus(l.id, 'active')">
                        <Icon name="lucide:check-circle" class="h-3.5 w-3.5" />
                      </button>
                    </CaTooltip>
                    <CaTooltip v-if="can('cad:licenses:delete')" :text="tc('cad.tooltipDeleteKey')" position="left">
                      <button type="button" class="ca-header-btn !h-8 !min-w-8 text-rose-400" :aria-label="tc('cad.delete')" @click="deleteTarget = l.id">
                        <Icon name="lucide:trash-2" class="h-3.5 w-3.5" />
                      </button>
                    </CaTooltip>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="licenses.length" class="flex items-center justify-between border-t border-[color:var(--ca-border)] px-3 py-2 text-xs tabular-nums text-[var(--ca-muted)]">
          <span>{{ tc('cad.page') }} {{ Math.min(licPage, licPages) }} / {{ licPages }} · {{ licenses.length }}</span>
          <div class="flex gap-1.5">
            <button type="button" class="ca-header-btn !h-8 !min-w-8" :disabled="licPage <= 1" @click="licPage = Math.max(1, licPage - 1)"><Icon name="lucide:chevron-left" class="h-3.5 w-3.5" /></button>
            <button type="button" class="ca-header-btn !h-8 !min-w-8" :disabled="licPage >= licPages" @click="licPage = Math.min(licPages, licPage + 1)"><Icon name="lucide:chevron-right" class="h-3.5 w-3.5" /></button>
          </div>
        </div>
      </div>
    </div>

    <!-- DEVICES -->
    <div v-else class="space-y-3">
      <!-- Toolbar: filter platform (di luar card agar dropdown tidak terpotong overflow-hidden) -->
      <div class="flex flex-wrap items-center justify-end gap-2">
        <label for="cad-device-platform-filter" class="text-xs text-[var(--ca-subtle)]">{{ tc('cad.platform') }}</label>
        <div class="w-44">
          <SearchSelect
            id="cad-device-platform-filter"
            v-model="devicePlatformFilter"
            :placeholder="tc('common.all')"
            :options="devicePlatformOptions"
          />
        </div>
      </div>
      <div class="ca-card overflow-hidden">
        <div v-if="loading" class="space-y-2 p-5" aria-busy="true">
          <div v-for="n in 5" :key="n" class="h-9 rounded-lg ca-shimmer" />
        </div>
        <p v-else-if="!devices.length" class="p-6 text-sm text-[var(--ca-muted)]">{{ tc('cad.emptyDevices') }}</p>
        <div v-else class="overflow-auto max-h-[60vh]">
          <table class="w-full text-left text-sm">
            <thead class="sticky top-0 z-10 bg-[var(--ca-panel-bg-strong)] text-xs uppercase text-[var(--ca-subtle)]">
              <tr class="border-b border-[color:var(--ca-border)]">
                <th class="px-3 py-2">{{ tc('cad.colDevice') }}</th>
                <th class="px-3 py-2">{{ tc('cad.platform') }}</th>
                <th class="px-3 py-2">{{ tc('cad.colAppVer') }}</th>
                <th class="px-3 py-2">{{ tc('cad.colOs') }}</th>
                <th class="px-3 py-2">{{ tc('cad.colLastSeen') }}</th>
                <th class="px-3 py-2 text-right">{{ tc('cad.colActions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="d in pagedDevices" :key="d.id" class="border-b border-[color:var(--ca-border)]/60">
                <td class="px-3 py-2 font-mono text-xs text-[var(--ca-text)]">{{ shortHash(d.device_hash) }}</td>
                <td class="px-3 py-2">
                  <span class="rounded-full px-2 py-0.5 text-xs font-semibold" :class="devicePlatformClass(d.platform)">{{ devicePlatformLabel(d.platform) }}</span>
                </td>
                <td class="px-3 py-2 text-[var(--ca-muted)]">{{ d.app_version || '-' }}</td>
                <td class="px-3 py-2 text-[var(--ca-muted)]">{{ d.os_version || '-' }}</td>
                <td class="px-3 py-2 tabular-nums text-[var(--ca-muted)]">{{ fmtDate(d.last_seen) }}</td>
                <td class="px-3 py-2">
                  <div class="flex items-center justify-end gap-1.5">
                    <CaTooltip v-if="can('cad:devices:manage') && !d.revoked" :text="tc('cad.tooltipReleaseDevice')" position="left">
                      <button type="button" class="ca-header-btn !h-8 !min-w-8 text-amber-400" :aria-label="tc('cad.releaseDevice')" :disabled="saving" @click="releaseTarget = d.id">
                        <Icon name="lucide:unplug" class="h-3.5 w-3.5" />
                      </button>
                    </CaTooltip>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="devices.length" class="flex items-center justify-between border-t border-[color:var(--ca-border)] px-3 py-2 text-xs tabular-nums text-[var(--ca-muted)]">
          <span>{{ tc('cad.page') }} {{ Math.min(devPage, devPages) }} / {{ devPages }} · {{ devices.length }}</span>
          <div class="flex gap-1.5">
            <button type="button" class="ca-header-btn !h-8 !min-w-8" :disabled="devPage <= 1" @click="devPage = Math.max(1, devPage - 1)"><Icon name="lucide:chevron-left" class="h-3.5 w-3.5" /></button>
            <button type="button" class="ca-header-btn !h-8 !min-w-8" :disabled="devPage >= devPages" @click="devPage = Math.min(devPages, devPage + 1)"><Icon name="lucide:chevron-right" class="h-3.5 w-3.5" /></button>
          </div>
        </div>
      </div>
    </div>

    <!-- Import modal -->
    <ConsoleModal :show="showImport" :title="tc('cad.importTitle')" size="md" @close="showImport = false">
      <div class="space-y-3">
        <p class="text-sm text-[var(--ca-muted)]">{{ tc('cad.importHint') }}</p>
        <textarea
          v-model="importText"
          rows="8"
          class="ca-input w-full font-mono text-xs"
          placeholder="CADM-XXXX..."
        />
        <div class="flex justify-end gap-3">
          <button type="button" class="ca-btn-secondary" @click="showImport = false">{{ tc('common.cancel') }}</button>
          <button type="button" class="ca-btn-primary" :disabled="saving" @click="submitImport">{{ tc('cad.importBtn') }}</button>
        </div>
      </div>
    </ConsoleModal>

    <!-- Generate modal -->
    <ConsoleModal :show="showGenerate" :title="tc('cad.generateTitle')" size="md" @close="closeGenerate">
      <div class="space-y-3">
        <p class="text-sm text-[var(--ca-muted)]">{{ tc('cad.generateHint') }}</p>
        <template v-if="!genResult.length">
          <div>
            <label class="mb-1 block text-xs text-[var(--ca-subtle)]">{{ tc('cad.generateEmail') }}</label>
            <input
              v-model="genEmail"
              type="email"
              placeholder="pembeli@email.com"
              class="ca-input w-full text-sm"
            >
          </div>
          <div class="w-44">
            <label class="mb-1 block text-xs text-[var(--ca-subtle)]">Product</label>
            <SearchSelect
              id="cad-gen-product"
              v-model="genProduct"
              :options="genProductOptions"
            />
          </div>
          <div class="w-32">
            <label class="mb-1 block text-xs text-[var(--ca-subtle)]">{{ tc('cad.generateCount') }}</label>
            <input
              v-model.number="genCount"
              type="number"
              min="1"
              max="100"
              class="ca-input w-full text-sm"
            >
          </div>
          <BaseCheckbox
            id="cad-gen-send-email"
            v-model="genSendEmail"
            :label="tc('cad.generateSendEmail')"
          />
          <div class="flex justify-end gap-3">
            <button type="button" class="ca-btn-secondary" @click="closeGenerate">{{ tc('common.cancel') }}</button>
            <button type="button" class="ca-btn-primary" :disabled="saving || !genEmail.trim()" @click="submitGenerate">{{ tc('cad.generateBtn') }}</button>
          </div>
        </template>
        <template v-else>
          <p class="text-sm font-medium text-[var(--ca-text)]">{{ tc('cad.generatedKeys') }}</p>
          <div class="max-h-60 space-y-2 overflow-auto">
            <div v-for="(k, i) in genResult" :key="i" class="flex items-center gap-2 rounded-lg border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-2">
              <code class="flex-1 break-all font-mono text-xs text-[var(--ca-text)]">{{ k }}</code>
              <CaTooltip :text="tc('cad.tooltipCopyKey')" position="left">
                <button type="button" class="ca-header-btn !h-8 !min-w-8" :aria-label="tc('cad.copy')" @click="copyText(k)">
                  <Icon name="lucide:copy" class="h-3.5 w-3.5" />
                </button>
              </CaTooltip>
            </div>
          </div>
          <div class="flex justify-end">
            <button type="button" class="ca-btn-primary" @click="closeGenerate">{{ tc('common.cancel') }}</button>
          </div>
        </template>
      </div>
    </ConsoleModal>

    <!-- Delete confirm -->
    <ConsoleModal :show="!!deleteTarget" :title="tc('cad.delete')" size="sm" @close="deleteTarget = null">
      <div class="text-center">
        <p class="text-sm text-[var(--ca-muted)]">{{ tc('cad.deleteConfirm') }}</p>
        <div class="mt-6 flex justify-center gap-3">
          <button type="button" class="ca-btn-secondary" @click="deleteTarget = null">{{ tc('common.cancel') }}</button>
          <button type="button" class="ca-btn-danger !px-4 !py-2.5" :disabled="saving" @click="confirmDelete">{{ tc('cad.delete') }}</button>
        </div>
      </div>
    </ConsoleModal>

    <!-- Release/deactivate device confirm -->
    <ConsoleModal :show="!!releaseTarget" :title="tc('cad.releaseConfirmTitle')" size="sm" @close="releaseTarget = null">
      <div class="text-center">
        <p class="text-sm text-[var(--ca-muted)]">{{ tc('cad.releaseConfirmBody') }}</p>
        <div class="mt-6 flex justify-center gap-3">
          <button type="button" class="ca-btn-secondary" @click="releaseTarget = null">{{ tc('common.cancel') }}</button>
          <button type="button" class="ca-btn-primary" :disabled="saving" @click="confirmRelease">{{ tc('cad.releaseDevice') }}</button>
        </div>
      </div>
    </ConsoleModal>

    <!-- Revoke license confirm -->
    <ConsoleModal :show="!!revokeTarget" :title="tc('cad.revokeConfirmTitle')" size="sm" @close="revokeTarget = null">
      <div class="text-center">
        <p class="text-sm text-[var(--ca-muted)]">{{ tc('cad.revokeConfirmBody') }}</p>
        <div class="mt-6 flex justify-center gap-3">
          <button type="button" class="ca-btn-secondary" @click="revokeTarget = null">{{ tc('common.cancel') }}</button>
          <button type="button" class="ca-btn-danger !px-4 !py-2.5" :disabled="saving" @click="confirmRevoke">{{ tc('cad.revoke') }}</button>
        </div>
      </div>
    </ConsoleModal>
  </div>
</template>

<style scoped>
@keyframes caShimmerSweep {
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
}

.ca-shimmer {
  background: linear-gradient(
    90deg,
    var(--ca-panel-bg) 0%,
    var(--ca-panel-bg-strong) 50%,
    var(--ca-panel-bg) 100%
  );
  background-size: 200% 100%;
  animation: caShimmerSweep 1.6s ease-in-out infinite;
}

.ca-play-textarea:focus,
.ca-play-textarea:focus-visible {
  outline: none !important;
  outline-offset: 0 !important;
  box-shadow: none !important;
  border-width: 1.5px;
  border-color: var(--ca-brand);
}

@media (prefers-reduced-motion: reduce) {
  .ca-shimmer {
    animation: none;
    background: var(--ca-panel-bg-strong);
  }
}
</style>
