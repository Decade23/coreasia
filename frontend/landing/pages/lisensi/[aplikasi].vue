<script setup lang="ts">
import { cariLisensiAplikasi } from '~/utils/lisensi-aplikasi'
import { CONTACT } from '~/utils/constants'

const route = useRoute()
const { locale, setLocale } = useCoreI18n()

const slug = computed(() => String(route.params.aplikasi))
const isEn = computed(() => locale.value === 'en')

const initialData = cariLisensiAplikasi(slug.value, locale.value)
if (!initialData) {
    throw createError({
        statusCode: 404,
        statusMessage: 'Halaman tidak ditemukan',
        fatal: true,
    })
}

const data = computed(() => cariLisensiAplikasi(slug.value, locale.value) ?? initialData)

const label = computed(() =>
    isEn.value
        ? {
              kicker: 'Third-Party Licenses',
              kolomBagian: 'Component',
              kolomVersi: 'Version',
              kolomLisensi: 'License',
              kolomSumber: 'Source',
              kartuModel: 'Segmentation model card (PDF)',
              sha256Label: 'Model SHA-256 checksum',
              bukaTeksResmi: 'Read official license text',
              kolomBerkasUji: 'Test file',
              kolomAtribusi: 'Public domain source',
              sumberNasa: 'Official NASA image archive',
              kembaliPrivasi: 'Privacy policy',
              daftarPrivasi: 'All app privacy policies',
              kontak: 'Questions',
          }
        : {
              kicker: 'Lisensi Pihak Ketiga',
              kolomBagian: 'Bagian',
              kolomVersi: 'Versi',
              kolomLisensi: 'Lisensi',
              kolomSumber: 'Sumber',
              kartuModel: 'Kartu model segmentasi (PDF)',
              sha256Label: 'Checksum SHA-256 model',
              bukaTeksResmi: 'Buka teks lisensi resmi',
              kolomBerkasUji: 'Berkas uji',
              kolomAtribusi: 'Sumber domain publik',
              sumberNasa: 'Arsip foto resmi NASA',
              kembaliPrivasi: 'Kebijakan privasi',
              daftarPrivasi: 'Semua kebijakan privasi',
              kontak: 'Pertanyaan',
          },
)

const tautanLokal = (path: string) => (isEn.value ? { path, query: { lang: 'en' } } : { path })

useCoreSeo({
    title: initialData.judul,
    description: initialData.ringkasan,
    path: `/lisensi/${slug.value}`,
})

