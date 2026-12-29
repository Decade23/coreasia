<script setup lang="ts">
import { cariKebijakanAplikasi } from '~/utils/kebijakan-aplikasi'
import { CONTACT } from '~/utils/constants'

const route = useRoute()
const { locale, setLocale } = useCoreI18n()

const slug = computed(() => String(route.params.aplikasi))
const isEn = computed(() => locale.value === 'en')

const initialPolicy = cariKebijakanAplikasi(slug.value, locale.value)
if (!initialPolicy) {
    throw createError({
        statusCode: 404,
        statusMessage: 'Halaman tidak ditemukan',
        fatal: true,
    })
}

const kebijakan = computed(() => cariKebijakanAplikasi(slug.value, locale.value) ?? initialPolicy)

const teksUi = computed(() =>
    isEn.value
        ? {
              kicker: 'Android App Privacy',
              lencanaOffline: 'No internet permission',
              semuaKebijakan: 'All Android app privacy policies',
              lihatLisensi: 'View third-party OSS licenses',
              kontakLabel: 'Contact',
          }
        : {
              kicker: 'Privasi Aplikasi Android',
              lencanaOffline: 'Tanpa izin internet',
              semuaKebijakan: 'Semua kebijakan privasi aplikasi',
              lihatLisensi: 'Lihat lisensi pihak ketiga',
              kontakLabel: 'Kontak',
          },
)

const tautanLokal = (path: string) => (isEn.value ? { path, query: { lang: 'en' } } : { path })

useCoreSeo({
    title: initialPolicy.judul,
    description: initialPolicy.pembuka,
    path: `/privasi/${slug.value}`,
})

useHead(() => ({
    title: kebijakan.value.judul,
}))
</script>

<template>
    <div>
        <section class="relative overflow-hidden">
            <div class="pointer-events-none absolute inset-0">
                <div
                    class="absolute inset-0 bg-[radial-gradient(800px_300px_at_50%_0%,rgba(251,191,36,0.08),transparent_62%)]"
                />
            </div>

            <div class="ca-container ca-section relative pt-6 pb-8 sm:pt-8">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex flex-wrap items-center gap-2.5">
                        <span class="ca-kicker">{{ teksUi.kicker }}</span>
                        <span class="ca-pill-emerald">{{ teksUi.lencanaOffline }}</span>
                    </div>

                    <div
                        role="group"
                        :aria-label="isEn ? 'Page language' : 'Bahasa halaman'"
                        class="inline-flex items-center rounded-full border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-1 text-xs font-semibold"
                    >
                        <button
                            type="button"
                            :aria-pressed="!isEn"
                            class="rounded-full px-3 py-1.5 transition"
                            :class="
                                !isEn
                                    ? 'bg-[var(--ca-gold-bg)] text-[var(--ca-gold-text)]'
                                    : 'text-[var(--ca-muted)] hover:text-[var(--ca-text)]'
                            "
                            @click="setLocale('id')"
                        >
                            Indonesia
                        </button>
                        <button
                            type="button"
                            :aria-pressed="isEn"
                            class="rounded-full px-3 py-1.5 transition"
                            :class="
                                isEn
                                    ? 'bg-[var(--ca-gold-bg)] text-[var(--ca-gold-text)]'
                                    : 'text-[var(--ca-muted)] hover:text-[var(--ca-text)]'
                            "
                            @click="setLocale('en')"
                        >
                            English
                        </button>
                    </div>
                </div>

                <h1 class="mt-5 font-display text-3xl font-bold text-[var(--ca-text)] sm:text-5xl">
                    {{ kebijakan.judul }}
                </h1>
                <p class="ca-copy mt-4 max-w-3xl">
                    {{ kebijakan.pembuka }}
                </p>
                <p class="mt-2 font-mono text-xs text-[var(--ca-subtle)]">
                    {{ kebijakan.packageId }}
                </p>
            </div>
        </section>

        <section class="ca-section pt-0">
            <div class="ca-container">
                <article class="ca-card ca-prose max-w-none p-6 sm:p-8 lg:p-10">
                    <div
                        v-for="bagian in kebijakan.bagian"
                        :key="bagian.judul"
                        class="mt-7 first:mt-0"
                    >
                        <h2 class="font-display text-lg font-bold text-[var(--ca-text)] sm:text-xl">
                            {{ bagian.judul }}
                        </h2>
                        <p
                            v-for="paragraf in bagian.isi"
                            :key="paragraf"
                            class="mt-2.5 text-[0.95rem] leading-relaxed text-[var(--ca-muted)] sm:text-base"
                        >
                            {{ paragraf }}
                        </p>
                    </div>
                </article>

                <div
                    class="ca-card-soft mt-6 flex flex-wrap items-center justify-between gap-4 p-5 text-sm"
                >
                    <div class="flex flex-wrap items-center gap-5">
                        <NuxtLink
                            :to="tautanLokal('/privasi')"
                            class="inline-flex items-center gap-1.5 font-semibold text-[var(--ca-muted)] transition hover:text-[var(--ca-text)]"
                        >
                            <Icon name="lucide:arrow-left" class="h-4 w-4 shrink-0" />
                            <span>{{ teksUi.semuaKebijakan }}</span>
                        </NuxtLink>

                        <NuxtLink
                            v-if="kebijakan.tautanLisensi"
                            :to="tautanLokal(kebijakan.tautanLisensi)"
                            class="ca-link-accent inline-flex items-center gap-1.5 font-semibold"
                        >
                            <Icon name="lucide:scale" class="h-4 w-4 shrink-0" />
                            <span>{{ teksUi.lihatLisensi }}</span>
                        </NuxtLink>
                    </div>

                    <div class="text-[var(--ca-muted)]">
                        <span>{{ teksUi.kontakLabel }}: </span>
                        <a :href="`mailto:${CONTACT.email}`" class="ca-link-accent font-semibold">
                            {{ CONTACT.email }}
                        </a>
                    </div>
                </div>
            </div>
        </section>
    </div>
</template>
