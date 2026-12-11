<script setup lang="ts">
/**
 * Daftar pembatalan langganan Pro, urutan dari server (terbaru dulu). Setiap
 * baris: pengguna (samaran, tertaut ke Pengguna 360), paket, siapa yang
 * membatalkan, alasan survei beserta tulisan bebasnya, waktu batal menurut
 * Google, saat server CashFlow pertama melihatnya, akhir masa bayar, dan
 * status token sekarang.
 *
 * Tulisan survei ditulis lewat interpolasi biasa, tidak pernah sebagai HTML.
 * Halaman ini hanya terbuka untuk sesi ber-izin pii (server yang menjaga).
 *
 * Hanya menampilkan; halaman yang memanggil server.
 */
import { masihBerhak, pillStatusToken, type BatalPro } from '~/adapters/cashflowLangganan'

defineProps<{ daftar: readonly BatalPro[]; kiniMs: number }>()
const { tcf, formatTanggal, formatJam, formatWaktu } = useCashflowI18n()

const kePengguna = (id: string) => `/console/cashflow/pengguna/${id}`
// Tanpa kode survei: pengguna yang melewati survei berbeda dari pembatalan oleh sistem atau dari
// kami, yang memang tidak pernah punya survei.
const labelAlasan = (b: BatalPro) => (b.alasan
  ? tcf(`langganan.alasan.${b.alasan}`)
  : b.jenis === 'pengguna' ? tcf('langganan.alasan.tanpa_survei') : tcf('langganan.bukanSurvei'))
</script>

