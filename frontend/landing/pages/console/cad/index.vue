<script setup lang="ts">
import { normalizePlatformBreakdown } from '~/utils/cadCheckout'

definePageMeta({ layout: 'console', middleware: 'console' })

const { tc } = useConsoleI18n()
const { can } = usePermissions()
const cad = useCadConsole()
const { licenses, devices, summary, loading, saving } = cad

type Tab = 'analytics' | 'licenses' | 'devices'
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

// Filter produk untuk tab Lisensi ('' = semua). Label produk hardcoded — nama produk,
// bukan teks yang diterjemahkan.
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

const loadTab = async (t: Tab) => {
  tab.value = t
  if (t === 'analytics') await cad.fetchAnalytics()
  else if (t === 'licenses') await cad.fetchLicenses(productFilter.value)
  else await cad.fetchDevices(devicePlatformFilter.value)
}

onMounted(() => loadTab('analytics'))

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
const fmtDate = (s: string | null) => (s ? new Date(s).toLocaleDateString('id-ID') : '-')
const shortHash = (h: string) => (h ? h.slice(0, 12) + '…' : '-')
const statusClass = (s: string) =>
  s === 'active'
    ? 'bg-emerald-500/10 text-emerald-400'
    : s === 'revoked'
      ? 'bg-rose-500/10 text-rose-400'
      : 'bg-amber-500/10 text-amber-400'
// Baris lama tanpa field product dianggap "cad".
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
watch(licenses, () => { licPage.value = 1 })  // reset ke hal.1 saat data refresh
watch(devices, () => { devPage.value = 1 })

