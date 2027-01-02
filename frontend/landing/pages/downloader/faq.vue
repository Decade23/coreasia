<script setup lang="ts">
import { CAD_LINKS, CONTACT } from '~/utils/constants'

interface FaqItem {
  q: string
  a: string
}
interface FaqCategory {
  id: string
  label: string
  items: FaqItem[]
}

const { t, localePath } = useCoreI18n()
const { useReveal } = useScrollReveal()
const heroSection = useReveal('fadeUp')

useCoreSeo({
  title: () => t('legal.downloaderFaq.title') as string,
  description: () => t('legal.downloaderFaq.description') as string,
  path: CAD_LINKS.faq,
})

const categories = computed<FaqCategory[]>(
  () => (t('legal.downloaderFaq.categories') as FaqCategory[]) || [],
)

const activeCategory = ref<string>('all')
const openQuestions = ref<Record<string, boolean>>({})

const visibleCategories = computed(() =>
  activeCategory.value === 'all'
    ? categories.value
    : categories.value.filter(c => c.id === activeCategory.value),
)

const toggleQuestion = (key: string) => {
  openQuestions.value[key] = !openQuestions.value[key]
}

// FAQPage structured data for Google rich snippets.
const faqJsonLd = computed(() => {
  const mainEntity = categories.value.flatMap(cat =>
    cat.items.map(item => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  )
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity,
  }).replace(/</g, '\\u003c')
})

useHead(() => ({
  script: [
    {
      key: 'cad-faq-ld',
      type: 'application/ld+json',
      innerHTML: faqJsonLd.value,
    },
  ],
}))
</script>

<template>
  <div>
    <section class="relative overflow-hidden">
      <div class="pointer-events-none absolute inset-0">
        <div
          class="absolute inset-0 bg-[radial-gradient(840px_320px_at_50%_0%,rgba(251,191,36,0.12),transparent_62%)]"
        />
      </div>

      <div ref="heroSection" class="ca-container relative ca-section pt-6 sm:pt-8 pb-8">
        <NuxtLink :to="localePath(CAD_LINKS.product)" class="inline-flex min-h-11 items-center gap-1.5 py-2 text-xs font-medium text-[var(--ca-subtle)] hover:text-[var(--ca-text)]">
          <Icon name="lucide:arrow-left" class="h-3.5 w-3.5" aria-hidden="true" />
          CoreAsia Download Manager
        </NuxtLink>
        <div class="mt-4">
          <span class="ca-kicker">{{ t('legal.downloaderFaq.kicker') }}</span>
        </div>
        <h1 class="mt-4 font-display text-4xl font-bold text-[var(--ca-text)] sm:text-5xl">
          {{ t('legal.downloaderFaq.title') }}
        </h1>
        <p class="ca-copy mt-4 max-w-3xl">
          {{ t('legal.downloaderFaq.subtitle') }}
        </p>

        <!-- Category filter pills -->
        <div class="mt-6 flex flex-wrap gap-2" role="group" :aria-label="String(t('legal.downloaderFaq.kicker'))">
          <button
            type="button"
            :aria-pressed="activeCategory === 'all'"
            class="inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-xs font-semibold transition"
            :class="activeCategory === 'all'
              ? 'border-[color:var(--ca-gold-border)] bg-[var(--ca-panel-bg-strong)] text-[var(--ca-text)]'
              : 'border-[color:var(--ca-border)] text-[var(--ca-muted)] hover:text-[var(--ca-text)]'"
            @click="activeCategory = 'all'"
          >
            {{ t('legal.downloaderFaq.allCategories') }}
          </button>
          <button
            v-for="cat in categories"
            :key="cat.id"
            type="button"
            :aria-pressed="activeCategory === cat.id"
            class="inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-xs font-semibold transition"
            :class="activeCategory === cat.id
              ? 'border-[color:var(--ca-gold-border)] bg-[var(--ca-panel-bg-strong)] text-[var(--ca-text)]'
              : 'border-[color:var(--ca-border)] text-[var(--ca-muted)] hover:text-[var(--ca-text)]'"
            @click="activeCategory = cat.id"
          >
            {{ cat.label }}
          </button>
        </div>
      </div>
    </section>

    <section class="ca-section pt-0">
      <div class="ca-container space-y-8">
        <div v-for="cat in visibleCategories" :key="cat.id" class="space-y-3">
          <h2 class="font-display text-xl font-bold text-[var(--ca-text)]">
            {{ cat.label }}
          </h2>
          <div class="space-y-3">
            <article
              v-for="(item, idx) in cat.items"
              :key="`${cat.id}-${idx}`"
              class="ca-card overflow-hidden p-0"
            >
              <button
                type="button"
                class="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                :aria-expanded="Boolean(openQuestions[`${cat.id}-${idx}`])"
                @click="toggleQuestion(`${cat.id}-${idx}`)"
              >
                <span class="text-sm font-semibold text-[var(--ca-text)] sm:text-base">{{ item.q }}</span>
                <Icon
                  name="lucide:chevron-down"
                  aria-hidden="true"
                  class="h-4 w-4 shrink-0 text-[var(--ca-muted)] transition-transform duration-200 motion-reduce:transition-none"
                  :class="openQuestions[`${cat.id}-${idx}`] ? 'rotate-180' : ''"
                />
              </button>
              <div
                v-show="openQuestions[`${cat.id}-${idx}`]"
                class="border-t border-[color:var(--ca-border)] px-5 py-4 text-sm leading-relaxed text-[var(--ca-muted)]"
              >
                {{ item.a }}
              </div>
            </article>
          </div>
        </div>

        <!-- Support CTA -->
        <div class="ca-card p-6 sm:p-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 class="font-display text-xl font-bold text-[var(--ca-text)]">
              {{ t('legal.downloaderFaq.stillNeedHelpTitle') }}
            </h2>
            <p class="mt-1 text-sm text-[var(--ca-muted)]">
              {{ t('legal.downloaderFaq.stillNeedHelpDesc') }}
            </p>
          </div>
          <div class="flex flex-wrap gap-3">
            <a :href="`mailto:${CONTACT.email}`" class="ca-btn-primary">
              {{ t('legal.downloaderFaq.contactCta') }}
            </a>
            <NuxtLink :to="localePath(CAD_LINKS.recover)" class="ca-btn-secondary">
              {{ t('legal.downloaderFaq.recoverCta') }}
            </NuxtLink>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
