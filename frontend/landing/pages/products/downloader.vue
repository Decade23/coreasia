<script setup lang="ts">
import { COMPANY, LINKS, MERCHANT, CAD_LINKS, DOWNLOADS, CAD_CHECKOUT_ID, CAD_ANDROID_PRICING } from '~/utils/constants'
import { stringifyJsonLd } from '~/utils/public-seo'
import {
  buildCadmGatewayHref,
  buildCheckoutUrl,
  isIdrCheckoutEnabled,
  resolveAndroidCheckout,
  resolveOtherDownloads,
  resolvePrimaryDownload,
  type CadDownloadOs,
} from '~/utils/cadCheckout'

const { t, locale, localePath } = useCoreI18n()
const route = useRoute()
const config = useRuntimeConfig()
const analytics = useAnalytics()

const checkoutQuery = computed(
  () => route.query as Record<string, string | null | undefined | Array<string | null | undefined>>,
)

// Unduhan otomatis sesuai OS pengunjung (Android/Windows/macOS); ketiganya selalu tersedia.
const os = useOS()
const primaryDl = computed(() =>
  resolvePrimaryDownload(
    os.value,
    {
      mac: t('solutions.downloader.hero.ctaMac') as string,
      win: t('solutions.downloader.hero.ctaWin') as string,
      android: t('solutions.downloader.hero.ctaAndroid') as string,
      androidPlay: t('solutions.downloader.hero.ctaPlayStore') as string,
    },
    checkoutQuery.value,
    locale.value,
  ),
)
const otherDls = computed(() => resolveOtherDownloads(os.value, checkoutQuery.value, locale.value))

const detectedPlatformOs = computed<CadDownloadOs>(() =>
  os.value === 'android' ? 'android' : os.value === 'windows' ? 'windows' : 'macos',
)

// Panduan Direct APK tetap tertutup secara bawaan agar Google Play menjadi aksi utama yang bersih;
// baru terbuka ketika pengguna mengeklik tautan/panduan Direct APK secara eksplisit.
const showApkGuide = ref(false)
const showcaseTheme = ref<'dark' | 'light'>('dark')
const prefersReducedMotion = ref(false)

if (import.meta.client) {
  let motionMediaQuery: MediaQueryList | null = null
  const handleReducedMotionChange = (event: MediaQueryListEvent) => {
    prefersReducedMotion.value = event.matches
  }
  onMounted(() => {
    motionMediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    prefersReducedMotion.value = motionMediaQuery.matches
    motionMediaQuery.addEventListener('change', handleReducedMotionChange)
  })
  onBeforeUnmount(() => {
    motionMediaQuery?.removeEventListener('change', handleReducedMotionChange)
  })
}

const DEMO_VIDEO_URL = computed(() =>
  locale.value === 'en'
    ? 'https://assets.coreasia.id/media/cadm-demo-en-16x9.mp4'
    : 'https://assets.coreasia.id/media/cadm-sinema-97-suara-16x9.mp4',
)
const DEMO_POSTER_URL = computed(() =>
  locale.value === 'en'
    ? 'https://assets.coreasia.id/media/cadm-demo-en-poster-16x9.jpg'
    : 'https://assets.coreasia.id/media/cadm-sinema-97-sampul-16x9.jpg',
)

const pageTitle = computed(() => t('solutions.downloader.title') as string)
const pageDescription = computed(() => t('solutions.downloader.description') as string)
const pageUrl = computed(() =>
  locale.value === 'en'
    ? 'https://coreasia.id/products/downloader?lang=en'
    : 'https://coreasia.id/products/downloader',
)

useCoreSeo({
  title: () => pageTitle.value,
  description: () => pageDescription.value,
  path: '/products/downloader',
})

useSchemaOrg([
  defineWebPage({
    name: 'CoreAsia Download Manager (CADM)',
    description: () => pageDescription.value,
  }),
])

const mayarBaseUrl = computed(() => String(config.public.cadMayarBuyUrl || '').trim())
const gumroadBuyHref = computed(() =>
  buildCheckoutUrl(MERCHANT.buyUrl, `landing-${locale.value}`, checkoutQuery.value),
)
const mayarBuyHref = computed(() =>
  buildCheckoutUrl(mayarBaseUrl.value, 'landing-id-mayar', checkoutQuery.value),
)
const androidCheckout = computed(() =>
  resolveAndroidCheckout(
    locale.value,
    {
      mayarUrl: String(config.public.cadAndroidMayarBuyUrl || ''),
      gumroadUrl: String(config.public.cadAndroidGumroadBuyUrl || ''),
    },
    checkoutQuery.value,
  ),
)

// Separate Offer schema entries for Desktop ($29 USD) and standalone Android ($12 USD) licenses.
const softwareJsonLd = computed(() =>
  stringifyJsonLd({
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'CoreAsia Download Manager (CADM)',
    alternateName: 'CADM',
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'macOS (Apple Silicon), Windows 10/11, Android 8.0+',
    description: pageDescription.value,
    url: pageUrl.value,
    provider: {
      '@type': 'Organization',
      '@id': `${COMPANY.url}/#identity`,
      name: COMPANY.name,
      url: COMPANY.url,
    },
    offers: [
      {
        '@type': 'Offer',
        name: 'Desktop License (1 Mac + 1 Windows)',
        priceCurrency: 'USD',
        price: String(CAD_CHECKOUT_ID.globalPriceUsd),
        availability: 'https://schema.org/InStock',
        url: MERCHANT.buyUrl,
      },
      {
        '@type': 'Offer',
        name: 'Android License (1 Android Device)',
        priceCurrency: 'USD',
        price: String(CAD_ANDROID_PRICING.globalPriceUsd),
        availability: 'https://schema.org/InStock',
        url: androidCheckout.value.gumroadHref || DOWNLOADS.androidPlayStore,
      },
    ],
  }),
)

useHead(() => ({
  script: [
    {
      key: 'cad-software-ld',
      type: 'application/ld+json',
      innerHTML: softwareJsonLd.value,
    },
  ],
}))

const { useReveal, revealRef } = useScrollReveal()

const heroText = useReveal('slideLeft')
const heroAside = useReveal('slideRight', 150)
const pricingHeader = useReveal('fadeUp')
const ctaSection = useReveal('scaleUp')