useHead(() => ({
    title: data.value.judul,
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
                        <span class="ca-kicker">{{ label.kicker }}</span>
                        <span class="ca-pill-muted">{{ data.diperbarui }}</span>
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
                    {{ data.judul }}
                </h1>
                <p class="ca-copy mt-4 max-w-3xl">
                    {{ data.pembuka }}
                </p>
                <p class="mt-2 font-mono text-xs text-[var(--ca-subtle)]">
                    {{ data.packageId }}
                </p>
            </div>
        </section>

        <section class="ca-section pt-0">
            <div class="ca-container space-y-6">
                <!-- Daftar komponen OSS utama -->
                <article class="ca-card p-6 sm:p-8 lg:p-10">
                    <h2 class="font-display text-xl font-bold text-[var(--ca-text)] sm:text-2xl">
                        {{ data.judulKomponen }}
                    </h2>
                    <p class="mt-2.5 text-sm leading-relaxed text-[var(--ca-muted)] sm:text-base">
                        {{ data.pengantarKomponen }}
                    </p>

                    <!-- Tampilan tabel desktop -->
                    <div class="mt-6 hidden overflow-x-auto rounded-xl border border-[color:var(--ca-border)] md:block">
                        <table class="w-full border-collapse text-left text-sm">
                            <thead class="bg-[var(--ca-panel-bg-strong)] text-xs font-semibold uppercase tracking-wider text-[var(--ca-muted)]">
                                <tr>
                                    <th class="px-4 py-3.5">{{ label.kolomBagian }}</th>
                                    <th class="px-4 py-3.5">{{ label.kolomVersi }}</th>
                                    <th class="px-4 py-3.5">{{ label.kolomLisensi }}</th>
                                    <th class="min-w-[16rem] px-4 py-3.5">{{ label.kolomSumber }}</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-[color:var(--ca-border)]">
                                <tr
                                    v-for="item in data.komponen"
                                    :key="item.nama"
                                    class="align-top transition-colors hover:bg-[var(--ca-panel-bg)]"
                                >
                                    <td class="px-4 py-3.5 font-semibold text-[var(--ca-text)]">
                                        {{ item.nama }}
                                    </td>
                                    <td class="px-4 py-3.5 text-[var(--ca-muted)]">
                                        {{ item.versi }}
                                    </td>
                                    <td class="px-4 py-3.5">
                                        <span class="ca-pill-gold whitespace-nowrap">{{ item.lisensi }}</span>
                                    </td>
                                    <td class="px-4 py-3.5">
                                        <div class="flex flex-col gap-1">
                                            <a
                                                v-for="src in item.sumber"
                                                :key="src.url"
                                                :href="src.url"
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                class="ca-link-accent break-words text-xs font-medium"
                                            >
                                                {{ src.label }}
                                            </a>
                                        </div>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    <!-- Tampilan kartu responsif mobile -->
                    <div class="mt-6 space-y-3 md:hidden">
                        <div
                            v-for="item in data.komponen"
                            :key="item.nama"
                            class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-4"
                        >
                            <div class="flex flex-wrap items-start justify-between gap-2">
                                <h3 class="text-sm font-bold text-[var(--ca-text)]">
                                    {{ item.nama }}
                                </h3>
                                <span class="ca-pill-gold">{{ item.lisensi }}</span>
                            </div>

                            <dl class="mt-3 space-y-2 text-xs">
                                <div>
                                    <dt class="font-semibold uppercase tracking-wider text-[var(--ca-subtle)]">
                                        {{ label.kolomVersi }}
                                    </dt>
                                    <dd class="mt-0.5 text-[var(--ca-muted)]">
                                        {{ item.versi }}
                                    </dd>
                                </div>
                                <div>
                                    <dt class="font-semibold uppercase tracking-wider text-[var(--ca-subtle)]">
                                        {{ label.kolomSumber }}
                                    </dt>
                                    <dd class="mt-0.5 flex flex-col gap-1">
                                        <a
                                            v-for="src in item.sumber"
                                            :key="src.url"
                                            :href="src.url"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            class="ca-link-accent break-words font-medium"
                                        >
                                            {{ src.label }}
                                        </a>
                                    </dd>
                                </div>
                            </dl>
                        </div>
                    </div>
                </article>

                <!-- Verifikasi model dan catatan teknis -->
                <article class="ca-card p-6 sm:p-8 lg:p-10">
                    <h2 class="font-display text-xl font-bold text-[var(--ca-text)] sm:text-2xl">
                        {{ data.judulModelDanTeknis }}
                    </h2>

                    <div class="mt-4 space-y-3 text-sm leading-relaxed text-[var(--ca-muted)] sm:text-base">
                        <p v-for="catatan in data.catatanTeknis" :key="catatan">
                            {{ catatan }}
                        </p>
                    </div>

                    <div class="mt-5 grid gap-4 rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-4 sm:p-5">
                        <div>
                            <p class="text-xs font-semibold uppercase tracking-wider text-[var(--ca-subtle)]">
                                {{ label.sha256Label }}
                            </p>
                            <code class="mt-1 block break-all font-mono text-xs text-[var(--ca-text)] sm:text-sm">
                                {{ data.modelSha256 }}
                            </code>
                        </div>
                        <div>
                            <a
                                :href="data.modelCardUrl"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="ca-link-accent inline-flex items-center gap-1.5 text-sm font-semibold"
                            >
                                <Icon name="lucide:file-text" class="h-4 w-4 shrink-0" />
                                <span>{{ label.kartuModel }}</span>
                            </a>
                        </div>
                    </div>

                    <div class="mt-7 border-t border-[color:var(--ca-border)] pt-6">
                        <h3 class="font-display text-lg font-bold text-[var(--ca-text)]">
                            {{ data.judulSubKomponenPdfium }}
                        </h3>
                        <p class="mt-2 text-sm leading-relaxed text-[var(--ca-muted)]">
                            {{ data.pengantarSubKomponenPdfium }}
                        </p>
                        <ul class="mt-4 grid gap-2 text-sm text-[var(--ca-muted)] sm:grid-cols-2">
                            <li
                                v-for="sub in data.subKomponenPdfium"
                                :key="sub"
                                class="flex items-start gap-2"
                            >
                                <Icon name="lucide:check" class="mt-0.5 h-4 w-4 shrink-0 text-[var(--ca-gold-text)]" />
                                <span>{{ sub }}</span>
                            </li>
                        </ul>
                    </div>
                </article>

                <!-- Teks pemberitahuan lisensi -->
                <article class="ca-card p-6 sm:p-8 lg:p-10">
                    <h2 class="font-display text-xl font-bold text-[var(--ca-text)] sm:text-2xl">
                        {{ data.judulPemberitahuan }}
                    </h2>
                    <p class="mt-2.5 text-sm leading-relaxed text-[var(--ca-muted)] sm:text-base">
                        {{ data.pengantarPemberitahuan }}
                    </p>

                    <div class="mt-6 space-y-3">
                        <details
                            v-for="notice in data.pemberitahuan"
                            :key="notice.id"
                            class="group rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)]"
                        >
                            <summary
                                class="flex list-none items-center justify-between gap-4 px-4 py-3.5 text-left transition hover:bg-[var(--ca-panel-bg-strong)] sm:px-5"
                            >
                                <div>
                                    <p class="font-display text-sm font-bold text-[var(--ca-text)] sm:text-base">
                                        {{ notice.judul }}
                                    </p>
                                    <p class="mt-0.5 text-xs leading-relaxed text-[var(--ca-muted)] sm:text-sm">
                                        {{ notice.ringkas }}
                                    </p>
                                </div>
                                <Icon
                                    name="lucide:chevron-down"
                                    class="h-4 w-4 shrink-0 text-[var(--ca-muted)] transition-transform duration-200 group-open:rotate-180"
                                />
                            </summary>

                            <div class="border-t border-[color:var(--ca-border)] px-4 py-4 sm:px-5">
                                <pre
                                    class="overflow-x-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-[var(--ca-muted)]"
                                >{{ notice.teks }}</pre>
                                <a
                                    v-if="notice.referensiUrl"
                                    :href="notice.referensiUrl"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="ca-link-accent mt-3 inline-flex items-center gap-1.5 text-xs font-semibold"
                                >
                                    <span>{{ label.bukaTeksResmi }}</span>
                                    <Icon name="lucide:external-link" class="h-3.5 w-3.5 shrink-0" />
                                </a>
                            </div>
                        </details>
                    </div>
                </article>

                <!-- Aset pengujian -->
                <article class="ca-card p-6 sm:p-8 lg:p-10">
                    <h2 class="font-display text-xl font-bold text-[var(--ca-text)] sm:text-2xl">
                        {{ data.judulPengujian }}
                    </h2>
                    <p class="mt-2.5 text-sm leading-relaxed text-[var(--ca-muted)] sm:text-base">
                        {{ data.pengantarPengujian }}
                    </p>

                    <div class="mt-5 overflow-x-auto rounded-xl border border-[color:var(--ca-border)]">
                        <table class="w-full border-collapse text-left text-sm">
                            <thead class="bg-[var(--ca-panel-bg-strong)] text-xs font-semibold uppercase tracking-wider text-[var(--ca-muted)]">
                                <tr>
                                    <th class="px-4 py-3">{{ label.kolomBerkasUji }}</th>
                                    <th class="px-4 py-3">{{ label.kolomAtribusi }}</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-[color:var(--ca-border)]">
                                <tr v-for="aset in data.asetPengujian" :key="aset.berkas">
                                    <td class="px-4 py-3 font-mono text-xs text-[var(--ca-text)] sm:text-sm">
                                        {{ aset.berkas }}
                                    </td>
                                    <td class="px-4 py-3 font-mono text-xs text-[var(--ca-muted)] sm:text-sm">
                                        {{ aset.atribusi }}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    <p class="mt-4 text-sm leading-relaxed text-[var(--ca-muted)]">
                        {{ data.catatanPengujianTambahan }}
                    </p>

                    <p class="mt-3 text-sm">
                        <a
                            :href="data.sumberPengujianUrl"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="ca-link-accent inline-flex items-center gap-1.5 font-semibold"
                        >
                            <span>{{ label.sumberNasa }} (images.nasa.gov)</span>
                            <Icon name="lucide:external-link" class="h-3.5 w-3.5 shrink-0" />
                        </a>
                    </p>
                </article>

                <!-- Navigasi terkait -->
                <div
                    class="ca-card-soft flex flex-wrap items-center justify-between gap-4 p-5 text-sm"
                >
                    <div class="flex flex-wrap items-center gap-5">
                        <NuxtLink
                            :to="tautanLokal(data.tautanPrivasi)"
                            class="ca-link-accent inline-flex items-center gap-1.5 font-semibold"
                        >
                            <Icon name="lucide:shield-check" class="h-4 w-4 shrink-0" />
                            <span>{{ label.kembaliPrivasi }} {{ data.nama }}</span>
                        </NuxtLink>

                        <NuxtLink
                            :to="tautanLokal('/privasi')"
                            class="inline-flex items-center gap-1.5 font-semibold text-[var(--ca-muted)] transition hover:text-[var(--ca-text)]"
                        >
                            <span>{{ label.daftarPrivasi }}</span>
                        </NuxtLink>
                    </div>

                    <div class="text-[var(--ca-muted)]">
                        <span>{{ label.kontak }}: </span>
                        <a :href="`mailto:${CONTACT.email}`" class="ca-link-accent font-semibold">
                            {{ CONTACT.email }}
                        </a>
                    </div>
                </div>
            </div>
        </section>
    </div>
</template>
