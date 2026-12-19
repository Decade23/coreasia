<script setup lang="ts">
import { CASE_STUDIES } from '~/utils/case-studies'
import { useWhatsAppLink } from '~/composables/useWhatsAppLink'

const { buildContextualUrl } = useWhatsAppLink()
const waUrl = computed(() => buildContextualUrl())

const { t, locale } = useCoreI18n()

useCoreSeo({
  title: t('portfolio.title') as string,
  description: t('portfolio.description') as string,
  path: '/portfolio',
})

useSchemaOrg([
  defineWebPage({ name: t('portfolio.heading') as string }),
])

interface PortfolioItem {
  title: string
  category: string
  description: string
  link?: string
  highlights: string[]
  // Fakta yang bisa ditelusuri sumbernya (periode, ukuran tim, tanggal pemeriksaan).
  // Sengaja bukan daftar teknologi: halaman ini tidak menampilkan kolom teknologi.
  meta?: string[]
}

const items = computed(() => (t('portfolio.items') as PortfolioItem[]) || [])
</script>

<template>
  <div>
    <section class="relative overflow-hidden">
      <div class="pointer-events-none absolute inset-0">
        <div class="absolute inset-0 bg-[radial-gradient(900px_400px_at_50%_0%,rgba(16,185,129,0.12),transparent_60%)]" />
      </div>
      <div class="ca-container relative ca-section pt-6 sm:pt-8 text-center lg:py-24">
        <span class="ca-kicker">
          <Icon name="lucide:folder-open" class="h-3.5 w-3.5 ca-tone-gold" />
          {{ t('portfolio.kicker') }}
        </span>
        <h1 class="ca-title mt-5 mx-auto max-w-3xl">{{ t('portfolio.heading') }}</h1>
        <p class="ca-copy mt-4 mx-auto max-w-2xl">{{ t('portfolio.subtitle') }}</p>
      </div>
    </section>

    <section class="ca-section pt-0">
      <div class="ca-container">
        <div class="mb-8 grid gap-5 md:grid-cols-2"><NuxtLink v-for="study in CASE_STUDIES" :key="study.slug" :to="`/portfolio/${study.slug}`" class="ca-card-soft flex flex-col p-7"><span class="text-xs text-[var(--ca-subtle)]">{{ locale === 'en' ? 'CoreAsia product case study (Indonesian)' : 'Studi kasus produk CoreAsia' }}</span><h2 class="mt-3 font-display text-xl font-bold">{{ locale === 'en' ? (study.product === 'LeadKu' ? 'LeadKu: managing a sales team workflow' : 'Pantau: connecting website monitoring data') : study.title }}</h2><p class="mt-3 flex-1 text-sm leading-relaxed text-[var(--ca-muted)]">{{ locale === 'en' ? (study.product === 'LeadKu' ? 'How CoreAsia connects the pipeline, follow-ups, quotations and invoices in its CRM product.' : 'How CoreAsia brings analytics, search data and scheduled reporting into a monitoring workflow.') : study.summary }}</p><span class="mt-5 text-sm font-semibold ca-tone-gold">{{ locale === 'en' ? 'Read the case study in Indonesian' : 'Baca studi kasus' }}</span></NuxtLink></div>
        <div class="space-y-8">
          <article
            v-for="item in items"
            :key="item.title"
            class="ca-card overflow-hidden"
          >
            <div class="p-6 sm:p-8">
              <div class="flex flex-wrap items-center gap-3 mb-4">
                <span class="ca-chip">{{ item.category }}</span>
                <h2 class="text-xl font-display font-bold text-[var(--ca-text)] sm:text-2xl">{{ item.title }}</h2>
              </div>

              <p class="text-sm text-[var(--ca-muted)] leading-relaxed max-w-3xl">{{ item.description }}</p>

              <!-- Highlights -->
              <div class="mt-5 grid gap-2 sm:grid-cols-2">
                <div
                  v-for="highlight in item.highlights"
                  :key="highlight"
                  class="flex items-start gap-2 text-sm text-[var(--ca-text)]"
                >
                  <Icon name="lucide:check-circle-2" class="h-4 w-4 shrink-0 mt-0.5 text-emerald-500" />
                  <span>{{ highlight }}</span>
                </div>
              </div>

              <!-- Fakta yang bisa ditelusuri -->
              <div v-if="item.meta?.length" class="mt-5 flex flex-wrap gap-1.5">
                <span
                  v-for="fact in item.meta"
                  :key="fact"
                  class="rounded-md border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--ca-muted)]"
                >
                  {{ fact }}
                </span>
              </div>

              <!-- Link -->
              <div v-if="item.link" class="mt-5">
                <a
                  :href="item.link"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-1.5 text-sm font-semibold ca-link-accent"
                >
                  {{ t('portfolio.viewProject') }}
                  <Icon name="lucide:external-link" class="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- CTA -->
    <section class="ca-section pt-0">
      <div class="ca-container">
        <div class="ca-card p-6 text-center sm:p-10">
          <h2 class="text-balance font-display text-3xl font-bold text-[var(--ca-text)] sm:text-4xl">
            {{ t('portfolio.cta.title') }}
          </h2>
          <p class="mx-auto mt-3 max-w-2xl text-sm text-[var(--ca-muted)] sm:text-base">
            {{ t('portfolio.cta.subtitle') }}
          </p>
          <div class="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <NuxtLink to="/contact?subject=website" class="ca-btn-primary">
              {{ t('portfolio.cta.button') }}
              <Icon name="lucide:arrow-right" class="h-4 w-4" />
            </NuxtLink>
            <a :href="waUrl" target="_blank" rel="noopener noreferrer" class="ca-btn-secondary">
              <Icon name="lucide:message-circle" class="h-4 w-4" />
              WhatsApp
            </a>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
