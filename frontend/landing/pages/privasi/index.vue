<script setup lang="ts">
import { daftarKebijakanAplikasi } from '~/utils/kebijakan-aplikasi'
import { CONTACT } from '~/utils/constants'

const { locale, setLocale } = useCoreI18n()

const isEn = computed(() => locale.value === 'en')
const daftar = computed(() => daftarKebijakanAplikasi(locale.value))

const teks = computed(() =>
    isEn.value
        ? {
              kicker: 'Android App Privacy',
              judul: 'Android app privacy policies',
              deskripsi:
                  'Privacy policies for RapiKontak, BerkasKilat, and CetakKilat by PT Inti Asia Teknologi (CoreAsia). All three run locally on your phone with no internet permission.',
              lencanaOffline: 'No internet permission',
              bacaKebijakan: 'Read privacy policy',
              bacaLisensi: 'Third-party licenses',
              catatanBawah: 'Questions about data handling across CoreAsia Android apps?',
          }
        : {
              kicker: 'Privasi Aplikasi Android',
              judul: 'Kebijakan privasi aplikasi Android',
              deskripsi:
                  'Kebijakan privasi RapiKontak, BerkasKilat, dan CetakKilat buatan PT Inti Asia Teknologi (CoreAsia). Ketiganya bekerja lokal di HP tanpa izin internet.',
              lencanaOffline: 'Tanpa izin internet',
              bacaKebijakan: 'Baca kebijakan privasi',
              bacaLisensi: 'Lisensi pihak ketiga',
              catatanBawah: 'Ada pertanyaan seputar privasi aplikasi Android CoreAsia?',
          },
)

const tautanLokal = (path: string) => (isEn.value ? { path, query: { lang: 'en' } } : { path })

useCoreSeo({
    title: teks.value.judul,
    description: teks.value.deskripsi,
    path: '/privasi',
})

useHead(() => ({
    title: teks.value.judul,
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
                    <span class="ca-kicker">{{ teks.kicker }}</span>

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
                    {{ teks.judul }}
                </h1>
                <p class="ca-copy mt-4 max-w-3xl">
                    {{ teks.deskripsi }}
                </p>
            </div>
        </section>

        <section class="ca-section pt-0">
            <div class="ca-container">
                <div class="grid gap-5 md:grid-cols-3">
                    <article
                        v-for="item in daftar"
                        :key="item.slug"
                        class="ca-card flex flex-col justify-between p-6"
                    >
                        <div>
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <h2 class="font-display text-xl font-bold text-[var(--ca-text)]">
                                    {{ item.nama }}
                                </h2>
                                <span class="ca-pill-emerald">{{ teks.lencanaOffline }}</span>
                            </div>

                            <p class="mt-2 font-mono text-xs text-[var(--ca-subtle)]">
                                {{ item.packageId }}
                            </p>

                            <p class="mt-4 text-sm leading-relaxed text-[var(--ca-muted)]">
                                {{ item.ringkasan }}
                            </p>
                        </div>

                        <div class="mt-6 flex flex-wrap items-center gap-4 border-t border-[color:var(--ca-border)] pt-4 text-sm font-semibold">
                            <NuxtLink
                                :to="tautanLokal(`/privasi/${item.slug}`)"
                                class="ca-link-accent inline-flex items-center gap-1.5"
                            >
                                <span>{{ teks.bacaKebijakan }}</span>
                                <Icon name="lucide:arrow-right" class="h-4 w-4 shrink-0" />
                            </NuxtLink>

                            <NuxtLink
                                v-if="item.tautanLisensi"
                                :to="tautanLokal(item.tautanLisensi)"
                                class="inline-flex items-center gap-1.5 text-[var(--ca-muted)] transition hover:text-[var(--ca-text)]"
                            >
                                <Icon name="lucide:scale" class="h-4 w-4 shrink-0" />
                                <span>{{ teks.bacaLisensi }}</span>
                            </NuxtLink>
                        </div>
                    </article>
                </div>

                <div class="ca-card-soft mt-8 flex flex-wrap items-center justify-between gap-4 p-5 text-sm text-[var(--ca-muted)]">
                    <p>{{ teks.catatanBawah }}</p>
                    <a :href="`mailto:${CONTACT.email}`" class="ca-link-accent font-semibold">
                        {{ CONTACT.email }}
                    </a>
                </div>
            </div>
        </section>
    </div>
</template>