const tabs: { key: Tab; label: string; icon: string; perm: string }[] = [
  { key: 'analytics', label: tc('cad.tabAnalytics'), icon: 'lucide:bar-chart-3', perm: 'cad:analytics:view' },
  { key: 'licenses', label: tc('cad.tabLicenses'), icon: 'lucide:key-round', perm: 'cad:licenses:list' },
  { key: 'devices', label: tc('cad.tabDevices'), icon: 'lucide:monitor-smartphone', perm: 'cad:devices:list' },
]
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
    <div class="flex flex-wrap gap-2">
      <button
        v-for="t in tabs"
        :key="t.key"
        v-show="can(t.perm)"
        type="button"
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
          <p class="mt-2 text-2xl font-bold text-[var(--ca-text)]">{{ summary?.total_licenses ?? 0 }}</p>
        </div>
        <div class="ca-card p-5">
          <p class="text-xs uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.activeLicenses') }}</p>
          <p class="mt-2 text-2xl font-bold text-[var(--ca-text)]">{{ summary?.active_licenses ?? 0 }}</p>
        </div>
        <div class="ca-card p-5">
          <p class="text-xs uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.unsoldPool') }}</p>
          <p
            class="mt-2 text-2xl font-bold"
            :class="(summary?.unsold_pool ?? 0) < 20 ? 'text-amber-400' : 'text-[var(--ca-text)]'"
          >{{ summary?.unsold_pool ?? 0 }}</p>
          <p v-if="(summary?.unsold_pool ?? 0) < 20" class="mt-1 text-[0.7rem] font-medium text-amber-400">
            {{ tc('cad.unsoldPoolLow') }}
          </p>
        </div>
        <div class="ca-card p-5">
          <p class="text-xs uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.totalDevices') }}</p>
          <p class="mt-2 text-2xl font-bold text-[var(--ca-text)]">{{ summary?.total_devices ?? 0 }}</p>
        </div>
        <div class="ca-card p-5">
          <p class="text-xs uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.activeDevices') }}</p>
          <p class="mt-2 text-2xl font-bold text-[var(--ca-text)]">{{ summary?.active_devices ?? 0 }}</p>
        </div>
        <div class="ca-card p-5">
          <p class="text-xs uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.conversionRate') }}</p>
          <p class="mt-2 text-2xl font-bold text-emerald-400">
            {{ fmtPct(summary?.trial_cohorts?.conversion_rate_pct) }}
          </p>
          <p class="mt-1 text-[0.7rem] text-[var(--ca-subtle)]">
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
              <p class="mt-1 text-xl font-bold text-[var(--ca-text)]">{{ summary?.engagement?.dau ?? 0 }}</p>
            </div>
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.wauLabel') }}</p>
              <p class="mt-1 text-xl font-bold text-[var(--ca-text)]">{{ summary?.engagement?.wau ?? 0 }}</p>
            </div>
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] uppercase tracking-wide text-[var(--ca-subtle)]">{{ tc('cad.mauLabel') }}</p>
              <p class="mt-1 text-xl font-bold text-[var(--ca-text)]">{{ summary?.engagement?.mau ?? 0 }}</p>
            </div>
          </div>
          <div class="mt-3 grid grid-cols-3 gap-3 text-xs">
            <div class="rounded-lg bg-[var(--ca-panel-bg-strong)] px-3 py-2">
              <span class="block text-[var(--ca-subtle)]">{{ tc('cad.stickinessLabel') }}</span>
              <span class="mt-0.5 block font-semibold text-[var(--ca-text)]">{{ fmtPct(summary?.engagement?.stickiness_pct) }}</span>
            </div>
            <div class="rounded-lg bg-[var(--ca-panel-bg-strong)] px-3 py-2">
              <span class="block text-[var(--ca-subtle)]">{{ tc('cad.installs7dLabel') }}</span>
              <span class="mt-0.5 block font-semibold text-[var(--ca-text)]">{{ summary?.engagement?.installs_7d ?? 0 }}</span>
            </div>
            <div class="rounded-lg bg-[var(--ca-panel-bg-strong)] px-3 py-2">
              <span class="block text-[var(--ca-subtle)]">{{ tc('cad.installs30dLabel') }}</span>
              <span class="mt-0.5 block font-semibold text-[var(--ca-text)]">{{ summary?.engagement?.installs_30d ?? 0 }}</span>
            </div>
          </div>
        </div>

        <div class="ca-card p-5">
          <h3 class="mb-4 text-sm font-semibold text-[var(--ca-text)]">{{ tc('cad.trialCohortsTitle') }}</h3>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] text-[var(--ca-subtle)]">{{ tc('cad.activeTrialsLabel') }}</p>
              <p class="mt-1 text-xl font-bold text-amber-400">{{ summary?.trial_cohorts?.active_trials ?? 0 }}</p>
            </div>
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] text-[var(--ca-subtle)]">{{ tc('cad.expiredUnconvertedLabel') }}</p>
              <p class="mt-1 text-xl font-bold text-rose-400">{{ summary?.trial_cohorts?.expired_unconverted ?? 0 }}</p>
            </div>
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] text-[var(--ca-subtle)]">{{ tc('cad.convertedPaidLabel') }}</p>
              <p class="mt-1 text-xl font-bold text-emerald-400">{{ summary?.trial_cohorts?.converted_paid_30d ?? 0 }}</p>
            </div>
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] text-[var(--ca-subtle)]">{{ tc('cad.trialExpiredHitLabel') }}</p>
              <p class="mt-1 text-xl font-bold text-[var(--ca-text)]">{{ summary?.trial_cohorts?.trial_expired_30d ?? 0 }}</p>
            </div>
          </div>
          <div class="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div class="flex items-center justify-between rounded-lg bg-[var(--ca-panel-bg-strong)] px-3 py-2">
              <span class="text-[var(--ca-subtle)]">{{ tc('cad.paywallToBuyLabel') }}</span>
              <span class="font-semibold text-[var(--ca-text)]">{{ fmtPct(summary?.trial_cohorts?.paywall_to_buy_pct) }}</span>
            </div>
            <div class="flex items-center justify-between rounded-lg bg-[var(--ca-panel-bg-strong)] px-3 py-2">
              <span class="text-[var(--ca-subtle)]">{{ tc('cad.buyToActivateLabel') }}</span>
              <span class="font-semibold text-[var(--ca-text)]">{{ fmtPct(summary?.trial_cohorts?.buy_to_activate_pct) }}</span>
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
              <span class="font-mono">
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
              <p class="mt-1 text-xl font-bold text-[var(--ca-text)]">{{ summary?.download_health?.started_30d ?? 0 }}</p>
            </div>
            <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3">
              <p class="text-[0.7rem] text-[var(--ca-subtle)]">{{ tc('cad.downloadsCompletedLabel') }}</p>
              <p class="mt-1 text-xl font-bold text-emerald-400">{{ summary?.download_health?.completed_30d ?? 0 }}</p>
            </div>
          </div>
          <div class="mt-3">
            <div class="flex justify-between text-xs text-[var(--ca-muted)]">
              <span>{{ tc('cad.downloadSuccessLabel') }}</span>
              <span class="font-mono font-semibold text-[var(--ca-text)]">{{ fmtPct(summary?.download_health?.success_rate_pct) }}</span>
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
              <span class="font-semibold text-[var(--ca-text)]">{{ summary?.download_health?.updates_30d ?? 0 }}</span>
            </div>
            <div class="flex items-center justify-between rounded-lg bg-[var(--ca-panel-bg-strong)] px-3 py-2">
              <span class="text-[var(--ca-subtle)]">{{ tc('cad.crashesLabel') }}</span>
              <span
                class="font-semibold"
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
                  ? 'bg-[var(--ca-accent)] text-slate-950'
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
              <span class="font-mono">{{ row.date }}</span><span>{{ row.count }}</span>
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
              <span class="truncate pr-2 font-mono">{{ row.label }}</span><span>{{ row.count }}</span>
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
              <span>{{ row.label }}</span><span>{{ row.count }}</span>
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
              <span>{{ row.label }}</span><span>{{ row.count }}</span>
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
              <span>{{ row.label }}</span><span>{{ row.count }}</span>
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
              <span>{{ row.label }}</span><span>{{ row.count }}</span>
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
              <span>{{ row.label }}</span><span>{{ row.count }}</span>
            </div>
            <div class="mt-1 h-2 rounded-full bg-[var(--ca-panel-bg-strong)]">
              <div class="h-2 rounded-full bg-[var(--ca-accent)]" :style="{ width: barWidth(row.count, summary?.by_country || []) + '%' }" />
            </div>
          </div>
        </div>
      </div>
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
      <div v-if="loading" class="p-6 text-sm text-[var(--ca-muted)]">…</div>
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
                <div class="truncate font-mono" :title="l.order_ref || ''">{{ l.order_ref || '-' }}</div>
                <div v-if="l.notes" class="truncate text-[0.7rem] text-[var(--ca-subtle)]" :title="l.notes">{{ l.notes }}</div>
              </td>
              <td class="px-3 py-2 text-[var(--ca-muted)]">{{ l.tier }}</td>
              <td class="px-3 py-2 text-[var(--ca-muted)]">{{ l.platform || '-' }}</td>
              <td class="px-3 py-2">
                <span class="rounded-full px-2 py-0.5 text-xs font-semibold" :class="statusClass(l.status)">{{ l.status }}</span>
              </td>
              <td class="px-3 py-2 text-[var(--ca-muted)]">{{ l.device_count }} / {{ l.device_limit }}</td>
              <td class="px-3 py-2 text-[var(--ca-muted)]">{{ fmtDate(l.created_at) }}</td>
              <td class="px-3 py-2 text-[var(--ca-muted)]">{{ fmtDate(l.last_transfer_at ?? null) }}</td>
              <td class="px-3 py-2">
                <div class="flex items-center justify-end gap-1.5">
                  <button v-if="can('cad:licenses:copy')" type="button" class="ca-header-btn !h-8 !min-w-8" :title="tc('cad.copy')" @click="cad.copyKey(l.id)">
                    <Icon name="lucide:copy" class="h-3.5 w-3.5" />
                  </button>
                  <button v-if="can('cad:licenses:update') && l.status === 'active'" type="button" class="ca-header-btn !h-8 !min-w-8 text-amber-400" :title="tc('cad.revoke')" :disabled="saving" @click="revokeTarget = l.id">
                    <Icon name="lucide:ban" class="h-3.5 w-3.5" />
                  </button>
                  <button v-if="can('cad:licenses:update') && l.status !== 'active'" type="button" class="ca-header-btn !h-8 !min-w-8" :title="tc('cad.activate')" :disabled="saving" @click="cad.setStatus(l.id, 'active')">
                    <Icon name="lucide:check-circle" class="h-3.5 w-3.5" />
                  </button>
                  <button v-if="can('cad:licenses:delete')" type="button" class="ca-header-btn !h-8 !min-w-8 text-rose-400" :title="tc('cad.delete')" @click="deleteTarget = l.id">
                    <Icon name="lucide:trash-2" class="h-3.5 w-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="licenses.length" class="flex items-center justify-between border-t border-[color:var(--ca-border)] px-3 py-2 text-xs text-[var(--ca-muted)]">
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
      <div v-if="loading" class="p-6 text-sm text-[var(--ca-muted)]">…</div>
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
              <td class="px-3 py-2 text-[var(--ca-muted)]">{{ fmtDate(d.last_seen) }}</td>
              <td class="px-3 py-2">
                <div class="flex items-center justify-end gap-1.5">
                  <button v-if="can('cad:devices:manage') && !d.revoked" type="button" class="ca-header-btn !h-8 !min-w-8 text-amber-400" :title="tc('cad.releaseDevice')" :disabled="saving" @click="releaseTarget = d.id">
                    <Icon name="lucide:unplug" class="h-3.5 w-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="devices.length" class="flex items-center justify-between border-t border-[color:var(--ca-border)] px-3 py-2 text-xs text-[var(--ca-muted)]">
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
          class="w-full rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3 font-mono text-xs text-[var(--ca-text)]"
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
              class="w-full rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] px-3 py-2 text-sm text-[var(--ca-text)]"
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
              class="w-full rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] px-3 py-2 text-sm text-[var(--ca-text)]"
            >
          </div>
          <label class="flex items-center gap-2 text-sm text-[var(--ca-muted)]">
            <input v-model="genSendEmail" type="checkbox" class="h-4 w-4 rounded border-[color:var(--ca-border)]">
            {{ tc('cad.generateSendEmail') }}
          </label>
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
              <button type="button" class="ca-header-btn !h-8 !min-w-8" :title="tc('cad.copy')" @click="copyText(k)">
                <Icon name="lucide:copy" class="h-3.5 w-3.5" />
              </button>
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