<template>
  <!-- Ponsel: satu kartu per pembatalan. -->
  <ul class="min-w-0 divide-y divide-[color:var(--ca-border)] sm:hidden" data-uji="langganan-kartu">
    <li v-for="b in daftar" :key="b.kunci" class="min-w-0 p-4 text-[var(--ca-text)]">
      <div class="flex min-w-0 items-start justify-between gap-2">
        <p class="min-w-0">
          <NuxtLink
            v-if="b.userId && b.samaran" :to="kePengguna(b.userId)" class="cf-kuat block font-mono text-[0.9375rem] underline-offset-2 hover:underline"
            :aria-label="tcf('langganan.bukaPengguna')(b.samaran)"
          >{{ b.samaran }}</NuxtLink>
          <span v-else class="block text-sm text-[var(--ca-subtle)]">{{ tcf('langganan.tanpaPengguna') }}</span>
          <span class="cf-dua">{{ b.paket ? tcf(`langganan.paket.${b.paket}`) : tcf('langganan.tidakDikenal') }}</span>
        </p>
        <span :class="pillStatusToken(b.status)" class="shrink-0 whitespace-nowrap text-xs">
          {{ b.status ? tcf(`langganan.status.${b.status}`) : tcf('langganan.tidakDikenal') }}
        </span>
      </div>
      <p class="mt-2 text-sm">
        <span class="cf-kuat">{{ labelAlasan(b) }}</span>
        <span class="text-[var(--ca-muted)]"> · {{ b.jenis ? tcf(`langganan.jenis.${b.jenis}`) : tcf('langganan.tidakDikenal') }}</span>
      </p>
      <blockquote
        v-if="b.teks" class="mt-2 [overflow-wrap:anywhere] rounded-lg border-l-2 border-[color:var(--ca-accent)] bg-[var(--ca-panel-bg-strong)] px-3 py-2 text-sm text-[var(--ca-text)]"
        :aria-label="tcf('langganan.teksSurvei')" data-uji="langganan-teks"
      >{{ b.teks }}</blockquote>
      <dl class="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-[color:var(--ca-border)] pt-3 text-xs">
        <div class="min-w-0">
          <dt class="font-semibold text-[var(--ca-subtle)]">{{ tcf('langganan.kolom.batal') }}</dt>
          <dd class="mt-0.5 tabular-nums">{{ b.batalIso ? formatWaktu(b.batalIso) : tcf('langganan.tanpaWaktu') }}</dd>
        </div>
        <div class="min-w-0">
          <dt class="font-semibold text-[var(--ca-subtle)]">{{ tcf('langganan.kolom.berakhir') }}</dt>
          <dd class="mt-0.5 tabular-nums">{{ b.berakhirIso ? formatWaktu(b.berakhirIso) : tcf('langganan.tanpaWaktu') }}</dd>
        </div>
      </dl>
      <p v-if="masihBerhak(b, kiniMs) && b.berakhirIso" class="mt-2 text-xs ca-tone-gold">{{ tcf('langganan.masihBerhakSampai')(formatTanggal(b.berakhirIso)) }}</p>
      <p v-if="b.autoRenew !== null" class="mt-1 text-xs text-[var(--ca-muted)]">{{ tcf(`langganan.perpanjangan.${b.autoRenew ? 'nyala' : 'mati'}`) }}</p>
    </li>
  </ul>
  <div class="cf-tabel-gulir ca-scrollbar hidden sm:block">
    <table class="cf-tabel cf-tabel-rapat min-w-[60rem]" data-uji="langganan-tabel">
      <thead>
        <tr>
          <th scope="col">{{ tcf('langganan.kolom.pengguna') }}</th>
          <th scope="col">{{ tcf('langganan.kolom.jenis') }}</th>
          <th scope="col">{{ tcf('langganan.kolom.alasan') }}</th>
          <th scope="col" :title="tcf('langganan.batalKet')">{{ tcf('langganan.kolom.batal') }}</th>
          <th scope="col" :title="tcf('langganan.terlihatKet')">{{ tcf('langganan.kolom.terlihat') }}</th>
          <th scope="col">{{ tcf('langganan.kolom.berakhir') }}</th>
          <th scope="col">{{ tcf('langganan.kolom.status') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="b in daftar" :key="b.kunci" class="text-[var(--ca-text)]">
          <td class="whitespace-nowrap">
            <NuxtLink
              v-if="b.userId && b.samaran" :to="kePengguna(b.userId)" class="cf-kuat block font-mono underline-offset-2 hover:underline"
              :aria-label="tcf('langganan.bukaPengguna')(b.samaran)"
            >{{ b.samaran }}</NuxtLink>
            <span v-else class="block text-xs text-[var(--ca-subtle)]">{{ tcf('langganan.tanpaPengguna') }}</span>
            <span class="cf-dua">{{ b.paket ? tcf(`langganan.paket.${b.paket}`) : tcf('langganan.tidakDikenal') }}</span>
          </td>
          <td class="whitespace-nowrap">
            <span class="font-semibold" :title="b.jenis ? tcf(`langganan.jenisKet.${b.jenis}`) : undefined">
              {{ b.jenis ? tcf(`langganan.jenis.${b.jenis}`) : tcf('langganan.tidakDikenal') }}
            </span>
          </td>
          <td class="min-w-[18rem] max-w-[32rem]">
            <span class="block font-semibold">{{ labelAlasan(b) }}</span>
            <blockquote
              v-if="b.teks" class="mt-1.5 [overflow-wrap:anywhere] rounded-lg border-l-2 border-[color:var(--ca-accent)] bg-[var(--ca-panel-bg-strong)] px-3 py-2 text-[0.8125rem] text-[var(--ca-text)]"
              :title="tcf('langganan.teksSurveiKet')" :aria-label="tcf('langganan.teksSurvei')" data-uji="langganan-teks"
            >{{ b.teks }}</blockquote>
          </td>
          <td class="whitespace-nowrap">
            <template v-if="b.batalIso">
              <span class="block">{{ formatTanggal(b.batalIso) }}</span>
              <span class="cf-dua">{{ formatJam(b.batalIso) }}</span>
            </template>
            <span v-else class="text-xs text-[var(--ca-subtle)]">{{ tcf('langganan.tanpaWaktu') }}</span>
          </td>
          <td class="whitespace-nowrap">
            <template v-if="b.terlihatIso">
              <span class="block">{{ formatTanggal(b.terlihatIso) }}</span>
              <span class="cf-dua">{{ formatJam(b.terlihatIso) }}</span>
            </template>
            <span v-else class="text-xs text-[var(--ca-subtle)]">{{ tcf('langganan.tidakDikenal') }}</span>
          </td>
          <td class="whitespace-nowrap">
            <template v-if="b.berakhirIso">
              <span class="block">{{ formatTanggal(b.berakhirIso) }}</span>
              <span class="cf-dua">{{ formatJam(b.berakhirIso) }}</span>
            </template>
            <span v-else class="text-xs text-[var(--ca-subtle)]">{{ tcf('langganan.tanpaWaktu') }}</span>
          </td>
          <td class="min-w-[10rem]">
            <span :class="pillStatusToken(b.status)" class="whitespace-nowrap text-xs">
              {{ b.status ? tcf(`langganan.status.${b.status}`) : tcf('langganan.tidakDikenal') }}
            </span>
            <span v-if="masihBerhak(b, kiniMs) && b.berakhirIso" class="mt-1 block text-xs ca-tone-gold" data-uji="langganan-masih-berhak">
              {{ tcf('langganan.masihBerhakSampai')(formatTanggal(b.berakhirIso)) }}
            </span>
            <span v-if="b.autoRenew !== null" class="mt-1 block text-xs text-[var(--ca-muted)]">{{ tcf(`langganan.perpanjangan.${b.autoRenew ? 'nyala' : 'mati'}`) }}</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
