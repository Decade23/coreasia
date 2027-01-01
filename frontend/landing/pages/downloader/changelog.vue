<script setup lang="ts">
import { CAD_CHANGELOG, type CadPlatformTag } from '~/utils/cadChangelog'
import { CAD_LINKS } from '~/utils/constants'
import { resolvePrimaryDownload } from '~/utils/cadCheckout'

const { t, locale, localePath } = useCoreI18n()
const route = useRoute()
const os = useOS()
const { useReveal } = useScrollReveal()
const heroSection = useReveal('fadeUp')

useCoreSeo({
  title: () => t('legal.downloaderChangelog.title') as string,
  description: () => t('legal.downloaderChangelog.description') as string,
  path: CAD_LINKS.changelog,
})

const lang = computed<'id' | 'en'>(() => (locale.value === 'en' ? 'en' : 'id'))
const checkoutQuery = computed(
  () => route.query as Record<string, string | null | undefined | Array<string | null | undefined>>,
)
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

const primaryOsLabel = computed(() => {
  if (primaryDl.value.os === 'android') return 'Google Play'
  if (primaryDl.value.os === 'windows') return 'Windows'
  return 'macOS'
})

const anchorId = (version: string) => `v${version.replace(/\./g, '-')}`

const platformClass = (tag: CadPlatformTag) => {
  if (tag === 'macOS') return 'ca-pill-emerald'
  if (tag === 'Windows') return 'ca-pill-gold'
  if (tag === 'Android') return 'ca-pill-info'
  return 'border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg-strong)] text-[var(--ca-muted)]'
}
</script>

<template>
  <div>
    <section class="relative overflow-hidden">
      <div class="pointer-events-none absolute inset-0">
        <div
          class="absolute inset-0 bg-[radial-gradient(840px_320px_at_50%_0%,rgba(14,165,233,0.12),transparent_62%)]"
        />
      </div>

      <div ref="heroSection" class="ca-container relative ca-section pt-6 sm:pt-8 pb-8">
        <NuxtLink :to="localePath(CAD_LINKS.product)" class="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ca-subtle)] hover:text-[var(--ca-text)]">
          <Icon name="lucide:arrow-left" class="h-3.5 w-3.5" />
          CoreAsia Download Manager
        </NuxtLink>
        <div class="mt-4">
          <span class="ca-kicker">{{ t('legal.downloaderChangelog.kicker') }}</span>
        </div>
        <h1 class="mt-4 font-display text-4xl font-bold text-[var(--ca-text)] sm:text-5xl">
          {{ t('legal.downloaderChangelog.title') }}
        </h1>
        <p class="ca-copy mt-4 max-w-3xl">
          {{ t('legal.downloaderChangelog.subtitle') }}
        </p>

        <div class="mt-6 flex flex-wrap items-center gap-3">
          <a
            :href="primaryDl.url"
            :target="primaryDl.os === 'android' ? '_blank' : undefined"
            :rel="primaryDl.os === 'android' ? 'noopener noreferrer' : undefined"
            class="ca-btn-primary"
          >
            {{ t('legal.downloaderChangelog.downloadCta') }} ({{ primaryOsLabel }})
            <Icon
              :name="primaryDl.os === 'android' ? 'lucide:external-link' : 'lucide:arrow-down-to-line'"
              class="h-4 w-4"
            />
          </a>
          <NuxtLink :to="localePath(CAD_LINKS.faq)" class="ca-btn-secondary">
            {{ t('legal.downloaderChangelog.faqCta') }}
          </NuxtLink>
        </div>
      </div>
    </section>

    <section class="ca-section pt-0">
      <div class="ca-container space-y-5">
        <p class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] px-4 py-3 text-xs text-[var(--ca-muted)]">
          {{ t('legal.downloaderChangelog.cadenceNote') }}
        </p>

        <article
          v-for="entry in CAD_CHANGELOG"
          :id="anchorId(entry.version)"
          :key="entry.version"
          class="ca-card scroll-mt-24 p-6"
        >
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-3">
              <a
                :href="`#${anchorId(entry.version)}`"
                class="font-display text-2xl font-bold text-[var(--ca-text)] hover:text-[var(--ca-gold)]"
              >
                v{{ entry.version }}
              </a>
              <span class="text-xs font-medium text-[var(--ca-subtle)]">{{ entry.date }}</span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <span
                v-for="tag in entry.platforms"
                :key="tag"
                class="rounded-full px-2.5 py-0.5 text-[0.68rem] font-bold uppercase tracking-wider"
                :class="platformClass(tag)"
              >
                {{ tag }}
              </span>
            </div>
          </div>

          <p class="mt-3 text-sm font-medium text-[var(--ca-text)]">
            {{ entry.summary[lang] }}
          </p>
          <ul class="mt-3 space-y-2">
            <li
              v-for="bullet in entry.highlights[lang]"
              :key="bullet"
              class="flex items-start gap-2 text-sm leading-relaxed text-[var(--ca-muted)]"
            >
              <Icon name="lucide:check" class="mt-1 h-3.5 w-3.5 shrink-0 ca-tone-gold" />
              <span>{{ bullet }}</span>
            </li>
          </ul>
        </article>
      </div>
    </section>
  </div>
</template>