const heroChips = computed(
  () => (t('solutions.downloader.hero.chips') as string[]) || [],
)
const workflowAsideItems = computed(() => {
  const items = ((t('solutions.downloader.workflowAside.items') as Array<Record<string, string>>) || []).map(
    (x) => ({ ...x }),
  )
  if (os.value === 'windows' && items[0]) {
    items[0].description = t('solutions.downloader.workflowAside.installWinDesc') as string
  } else if (os.value === 'android') {
    if (items[0]) {
      items[0].description = t('solutions.downloader.workflowAside.installAndroidDesc') as string
    }
    if (items[1]) {
      items[1].title = t('solutions.downloader.workflowAside.step2AndroidTitle') as string
      items[1].description = t('solutions.downloader.workflowAside.step2AndroidDesc') as string
    }
  }
  return items
})
const features = computed(
  () => (t('solutions.downloader.features.items') as Array<Record<string, string>>) || [],
)
const workflowSteps = computed(() => {
  const items = ((t('solutions.downloader.workflow.steps') as Array<Record<string, string>>) || []).map(
    (x) => ({ ...x }),
  )
  if (os.value === 'windows' && items[0]) {
    items[0].description = t('solutions.downloader.workflow.installWinDesc') as string
  } else if (os.value === 'android') {
    if (items[0]) {
      items[0].description = t('solutions.downloader.workflow.installAndroidDesc') as string
    }
    if (items[1]) {
      items[1].title = t('solutions.downloader.workflow.step2AndroidTitle') as string
      items[1].description = t('solutions.downloader.workflow.step2AndroidDesc') as string
    }
  }
  return items
})

interface PlatformCardItem {
  os: CadDownloadOs
  title: string
  specs: string
  description: string
  icon: string
  badge: string
  ctaLabel: string
  playStoreCta?: string
  available: boolean
}

const platforms = computed(() => {
  const raw = (t('solutions.downloader.platforms.items') as PlatformCardItem[]) || []
  const detected = detectedPlatformOs.value
  // Seluruh 3 platform selalu tampil; platform pengunjung diposisikan di depan agar mudah dijangkau.
  return [...raw].sort((a, b) => (a.os === detected ? -1 : b.os === detected ? 1 : 0))
})

function platformDownloadUrl(targetOs: CadDownloadOs): string {
  if (targetOs === 'android') {
    return buildCadmGatewayHref('android', checkoutQuery.value, { locale: locale.value })
  }
  if (targetOs === 'windows') {
    return buildCadmGatewayHref('windows', checkoutQuery.value, { locale: locale.value })
  }
  return buildCadmGatewayHref('mac', checkoutQuery.value, { locale: locale.value })
}

const directApkDownloadUrl = computed(() =>
  buildCadmGatewayHref('android', checkoutQuery.value, { locale: locale.value, directApk: true }),
)

interface ApkGuideStep {
  title: string
  body: string
}
const apkGuideSteps = computed(
  () => (t('solutions.downloader.directApkGuide.steps') as ApkGuideStep[]) || [],
)

interface PricingPlanItem {
  name: string
  action: 'download' | 'buy_desktop' | 'buy_android'
  price: string
  description: string
  features: string[]
  cta: string
  popular?: boolean
  android?: boolean
}

const pricingPlans = computed(
  () => (t('solutions.downloader.pricing.plans') as PricingPlanItem[]) || [],
)
const idrCheckoutCopy = computed(
  () => (t('solutions.downloader.pricing.idrCheckout') as Record<string, string> | undefined) || null,
)
const androidIdrCheckoutCopy = computed(
  () => (t('solutions.downloader.pricing.androidIdrCheckout') as Record<string, string> | undefined) || null,
)
const androidStandbyCopy = computed(
  () => (t('solutions.downloader.pricing.androidStandby') as Record<string, string> | undefined) || null,
)
const showIdrCheckout = computed(
  () => Boolean(idrCheckoutCopy.value) && isIdrCheckoutEnabled(locale.value, mayarBaseUrl.value),
)
const showAndroidIdrPrice = computed(
  () =>
    locale.value === 'id'
    && Boolean(androidIdrCheckoutCopy.value)
    && (androidCheckout.value.showMayarIdr || !androidCheckout.value.gumroadHref),
)

function trackDownload(placement: string, targetOs: string, url: string) {
  analytics.trackCTAClick(`cad_download_${placement}`, url, {
    product: 'cad',
    target_os: targetOs,
    locale: locale.value,
  })
}

function trackCheckout(sku: 'desktop' | 'android', channel: 'gumroad_usd' | 'mayar_idr', url: string) {
  analytics.trackCTAClick(`cad_${sku}_buy_${channel}`, url, {
    product: sku === 'android' ? 'cad_android' : 'cad',
    channel,
    locale: locale.value,
  })
}

const privacyPoints = computed(
  () => (t('solutions.downloader.privacy.items') as Array<Record<string, string>>) || [],
)
const relatedItems = computed(
  () => (t('solutions.downloader.related.items') as Array<Record<string, string>>) || [],
)
</script>

