<script setup lang="ts">
import { CAD_LINKS, MERCHANT } from '~/utils/constants'
import { buildCheckoutUrl, sanitizeCheckoutToken } from '~/utils/cadCheckout'

const { t, locale, localePath } = useCoreI18n()
const route = useRoute()
const config = useRuntimeConfig()

useCoreSeo({
  title: () => t('legal.downloaderCheckout.title') as string,
  description: () => t('legal.downloaderCheckout.description') as string,
  path: CAD_LINKS.checkout,
  noindex: true,
})

const midtransEnabled = computed(() => Boolean(config.public.cadMidtransEnabled))
const isFinished = computed(() => route.query.status === 'finish')

const gumroadFallbackUrl = computed(() =>
  buildCheckoutUrl(
    MERCHANT.buyUrl,
    `checkout-fallback-${locale.value}`,
    route.query as Record<string, string | null | undefined | Array<string | null | undefined>>,
  ),
)

const email = ref('')
const fullName = ref('')
const submitting = ref(false)
const errorMessage = ref('')

const submitCheckout = async () => {
  errorMessage.value = ''
  const trimmedEmail = email.value.trim()
  if (!trimmedEmail || !trimmedEmail.includes('@')) {
    errorMessage.value = t('legal.downloaderCheckout.errorFallback') as string
    return
  }

  submitting.value = true
  try {
    const rawRef = Array.isArray(route.query.ref) ? route.query.ref[0] : route.query.ref
    const apiBase = String(config.public.gatewayPublicUrl || '').replace(/\/+$/, '')
    const res = await $fetch<{ data?: { checkout_url?: string } }>(
      `${apiBase}/cad/checkout/midtrans`,
      {
        method: 'POST',
        body: {
          email: trimmedEmail,
          name: fullName.value.trim(),
          ref: sanitizeCheckoutToken(typeof rawRef === 'string' ? rawRef : `fallback-${locale.value}`),
        },
      },
    )
    const redirectUrl = res?.data?.checkout_url
    if (redirectUrl && /^https:\/\//i.test(redirectUrl)) {
      window.location.href = redirectUrl
      return
    }
    errorMessage.value = t('legal.downloaderCheckout.errorFallback') as string
  } catch {
    errorMessage.value = t('legal.downloaderCheckout.errorFallback') as string
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div>
    <section class="ca-container ca-section pt-8 sm:pt-12">
      <div class="mx-auto max-w-xl">
        <NuxtLink :to="localePath(CAD_LINKS.product)" class="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ca-subtle)] hover:text-[var(--ca-text)]">
          <Icon name="lucide:arrow-left" class="h-3.5 w-3.5" />
          CoreAsia Download Manager
        </NuxtLink>

        <div class="mt-4">
          <span class="ca-kicker">{{ t('legal.downloaderCheckout.kicker') }}</span>
        </div>
        <h1 class="mt-4 font-display text-3xl font-bold text-[var(--ca-text)] sm:text-4xl">
          {{ t('legal.downloaderCheckout.title') }}
        </h1>
        <p class="ca-copy mt-3">
          {{ t('legal.downloaderCheckout.subtitle') }}
        </p>

        <div
          v-if="isFinished"
          class="mt-6 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300"
        >
          {{ t('legal.downloaderCheckout.finishBanner') }}
        </div>

        <!-- Dormant state: point directly to primary checkout -->
        <div v-if="!midtransEnabled" class="ca-card mt-6 p-6">
          <h2 class="font-display text-lg font-bold text-[var(--ca-text)]">
            {{ t('legal.downloaderCheckout.dormantTitle') }}
          </h2>
          <p class="mt-2 text-sm text-[var(--ca-muted)]">
            {{ t('legal.downloaderCheckout.dormantDesc') }}
          </p>
          <a
            :href="gumroadFallbackUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="ca-btn-primary mt-5 inline-flex"
          >
            {{ t('legal.downloaderCheckout.dormantCta') }}
          </a>
        </div>

        <!-- Active Midtrans failover checkout -->
        <form v-else class="ca-card mt-6 space-y-4 p-6" @submit.prevent="submitCheckout">
          <div>
            <label for="cad-checkout-email" class="mb-1.5 block text-xs font-semibold text-[var(--ca-subtle)]">
              {{ t('legal.downloaderCheckout.emailLabel') }}
            </label>
            <input
              id="cad-checkout-email"
              v-model="email"
              type="email"
              required
              autocomplete="email"
              :placeholder="t('legal.downloaderCheckout.emailPlaceholder') as string"
              class="w-full rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] px-3.5 py-2.5 text-sm text-[var(--ca-text)] outline-none focus:border-[color:var(--ca-gold-border)]"
            >
          </div>
          <div>
            <label for="cad-checkout-name" class="mb-1.5 block text-xs font-semibold text-[var(--ca-subtle)]">
              {{ t('legal.downloaderCheckout.nameLabel') }}
            </label>
            <input
              id="cad-checkout-name"
              v-model="fullName"
              type="text"
              maxlength="120"
              autocomplete="name"
              :placeholder="t('legal.downloaderCheckout.namePlaceholder') as string"
              class="w-full rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] px-3.5 py-2.5 text-sm text-[var(--ca-text)] outline-none focus:border-[color:var(--ca-gold-border)]"
            >
          </div>

          <p v-if="errorMessage" class="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
            {{ errorMessage }}
          </p>

          <button type="submit" class="ca-btn-primary w-full" :disabled="submitting">
            {{ submitting ? t('legal.downloaderCheckout.processing') : t('legal.downloaderCheckout.payButton') }}
          </button>

          <p class="text-center text-xs text-[var(--ca-subtle)]">
            <a :href="gumroadFallbackUrl" target="_blank" rel="noopener noreferrer" class="ca-link-accent">
              {{ t('legal.downloaderCheckout.dormantCta') }}
            </a>
          </p>
        </form>
      </div>
    </section>
  </div>
</template>