<template>
  <div>
    <section class="relative overflow-hidden">
      <div class="pointer-events-none absolute inset-0">
        <div
          class="absolute inset-0 bg-[radial-gradient(980px_420px_at_15%_0%,rgba(251,191,36,0.18),transparent_60%)]"
        />
        <div
          class="absolute inset-0 bg-[radial-gradient(880px_460px_at_95%_10%,rgba(14,165,233,0.14),transparent_64%)]"
        />
      </div>

      <div class="ca-container relative ca-section pt-6 sm:pt-8 lg:py-28">
        <div class="grid gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:items-center">
          <div ref="heroText">
            <span class="ca-kicker">
              <Icon name="lucide:download" class="h-3.5 w-3.5 ca-tone-gold" />
              {{ t('solutions.downloader.kicker') }}
            </span>
            <h1
              class="mt-5 text-balance font-display text-4xl font-bold leading-[1.08] text-[var(--ca-text)] sm:text-5xl lg:text-[3.45rem]"
              v-html="t('solutions.downloader.hero.title')"
            />
            <p class="ca-copy mt-5 max-w-2xl">
              {{ t('solutions.downloader.hero.subtitle') }}
            </p>

            <div class="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                v-if="primaryDl.os === 'android'"
                :href="primaryDl.url"
                target="_blank"
                rel="noopener noreferrer"
                class="ca-btn-primary"
                @click="trackDownload('hero_play_store', 'android_play', primaryDl.url)"
              >
                {{ primaryDl.label }}
                <Icon name="lucide:external-link" class="h-4 w-4" />
              </a>
              <a
                v-else
                :href="primaryDl.url"
                class="ca-btn-primary"
                @click="trackDownload('hero', primaryDl.os, primaryDl.url)"
              >
                {{ primaryDl.label }}
                <span
                  v-if="primaryDl.beta"
                  class="ml-1.5 rounded-full bg-white/25 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide"
                >{{ t('solutions.downloader.hero.winBadge') }}</span>
                <Icon name="lucide:arrow-down-to-line" class="h-4 w-4" />
              </a>
              <a href="#harga" class="ca-btn-secondary">
                {{ t('solutions.downloader.hero.ctaSecondary') }}
              </a>
            </div>
            <p
              v-if="primaryDl.os === 'macos'"
              class="mt-2.5 text-xs font-medium text-[var(--ca-subtle)]"
            >
              {{ t('solutions.downloader.hero.macArchNote') }}
            </p>
            <p class="mt-3 text-sm text-[var(--ca-subtle)]">
              {{ t('solutions.downloader.hero.alsoOther') }}
              <template v-if="primaryDl.os === 'android'">
                <a
                  :href="primaryDl.directApkUrl || directApkDownloadUrl"
                  class="font-semibold text-[var(--ca-text)] underline decoration-dotted underline-offset-4 hover:text-[var(--ca-gold)]"
                  @click="showApkGuide = true; trackDownload('hero_direct_apk', 'android_apk', primaryDl.directApkUrl || directApkDownloadUrl)"
                >{{ t('solutions.downloader.hero.directApkLabel') }}</a>
                <span class="mx-1.5 text-[var(--ca-subtle)]">·</span>
              </template>
              <template v-for="(item, idx) in otherDls" :key="item.os">
                <span v-if="idx > 0" class="mx-1.5 text-[var(--ca-subtle)]">·</span>
                <a
                  :href="item.url"
                  :target="item.os === 'android' ? '_blank' : undefined"
                  :rel="item.os === 'android' ? 'noopener noreferrer' : undefined"
                  class="font-semibold text-[var(--ca-text)] underline decoration-dotted underline-offset-4 hover:text-[var(--ca-gold)]"
                  @click="trackDownload('hero_other', item.os, item.url)"
                >{{ item.label }}<template v-if="item.beta"> ({{ t('solutions.downloader.hero.winBadge') }})</template><template v-else-if="item.os === 'android'"> ({{ t('solutions.downloader.hero.androidBadge') }})</template><template v-else-if="item.os === 'macos'"> ({{ t('solutions.downloader.hero.macArchNote') }})</template></a>
              </template>
              <template v-if="primaryDl.os !== 'android'">
                <span class="mx-1.5 text-[var(--ca-subtle)]">·</span>
                <a
                  :href="directApkDownloadUrl"
                  class="font-semibold text-[var(--ca-text)] underline decoration-dotted underline-offset-4 hover:text-[var(--ca-gold)]"
                  @click="showApkGuide = true; trackDownload('hero_other_apk', 'android_apk', directApkDownloadUrl)"
                >{{ t('solutions.downloader.hero.directApkLabel') }}</a>
              </template>
            </p>

            <div class="mt-6 flex flex-wrap gap-2">
              <span v-for="chip in heroChips" :key="chip" class="ca-chip">
                {{ chip }}
              </span>
            </div>
          </div>

          <aside ref="heroAside" class="ca-card p-5 sm:p-6">
            <p class="text-xs uppercase tracking-[0.14em] text-[var(--ca-subtle)]">
              {{ t('solutions.downloader.workflowAside.label') }}
            </p>
            <h2 class="mt-2 text-xl font-display font-bold text-[var(--ca-text)]">
              {{ t('solutions.downloader.workflowAside.title') }}
            </h2>

            <div class="mt-5 space-y-3">
              <article
                v-for="item in workflowAsideItems"
                :key="item.title"
                class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-4"
              >
                <h3 class="text-sm font-semibold text-[var(--ca-text)] sm:text-base">
                  {{ item.title }}
                </h3>
                <p class="mt-2 text-sm text-[var(--ca-muted)]">
                  {{ item.description }}
                </p>
              </article>
            </div>
          </aside>
        </div>
      </div>
    </section>

    <!-- Pratinjau Aplikasi Berjalan Normal (Dark & Light) -->
    <section id="pratinjau" class="ca-section pt-0">
      <div class="ca-container">
        <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span class="ca-kicker">{{ t('solutions.downloader.showcase.label') }}</span>
            <h2 class="ca-title mt-4">{{ t('solutions.downloader.showcase.title') }}</h2>
            <p class="ca-copy mt-3 max-w-2xl">
              {{ t('solutions.downloader.showcase.subtitle') }}
            </p>
          </div>
          <div
            class="inline-flex rounded-full border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-1"
            role="group"
            :aria-label="t('solutions.downloader.showcase.label') as string"
          >
            <button
              type="button"
              :aria-pressed="showcaseTheme === 'dark'"
              class="inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2.5 text-xs font-semibold transition motion-reduce:transition-none"
              :class="showcaseTheme === 'dark'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-[var(--ca-muted)] hover:text-[var(--ca-text)]'"
              @click="showcaseTheme = 'dark'"
            >
              {{ t('solutions.downloader.showcase.darkLabel') }}
            </button>
            <button
              type="button"
              :aria-pressed="showcaseTheme === 'light'"
              class="inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2.5 text-xs font-semibold transition motion-reduce:transition-none"
              :class="showcaseTheme === 'light'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-[var(--ca-muted)] hover:text-[var(--ca-text)]'"
              @click="showcaseTheme = 'light'"
            >
              {{ t('solutions.downloader.showcase.lightLabel') }}
            </button>
          </div>
        </div>

        <div class="ca-card overflow-hidden p-2 sm:p-3">
          <video
            :key="DEMO_VIDEO_URL"
            :src="DEMO_VIDEO_URL"
            :poster="DEMO_POSTER_URL"
            width="1280"
            height="720"
            controls
            playsinline
            :preload="prefersReducedMotion ? 'none' : 'metadata'"
            :aria-label="t('solutions.downloader.showcase.videoAriaLabel') as string"
            aria-details="cadm-video-walkthrough"
            class="aspect-video block w-full rounded-xl border border-[color:var(--ca-border)] bg-slate-950 object-cover"
          />
          <details
            id="cadm-video-walkthrough"
            class="mt-2 rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] px-4 py-2.5 text-xs text-[var(--ca-muted)]"
          >
            <summary class="cursor-pointer select-none font-semibold text-[var(--ca-text)]">
              {{ t('solutions.downloader.showcase.videoSummaryLabel') }}
            </summary>
            <p class="mt-2 leading-relaxed">
              {{ t('solutions.downloader.showcase.videoSummaryBody') }}
            </p>
          </details>
        </div>

        <div class="ca-card mt-5 overflow-hidden p-2 sm:p-3">
          <img
            :src="showcaseTheme === 'dark' ? '/images/cadm/cadm-desktop-dark.webp' : '/images/cadm/cadm-desktop-light.webp'"
            :alt="t('solutions.downloader.showcase.alt') as string"
            width="1280"
            height="780"
            loading="lazy"
            decoding="async"
            class="block w-full rounded-xl border border-[color:var(--ca-border)]"
          >
        </div>
      </div>
    </section>

    <section id="fitur" class="ca-section pt-0">
      <div class="ca-container">
        <div class="mb-8">
          <span class="ca-kicker">{{ t('solutions.downloader.features.label') }}</span>
          <h2 class="ca-title mt-4">{{ t('solutions.downloader.features.title') }}</h2>
          <p class="ca-copy mt-3 max-w-3xl">
            {{ t('solutions.downloader.features.subtitle') }}
          </p>
        </div>

        <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <article
            v-for="(feature, index) in features"
            :key="feature.title"
            :ref="revealRef('fadeUp', index * 80)"
            class="ca-card-soft p-5"
          >
            <div
              class="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg-strong)]"
            >
              <Icon :name="feature.icon" class="h-5 w-5 ca-tone-gold" />
            </div>
            <h3 class="mt-4 text-lg font-display font-semibold text-[var(--ca-text)]">
              {{ feature.title }}
            </h3>
            <p class="mt-2 text-sm leading-relaxed text-[var(--ca-muted)]">
              {{ feature.description }}
            </p>
          </article>
        </div>
      </div>
    </section>

    <!-- Cara Pakai: langkah demi langkah (visual) -->
    <section id="cara-pakai" class="ca-section pt-0">
      <div class="ca-container">
        <div class="mb-8 text-center">
          <span class="ca-kicker">{{ t('solutions.downloader.workflow.label') }}</span>
          <h2 class="ca-title mt-4">{{ t('solutions.downloader.workflow.title') }}</h2>
          <p class="ca-copy mx-auto mt-3 max-w-2xl">
            {{ t('solutions.downloader.workflow.subtitle') }}
          </p>
        </div>

        <!-- selalu 1 baris; di layar sempit horizontal-scroll (kartu tak menyusut) -->
        <div class="flex gap-5 overflow-x-auto pb-3 snap-x [scrollbar-width:thin]">
          <!-- Langkah 1 (OS-aware: Android Direct APK vs Windows Setup Wizard vs macOS Applications) -->
          <article :ref="revealRef('fadeUp', 0)" class="ca-card overflow-hidden p-0 shrink-0 grow basis-[260px] snap-start">
            <div class="border-b border-[color:var(--ca-border)]">
              <svg
                v-if="os === 'android'"
                aria-hidden="true"
                focusable="false"
                viewBox="0 0 320 200"
                class="block w-full"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect width="320" height="200" fill="#F6F3EC" />
                <rect x="88" y="16" width="144" height="168" rx="22" fill="#14213D" />
                <rect x="96" y="26" width="128" height="148" rx="14" fill="#ffffff" />
                <rect x="138" y="32" width="44" height="4" rx="2" fill="#E4DECF" />
                <rect x="138" y="50" width="44" height="44" rx="12" fill="#F59E0B" />
                <path d="M160 61v20m0 0l-7.5-7.5m7.5 7.5l7.5-7.5" stroke="#14213D" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" />
                <text x="160" y="112" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="9.5" font-weight="800" fill="#14213D">Google Play</text>
                <text x="160" y="126" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="8" fill="#5B5848">Android 8.0+ · Pro &amp; APK</text>
                <rect x="116" y="140" width="88" height="22" rx="11" fill="#F4B431" />
                <text x="160" y="154" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="9.5" font-weight="800" fill="#14213D">Install</text>
              </svg>
              <svg
                v-else-if="os === 'windows'"
                aria-hidden="true"
                focusable="false"
                viewBox="0 0 320 200"
                class="block w-full"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect width="320" height="200" fill="#F6F3EC" />
                <rect x="38" y="26" width="244" height="148" rx="12" fill="#ffffff" stroke="#E4DECF" />
                <path d="M38 38a12 12 0 0 1 12-12h220a12 12 0 0 1 12 12v14H38z" fill="#14213D" />
                <text x="54" y="42" font-family="ui-sans-serif,system-ui,sans-serif" font-size="9.5" font-weight="700" fill="#ffffff">CoreAsia Setup (.exe)</text>
                <rect x="60" y="72" width="44" height="44" rx="11" fill="#F59E0B" />
                <path d="M82 83v20m0 0l-7.5-7.5m7.5 7.5l7.5-7.5" stroke="#14213D" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" />
                <text x="118" y="88" font-family="ui-sans-serif,system-ui,sans-serif" font-size="10.5" font-weight="800" fill="#14213D">Install for current user</text>
                <text x="118" y="104" font-family="ui-sans-serif,system-ui,sans-serif" font-size="8.5" fill="#5B5848">Windows 10 / 11 · No admin required</text>
                <rect x="60" y="128" width="200" height="7" rx="3.5" fill="#ECE7DC" />
                <rect x="60" y="128" width="144" height="7" rx="3.5" fill="#F59E0B" />
                <rect x="192" y="145" width="68" height="20" rx="10" fill="#F4B431" />
                <text x="226" y="158" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="9.5" font-weight="800" fill="#14213D">Install</text>
              </svg>
              <svg
                v-else
                aria-hidden="true"
                focusable="false"
                viewBox="0 0 320 200"
                class="block w-full"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect width="320" height="200" fill="#F6F3EC" />
                <rect x="52" y="66" width="64" height="64" rx="16" fill="#F59E0B" />
                <path d="M84 82v30m0 0l-11-11m11 11l11-11" stroke="#14213D" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
                <text x="84" y="150" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="11" font-weight="700" fill="#14213D">CoreAsia</text>
                <path d="M132 100h46" stroke="#C9BFA6" stroke-width="3" stroke-dasharray="1 7" stroke-linecap="round" />
                <path d="M174 92l11 8-11 8" stroke="#C9BFA6" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round" />
                <rect x="204" y="84" width="78" height="52" rx="10" fill="#B9CDF0" />
                <path d="M204 94a10 10 0 0 1 10-10h16l7 8h35a10 10 0 0 1 10 10v2h-78z" fill="#9DB8E8" />
                <text x="243" y="158" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="10" font-weight="600" fill="#14213D">Applications</text>
              </svg>
            </div>
            <div class="p-5">
              <span class="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg-strong)] text-sm font-bold ca-tone-gold">1</span>
              <h3 class="mt-3 text-base font-display font-semibold text-[var(--ca-text)]">{{ workflowSteps[0]?.title }}</h3>
              <p class="mt-2 text-sm leading-relaxed text-[var(--ca-muted)]">
                {{ workflowSteps[0]?.description }}
              </p>
            </div>
          </article>

          <!-- Langkah 2: Pasang extension browser / Share Sheet Android -->
          <article :ref="revealRef('fadeUp', 100)" class="ca-card overflow-hidden p-0 shrink-0 grow basis-[260px] snap-start">
            <div class="border-b border-[color:var(--ca-border)]">
              <svg aria-hidden="true" focusable="false" viewBox="0 0 320 200" class="block w-full" xmlns="http://www.w3.org/2000/svg">
                <rect width="320" height="200" fill="#F6F3EC" />
                <rect x="30" y="30" width="260" height="140" rx="12" fill="#ffffff" stroke="#E4DECF" />
                <path d="M30 42a12 12 0 0 1 12-12h236a12 12 0 0 1 12 12v14H30z" fill="#F1EEE7" />
                <circle cx="46" cy="43" r="3" fill="#E2553B" /><circle cx="57" cy="43" r="3" fill="#F2B23B" /><circle cx="68" cy="43" r="3" fill="#3FB665" />
                <rect x="86" y="37" width="120" height="12" rx="6" fill="#E7E2D6" />
                <rect x="222" y="36" width="20" height="14" rx="4" fill="#ffffff" stroke="#E4DECF" />
                <path d="M226 39h12v8h-12zm0 4h4v4h4v-4h4" stroke="#C9BFA6" stroke-width="1.4" fill="none" stroke-linejoin="round" />
                <rect x="250" y="34" width="28" height="18" rx="6" fill="#F4B431" stroke="#E1962A" />
                <path d="M259 39h10v3h-4v3h-3v-3h-3z" fill="#14213D" />
                <circle cx="263.5" cy="46.5" r="2.4" fill="#14213D" />
                <rect x="50" y="74" width="130" height="80" rx="10" fill="#FBF6EC" stroke="#EFE6D2" />
                <path d="M115 96a14 14 0 0 1 14 14v6h-12a8 8 0 0 0-8 8v6h-6a14 14 0 0 1-14-14h6a6 6 0 0 0 6-6v-4a14 14 0 0 1 14-14z" fill="#F59E0B" />
                <circle cx="115" cy="100" r="7" fill="#F4B431" stroke="#E1962A" />
                <rect x="196" y="82" width="78" height="64" rx="10" fill="#14213D" />
                <text x="235" y="104" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="9.5" font-weight="700" fill="#F4B431">Chrome · Edge</text>
                <text x="235" y="118" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="9.5" font-weight="700" fill="#ffffff">&amp; Firefox</text>
                <rect x="210" y="128" width="50" height="10" rx="5" fill="#F4B431" />
              </svg>
            </div>
            <div class="p-5">
              <span class="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg-strong)] text-sm font-bold ca-tone-gold">2</span>
              <h3 class="mt-3 text-base font-display font-semibold text-[var(--ca-text)]">{{ workflowSteps[1]?.title }}</h3>
              <p class="mt-2 text-sm leading-relaxed text-[var(--ca-muted)]">
                {{ workflowSteps[1]?.description }}
              </p>
            </div>
          </article>

          <!-- Langkah 3: Klik di browser -->
          <article :ref="revealRef('fadeUp', 200)" class="ca-card overflow-hidden p-0 shrink-0 grow basis-[260px] snap-start">
            <div class="border-b border-[color:var(--ca-border)]">
              <svg aria-hidden="true" focusable="false" viewBox="0 0 320 200" class="block w-full" xmlns="http://www.w3.org/2000/svg">
                <rect width="320" height="200" fill="#EEF1F5" />
                <rect x="22" y="28" width="276" height="146" rx="12" fill="#ffffff" stroke="#DDE3EC" />
                <path d="M22 40a12 12 0 0 1 12-12h252a12 12 0 0 1 12 12v12H22z" fill="#F5F7FA" />
                <circle cx="38" cy="40" r="3" fill="#E2553B" /><circle cx="49" cy="40" r="3" fill="#F2B23B" /><circle cx="60" cy="40" r="3" fill="#3FB665" />
                <rect x="78" y="34" width="150" height="12" rx="6" fill="#E7ECF3" />
                <rect x="42" y="66" width="196" height="96" rx="8" fill="#14213D" />
                <circle cx="140" cy="114" r="19" fill="#ffffff" fill-opacity="0.16" />
                <path d="M134 105l15 9-15 9z" fill="#ffffff" />
                <rect x="186" y="60" width="96" height="26" rx="13" fill="#F4B431" stroke="#E1962A" />
                <path d="M201 67v8m0 0l-3.5-3.5m3.5 3.5l3.5-3.5" stroke="#14213D" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
                <text x="247" y="76" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="10.5" font-weight="800" fill="#14213D">CA Download</text>
              </svg>
            </div>
            <div class="p-5">
              <span class="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg-strong)] text-sm font-bold ca-tone-gold">3</span>
              <h3 class="mt-3 text-base font-display font-semibold text-[var(--ca-text)]">{{ workflowSteps[2]?.title }}</h3>
              <p class="mt-2 text-sm leading-relaxed text-[var(--ca-muted)]">
                {{ workflowSteps[2]?.description }}
              </p>
            </div>
          </article>

          <!-- Langkah 4: Pilih kualitas & unduh -->
          <article :ref="revealRef('fadeUp', 300)" class="ca-card overflow-hidden p-0 shrink-0 grow basis-[260px] snap-start">
            <div class="border-b border-[color:var(--ca-border)]">
              <svg aria-hidden="true" focusable="false" viewBox="0 0 320 200" class="block w-full" xmlns="http://www.w3.org/2000/svg">
                <rect width="320" height="200" fill="#F6F3EC" />
                <rect x="44" y="20" width="232" height="160" rx="16" fill="#ffffff" stroke="#E4DECF" />
                <path d="M68 44v9m0 0l-4-4m4 4l4-4" stroke="#F59E0B" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
                <text x="80" y="50" font-family="ui-sans-serif,system-ui,sans-serif" font-size="11" font-weight="800" fill="#14213D">Download with CoreAsia</text>
                <text x="64" y="73" font-family="ui-sans-serif,system-ui,sans-serif" font-size="7.5" font-weight="700" letter-spacing="0.6" fill="#8A8674">FILE NAME</text>
                <rect x="64" y="79" width="192" height="20" rx="7" fill="#F1EEE7" stroke="#E4DECF" />
                <text x="74" y="92.5" font-family="ui-sans-serif,system-ui,sans-serif" font-size="9" fill="#5B5848">video.mp4</text>
                <text x="64" y="118" font-family="ui-sans-serif,system-ui,sans-serif" font-size="7.5" font-weight="700" letter-spacing="0.6" fill="#8A8674">QUALITY</text>
                <rect x="64" y="124" width="192" height="20" rx="7" fill="#ffffff" stroke="#E4DECF" />
                <text x="74" y="137.5" font-family="ui-sans-serif,system-ui,sans-serif" font-size="9" fill="#14213D">Best available</text>
                <path d="M240 132l4 4 4-4" stroke="#8A8674" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" />
                <rect x="64" y="156" width="192" height="22" rx="11" fill="#F4B431" />
                <text x="160" y="170.5" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="10" font-weight="800" fill="#14213D">Download</text>
              </svg>
            </div>
            <div class="p-5">
              <span class="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg-strong)] text-sm font-bold ca-tone-gold">4</span>
              <h3 class="mt-3 text-base font-display font-semibold text-[var(--ca-text)]">{{ workflowSteps[3]?.title }}</h3>
              <p class="mt-2 text-sm leading-relaxed text-[var(--ca-muted)]">
                {{ workflowSteps[3]?.description }}
              </p>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- 3 Platform Cards (macOS, Windows, Android 8.0+ Direct APK) + Direct APK Guide -->
    <section id="platform" class="ca-section pt-0">
      <div class="ca-container">
        <div class="mb-8">
          <span class="ca-kicker">{{ t('solutions.downloader.platforms.label') }}</span>
          <h2 class="ca-title mt-4">{{ t('solutions.downloader.platforms.title') }}</h2>
          <p class="ca-copy mt-3 max-w-3xl">
            {{ t('solutions.downloader.platforms.subtitle') }}
          </p>
        </div>

        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <article
            v-for="platform in platforms"
            :key="platform.os"
            class="ca-card flex flex-col p-5 transition"
            :class="platform.os === detectedPlatformOs ? 'ring-2 ring-[color:var(--ca-gold-border)]' : ''"
          >
            <div class="flex items-start justify-between gap-3">
              <div
                class="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)]"
              >
                <Icon :name="platform.icon" class="h-4 w-4 ca-tone-gold" />
              </div>
              <div class="flex flex-wrap items-center justify-end gap-1.5">
                <span
                  v-if="platform.os === detectedPlatformOs"
                  class="ca-pill-gold px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-[0.12em]"
                >
                  {{ t('solutions.downloader.platforms.recommendedBadge') }}
                </span>
                <span
                  class="ca-pill-emerald px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-[0.12em]"
                >
                  {{ platform.badge }}
                </span>
              </div>
            </div>
            <h3 class="mt-4 text-base font-display font-semibold text-[var(--ca-text)]">
              {{ platform.title }}
            </h3>
            <p class="mt-1 text-xs font-medium text-[var(--ca-subtle)]">
              {{ platform.specs }}
            </p>
            <p class="mt-2 flex-1 text-sm leading-relaxed text-[var(--ca-muted)]">
              {{ platform.description }}
            </p>
            <template v-if="platform.os === 'android'">
              <a
                :href="platformDownloadUrl('android')"
                target="_blank"
                rel="noopener noreferrer"
                class="mt-5"
                :class="platform.os === detectedPlatformOs ? 'ca-btn-primary' : 'ca-btn-secondary'"
                @click="trackDownload('platform_card_play_store', 'android_play', platformDownloadUrl('android'))"
              >
                {{ platform.playStoreCta || t('solutions.downloader.hero.ctaPlayStore') }}
                <Icon name="lucide:external-link" class="h-4 w-4" />
              </a>
              <a
                :href="directApkDownloadUrl"
                class="mt-2.5 text-center text-xs font-medium text-[var(--ca-subtle)] underline decoration-dotted underline-offset-4 hover:text-[var(--ca-text)]"
                @click="showApkGuide = true; trackDownload('platform_card_apk', 'android_apk', directApkDownloadUrl)"
              >
                {{ platform.ctaLabel }} ({{ t('solutions.downloader.hero.directApkLabel') }})
              </a>
            </template>
            <a
              v-else
              :href="platformDownloadUrl(platform.os)"
              class="mt-5"
              :class="platform.os === detectedPlatformOs ? 'ca-btn-primary' : 'ca-btn-secondary'"
              @click="trackDownload('platform_card', platform.os, platformDownloadUrl(platform.os))"
            >
              {{ platform.ctaLabel }}
              <Icon name="lucide:arrow-down-to-line" class="h-4 w-4" />
            </a>
          </article>
        </div>

        <!-- Collapsible Direct APK Install Guide -->
        <div id="cara-pasang-apk" class="ca-card mt-6 overflow-hidden p-0">
          <button
            type="button"
            class="flex w-full items-center justify-between gap-4 px-5 py-4 text-left sm:px-6"
            :aria-expanded="showApkGuide"
            @click="showApkGuide = !showApkGuide"
          >
            <div class="flex flex-wrap items-center gap-3">
              <Icon name="lucide:smartphone" class="h-5 w-5 ca-tone-gold shrink-0" />
              <span class="font-display text-base font-semibold text-[var(--ca-text)] sm:text-lg">
                {{ t('solutions.downloader.directApkGuide.title') }}
              </span>
              <span class="ca-pill-emerald px-2.5 py-0.5 text-[0.65rem] font-bold uppercase tracking-[0.1em]">
                {{ t('solutions.downloader.directApkGuide.badge') }}
              </span>
            </div>
            <div class="flex items-center gap-2 text-xs font-semibold text-[var(--ca-muted)]">
              <span class="hidden sm:inline">
                {{ showApkGuide ? t('solutions.downloader.directApkGuide.toggleHide') : t('solutions.downloader.directApkGuide.toggleShow') }}
              </span>
              <Icon
                name="lucide:chevron-down"
                class="h-4 w-4 transition-transform duration-200 motion-reduce:transition-none"
                :class="showApkGuide ? 'rotate-180' : ''"
              />
            </div>
          </button>

          <div
            v-show="showApkGuide"
            class="border-t border-[color:var(--ca-border)] px-5 py-5 sm:px-6 sm:py-6 space-y-5"
          >
            <div>
              <h3 class="text-sm font-semibold text-[var(--ca-text)]">
                {{ t('solutions.downloader.directApkGuide.whyTitle') }}
              </h3>
              <p class="mt-1.5 text-sm leading-relaxed text-[var(--ca-muted)]">
                {{ t('solutions.downloader.directApkGuide.whyBody') }}
              </p>
            </div>

            <ol class="grid gap-3 md:grid-cols-3">
              <li
                v-for="(step, idx) in apkGuideSteps"
                :key="step.title"
                class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-4"
              >
                <span class="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg-strong)] text-xs font-bold ca-tone-gold">
                  {{ idx + 1 }}
                </span>
                <h4 class="mt-2.5 text-sm font-semibold text-[var(--ca-text)]">
                  {{ step.title }}
                </h4>
                <p class="mt-1.5 text-xs leading-relaxed text-[var(--ca-muted)]">
                  {{ step.body }}
                </p>
              </li>
            </ol>

            <div class="flex items-start gap-3 rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-4">
              <Icon name="lucide:shield-check" class="mt-0.5 h-5 w-5 shrink-0 ca-tone-emerald" />
              <div>
                <p class="text-sm font-semibold text-[var(--ca-text)]">
                  {{ t('solutions.downloader.directApkGuide.updaterTitle') }}
                </p>
                <p class="mt-1 text-xs leading-relaxed text-[var(--ca-muted)]">
                  {{ t('solutions.downloader.directApkGuide.updaterBody') }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section id="harga" class="ca-section pt-0">
      <div id="pricing" class="scroll-mt-24" />
      <div class="ca-container">
        <div ref="pricingHeader" class="mb-8 text-center">
          <span class="ca-kicker">{{ t('solutions.downloader.pricing.label') }}</span>
          <h2 class="ca-title mt-4">{{ t('solutions.downloader.pricing.title') }}</h2>
          <p class="ca-copy mx-auto mt-3 max-w-2xl">
            {{ t('solutions.downloader.pricing.subtitle') }}
          </p>
        </div>

        <div class="mx-auto grid max-w-6xl gap-5 lg:grid-cols-3">
          <article
            v-for="(plan, index) in pricingPlans"
            :key="plan.name"
            :ref="revealRef('fadeUp', index * 100)"
            class="ca-card flex flex-col p-6 transition"
            :class="(plan.action === 'buy_android' && os === 'android') || (plan.action === 'buy_desktop' && os !== 'android') ? 'ring-2 ring-[color:var(--ca-gold-border)]' : ''"
          >
            <div v-if="plan.action === 'buy_desktop'" class="mb-3 flex flex-wrap items-center gap-2">
              <span
                class="ca-pill-gold px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-[0.12em]"
              >
                {{ t('solutions.downloader.pricing.popularLabel') }}
              </span>
              <span
                v-if="showIdrCheckout && idrCheckoutCopy"
                class="ca-pill-emerald px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-[0.12em]"
              >
                {{ idrCheckoutCopy.badge }}
              </span>
            </div>
            <div v-else-if="plan.action === 'buy_android'" class="mb-3 flex flex-wrap items-center gap-2">
              <span
                class="ca-pill-gold px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-[0.12em]"
              >
                {{ t('solutions.downloader.pricing.androidLabel') }}
              </span>
              <span
                v-if="showAndroidIdrPrice && androidIdrCheckoutCopy"
                class="ca-pill-emerald px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-[0.12em]"
              >
                {{ androidIdrCheckoutCopy.badge }}
              </span>
            </div>

            <h3 class="text-lg font-display font-bold text-[var(--ca-text)]">
              {{ plan.name }}
            </h3>
            <p class="mt-1 text-3xl font-bold tabular-nums text-[var(--ca-text)]">
              <template v-if="plan.action === 'buy_desktop' && showIdrCheckout && idrCheckoutCopy">
                {{ idrCheckoutCopy.price }}
              </template>
              <template v-else-if="plan.action === 'buy_android' && showAndroidIdrPrice && androidIdrCheckoutCopy">
                {{ androidIdrCheckoutCopy.price }}
              </template>
              <template v-else>
                {{ plan.price }}
              </template>
            </p>
            <p class="mt-2 text-sm text-[var(--ca-muted)]">
              <template v-if="plan.action === 'buy_desktop' && showIdrCheckout && idrCheckoutCopy">
                {{ idrCheckoutCopy.description }}
              </template>
              <template v-else-if="plan.action === 'buy_android' && showAndroidIdrPrice && androidIdrCheckoutCopy">
                {{ androidIdrCheckoutCopy.description }}
              </template>
              <template v-else>
                {{ plan.description }}
              </template>
            </p>

            <ul class="mt-5 flex-1 space-y-2.5">
              <li
                v-for="feature in plan.features"
                :key="feature"
                class="flex items-start gap-2 text-sm text-[var(--ca-muted)]"
              >
                <Icon name="lucide:check" class="mt-0.5 h-3.5 w-3.5 flex-shrink-0 ca-tone-gold" />
                <span>{{ feature }}</span>
              </li>
            </ul>

            <a
              v-if="plan.action === 'download'"
              :href="primaryDl.url"
              :target="primaryDl.os === 'android' ? '_blank' : undefined"
              :rel="primaryDl.os === 'android' ? 'noopener noreferrer' : undefined"
              class="mt-6 ca-btn-secondary"
              @click="trackDownload('pricing', primaryDl.os, primaryDl.url)"
            >
              {{ plan.cta }}
              <Icon
                v-if="primaryDl.os === 'android'"
                name="lucide:external-link"
                class="h-4 w-4"
              />
            </a>
            <template v-else-if="plan.action === 'buy_desktop'">
              <template v-if="showIdrCheckout && idrCheckoutCopy">
                <a
                  :href="mayarBuyHref"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="mt-6 ca-btn-primary"
                  @click="trackCheckout('desktop', 'mayar_idr', mayarBuyHref)"
                >
                  {{ idrCheckoutCopy.ctaPrimary }}
                </a>
                <a
                  :href="gumroadBuyHref"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="mt-3 text-center text-xs font-medium text-[var(--ca-subtle)] underline decoration-dotted underline-offset-4 hover:text-[var(--ca-text)]"
                  @click="trackCheckout('desktop', 'gumroad_usd', gumroadBuyHref)"
                >
                  {{ idrCheckoutCopy.ctaGlobal }}
                </a>
              </template>
              <a
                v-else
                :href="gumroadBuyHref"
                target="_blank"
                rel="noopener noreferrer"
                class="mt-6 ca-btn-primary"
                @click="trackCheckout('desktop', 'gumroad_usd', gumroadBuyHref)"
              >
                {{ plan.cta }}
              </a>
            </template>
            <template v-else-if="plan.action === 'buy_android'">
              <template v-if="androidCheckout.showMayarIdr && androidIdrCheckoutCopy">
                <a
                  :href="androidCheckout.mayarHref"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="mt-6 ca-btn-primary"
                  @click="trackCheckout('android', 'mayar_idr', androidCheckout.mayarHref)"
                >
                  {{ androidIdrCheckoutCopy.ctaPrimary }}
                </a>
                <a
                  v-if="androidCheckout.gumroadHref"
                  :href="androidCheckout.gumroadHref"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="mt-3 text-center text-xs font-medium text-[var(--ca-subtle)] underline decoration-dotted underline-offset-4 hover:text-[var(--ca-text)]"
                  @click="trackCheckout('android', 'gumroad_usd', androidCheckout.gumroadHref)"
                >
                  {{ androidIdrCheckoutCopy.ctaGlobal }}
                </a>
              </template>
              <a
                v-else-if="androidCheckout.gumroadHref"
                :href="androidCheckout.gumroadHref"
                target="_blank"
                rel="noopener noreferrer"
                class="mt-6 ca-btn-primary"
                @click="trackCheckout('android', 'gumroad_usd', androidCheckout.gumroadHref)"
              >
                {{ plan.cta }}
              </a>
              <template v-else>
                <a
                  :href="platformDownloadUrl('android')"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="mt-6"
                  :class="os === 'android' ? 'ca-btn-primary' : 'ca-btn-secondary'"
                  @click="trackDownload('pricing_android_play_store', 'android_play', platformDownloadUrl('android'))"
                >
                  {{ androidStandbyCopy?.cta || plan.cta }}
                  <Icon name="lucide:external-link" class="h-4 w-4" />
                </a>
                <a
                  :href="directApkDownloadUrl"
                  class="mt-2.5 text-center text-xs font-medium text-[var(--ca-subtle)] underline decoration-dotted underline-offset-4 hover:text-[var(--ca-text)]"
                  @click="showApkGuide = true; trackDownload('pricing_android_apk', 'android_apk', directApkDownloadUrl)"
                >
                  {{ androidStandbyCopy?.ctaApk || t('solutions.downloader.hero.directApkLabel') }}
                </a>
                <p v-if="androidStandbyCopy?.note" class="mt-2 text-center text-xs text-[var(--ca-subtle)]">
                  {{ androidStandbyCopy.note }}
                </p>
              </template>
            </template>
          </article>
        </div>

        <p class="mt-5 text-center text-xs text-[var(--ca-subtle)]">
          {{ t('solutions.downloader.pricing.refundNote') }}
        </p>
      </div>
    </section>

    <section class="ca-section pt-0">
      <div class="ca-container">
        <div class="mb-8">
          <span class="ca-kicker">{{ t('solutions.downloader.privacy.label') }}</span>
          <h2 class="ca-title mt-4">{{ t('solutions.downloader.privacy.title') }}</h2>
        </div>

        <div class="grid gap-4 md:grid-cols-3">
          <article
            v-for="(point, index) in privacyPoints"
            :key="point.title"
            :ref="revealRef('fadeUp', index * 100)"
            class="ca-card p-5"
          >
            <div
              class="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg-strong)]"
            >
              <Icon :name="point.icon" class="h-5 w-5 ca-tone-emerald" />
            </div>
            <h3 class="mt-4 text-lg font-display font-semibold text-[var(--ca-text)]">
              {{ point.title }}
            </h3>
            <p class="mt-2 text-sm leading-relaxed text-[var(--ca-muted)]">
              {{ point.description }}
            </p>
          </article>
        </div>
      </div>
    </section>

    <!-- Related Products -->
    <section class="ca-section pt-0">
      <div class="ca-container">
        <h2 class="mb-6 text-center font-display text-xl font-bold text-[var(--ca-text)]">
          {{ t('solutions.downloader.related.title') }}
        </h2>
        <div class="grid gap-4 sm:grid-cols-3">
          <NuxtLink
            v-for="item in relatedItems"
            :key="item.to"
            :to="localePath(item.to)"
            class="ca-card-soft p-5 transition hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          >
            <Icon :name="item.icon" class="mb-2 h-5 w-5 text-[var(--ca-kicker)]" />
            <p class="text-sm font-semibold text-[var(--ca-text)]">{{ item.title }}</p>
            <p class="mt-1 text-xs text-[var(--ca-muted)]">{{ item.description }}</p>
          </NuxtLink>
        </div>
      </div>
    </section>

    <section class="ca-section pt-0">
      <div class="ca-container">
        <div ref="ctaSection" class="ca-card p-6 text-center sm:p-10">
          <h2 class="text-balance font-display text-3xl font-bold text-[var(--ca-text)] sm:text-4xl">
            {{ t('solutions.downloader.cta.title') }}
          </h2>
          <p class="mx-auto mt-3 max-w-2xl text-sm text-[var(--ca-muted)] sm:text-base">
            {{ t('solutions.downloader.cta.subtitle') }}
          </p>
          <div class="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <a
              :href="primaryDl.url"
              :target="primaryDl.os === 'android' ? '_blank' : undefined"
              :rel="primaryDl.os === 'android' ? 'noopener noreferrer' : undefined"
              class="ca-btn-primary"
              @click="trackDownload('footer', primaryDl.os, primaryDl.url)"
            >
              {{ primaryDl.label }}
              <Icon
                :name="primaryDl.os === 'android' ? 'lucide:external-link' : 'lucide:arrow-down-to-line'"
                class="h-4 w-4"
              />
            </a>
            <a :href="LINKS.email" class="ca-btn-secondary">
              {{ t('solutions.downloader.cta.ctaSecondary') }}
            </a>
          </div>
          <div class="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs font-medium text-[var(--ca-muted)]">
            <NuxtLink :to="localePath(CAD_LINKS.faq)" class="ca-link-accent">{{ t('solutions.downloader.cta.faqLabel') }}</NuxtLink>
            <NuxtLink :to="localePath(CAD_LINKS.changelog)" class="ca-link-accent">{{ t('solutions.downloader.cta.changelogLabel') }}</NuxtLink>
            <NuxtLink :to="localePath(CAD_LINKS.recover)" class="ca-link-accent">{{ t('solutions.downloader.cta.recoverLabel') }}</NuxtLink>
          </div>
          <p class="mt-4 text-xs text-[var(--ca-muted)]">
            {{ t('solutions.downloader.cta.termsPrefix') }}
            <NuxtLink :to="localePath(CAD_LINKS.terms)" class="ca-link-accent">{{ t('solutions.downloader.cta.termsLabel') }}</NuxtLink>,
            <NuxtLink :to="localePath(CAD_LINKS.privacy)" class="ca-link-accent">{{ t('solutions.downloader.cta.privacyLabel') }}</NuxtLink>
            <span v-html="t('solutions.downloader.cta.termsAnd')" />
            <NuxtLink :to="localePath(CAD_LINKS.refund)" class="ca-link-accent">{{ t('solutions.downloader.cta.refundLabel') }}</NuxtLink>
            {{ t('solutions.downloader.cta.termsSuffix') }}
          </p>
        </div>
      </div>
    </section>
  </div>
</template>
