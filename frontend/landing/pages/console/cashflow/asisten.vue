<script setup lang="ts">
/**
 * Halaman penuh Domi AI CashFlow Admin (/console/cashflow/asisten).
 *
 * Layout split: sidebar riwayat percakapan di kiri (tombol obrolan baru +
 * daftar riwayat + hapus dengan konfirmasi inline tanpa dialog native browser),
 * dan ruang chat streaming penuh di kanan. Responsif di mobile (< 1024px).
 */
import { angka } from '~/adapters/cashflow'
import {
  formatBiayaDomi, keDomiAdminRiwayat,
  type DomiAdminRiwayatItem, type HasilSelesaiDomiAdminDTO,
} from '~/adapters/cashflowDomiAdmin'
import { waktuPendekWib } from '~/adapters/cashflowWaktu'

definePageMeta({ layout: 'console', middleware: ['console', 'cashflow-admin'] })

const { tcf, bahasa } = useCashflowI18n()
const { tc } = useConsoleI18n()
const api = useCashflowAdmin()
const { memuat, galat, pesanGalat, muat, aksi, batal } = useCashflowMuat({ awal: true })

const riwayat = ref<DomiAdminRiwayatItem[]>([])
const aktifId = ref<string | null>(null)
const konfirmasiHapusId = ref<string | null>(null)
const sibukHapus = ref(false)
const riwayatMobileBuka = ref(false)
const belumAktif = computed(() => galat.value?.jenis === 'belum-aktif')

const muatRiwayat = () => muat(async (terbaru) => {
  const res = await api.domiAdminRiwayat(30)
  if (!terbaru()) return
  riwayat.value = keDomiAdminRiwayat(res)
  if (!aktifId.value && riwayat.value.length > 0) {
    aktifId.value = riwayat.value[0]!.id
  }
})

onMounted(() => { void muatRiwayat() })
onBeforeUnmount(batal)

const mulaiObrolanBaru = () => {
  aktifId.value = null
  konfirmasiHapusId.value = null
  riwayatMobileBuka.value = false
}

const pilihPercakapan = (id: string) => {
  aktifId.value = id
  konfirmasiHapusId.value = null
  riwayatMobileBuka.value = false
}

const saatPercakapanBaru = (id: string, judul: string) => {
  aktifId.value = id
  if (!riwayat.value.some(r => r.id === id)) {
    const kini = new Date().toISOString()
    riwayat.value = [
      {
        id,
        judul,
        sumber: 'konsol',
        konteksHalaman: '/console/cashflow/asisten',
        dibuatIso: kini,
        diubahIso: kini,
        jumlahPesan: 1,
        totalBiayaIdr: 0,
        cuplikan: judul,
      },
      ...riwayat.value,
    ]
  }
}

const saatSelesaiJawab = async (hasil: HasilSelesaiDomiAdminDTO) => {
  aktifId.value = hasil.percakapan_id || aktifId.value
  try {
    const res = await api.domiAdminRiwayat(30)
    riwayat.value = keDomiAdminRiwayat(res)
  } catch {
    // Abaikan kegagalan segarkan sidebar agar chat tetap lancar.
  }
}

const hapusPercakapan = async (id: string) => {
  if (sibukHapus.value) return
  sibukHapus.value = true
  try {
    await aksi(async () => {
      await api.domiAdminHapus(id)
      riwayat.value = riwayat.value.filter(r => r.id !== id)
      if (aktifId.value === id) aktifId.value = riwayat.value[0]?.id ?? null
      konfirmasiHapusId.value = null
    })
  } finally {
    sibukHapus.value = false
  }
}

useConsoleRemah().pasang(() => [
  { label: tc('layout.cashflow'), to: '/console/cashflow' },
  { label: tcf('nav.asisten') },
])
</script>

<template>
  <div class="space-y-5" data-uji="halaman-asisten">
    <ConsolePageHeader :title="tcf('asisten.judul')" kicker="CashFlow" ringkas>
      <template #meta><CashflowNav /></template>
      <template #actions>
        <button
          type="button"
          class="ca-btn-primary inline-flex items-center gap-1.5 text-sm"
          data-uji="asisten-obrolan-baru"
          @click="mulaiObrolanBaru"
        >
          <Icon name="lucide:plus" class="h-4 w-4" aria-hidden="true" />
          <span>{{ tcf('asisten.obrolanBaru') }}</span>
        </button>
      </template>
    </ConsolePageHeader>

    <p class="max-w-3xl text-sm text-[var(--ca-muted)]">{{ tcf('asisten.ket') }}</p>

    <CashflowKeadaan
      v-if="belumAktif"
      jenis="belum-aktif"
      :judul="tcf('asisten.belumAktifJudul')"
      :pesan="tcf('asisten.belumAktif')"
      :label-ulang="tcf('umum.cobaLagi')"
      :sibuk="memuat"
      @ulang="muatRiwayat"
    />
    <CashflowKeadaan
      v-else-if="pesanGalat"
      jenis="galat"
      :judul="tcf('umum.galatJudul')"
      :pesan="pesanGalat"
      :label-ulang="tcf('umum.cobaLagi')"
      :sibuk="memuat"
      @ulang="muatRiwayat"
    />

    <div v-else class="grid grid-cols-1 gap-5 lg:grid-cols-[19rem_minmax(0,1fr)]">
      <!-- Sidebar Riwayat Percakapan -->
      <aside class="ca-console-dialog flex min-w-0 flex-col overflow-hidden" aria-labelledby="cf-asisten-riwayat-judul">
        <div class="flex items-center justify-between gap-2 border-b border-[color:var(--ca-border)] p-3.5">
          <h2 id="cf-asisten-riwayat-judul" class="text-sm font-bold text-[var(--ca-text)]">
            {{ tcf('asisten.riwayatJudul') }}
          </h2>
          <button
            type="button"
            class="ca-btn-secondary !px-2.5 !py-1 text-xs lg:hidden"
            :aria-expanded="riwayatMobileBuka"
            @click="riwayatMobileBuka = !riwayatMobileBuka"
          >
            {{ angka(riwayat.length) }}
          </button>
        </div>

        <div
          class="cf-asisten-sidebar-daftar ca-scrollbar"
          :class="riwayatMobileBuka ? 'block' : 'hidden lg:block'"
        >
          <CashflowKeadaan v-if="memuat && !riwayat.length" jenis="memuat" polos :pesan="tcf('umum.memuat')" :baris="3" :kolom="1" />
          <p v-else-if="!riwayat.length" class="p-4 text-xs text-[var(--ca-muted)]">
            {{ tcf('asisten.riwayatKosong') }}
          </p>
          <ul v-else class="divide-y divide-[color:var(--ca-border)]">
            <li
              v-for="r in riwayat"
              :key="r.id"
              class="p-3 transition-colors"
              :class="aktifId === r.id ? 'bg-[var(--ca-panel-bg-strong)]' : 'hover:bg-[var(--cf-awan)]'"
            >
              <button
                type="button"
                class="block w-full text-left"
                @click="pilihPercakapan(r.id)"
              >
                <p class="truncate text-xs font-bold text-[var(--ca-text)]">{{ r.judul }}</p>
                <p v-if="r.cuplikan" class="mt-0.5 line-clamp-2 text-[0.72rem] text-[var(--ca-muted)]">{{ r.cuplikan }}</p>
                <div class="mt-1.5 flex flex-wrap items-center gap-1.5 text-[0.6875rem] tabular-nums text-[var(--ca-subtle)]">
                  <span>{{ r.sumber === 'apk' ? tcf('asisten.sumberApk') : tcf('asisten.sumberKonsol') }}</span>
                  <span>-</span>
                  <span>{{ formatBiayaDomi(r.totalBiayaIdr, bahasa) }}</span>
                  <span>-</span>
                  <span>{{ waktuPendekWib(r.diubahIso, bahasa) }}</span>
                </div>
              </button>

              <div class="mt-2 flex items-center justify-end gap-1.5">
                <template v-if="konfirmasiHapusId === r.id">
                  <span class="mr-auto text-[0.7rem] font-semibold text-[var(--ca-danger-text)]">{{ tcf('asisten.konfirmasiHapus') }}</span>
                  <button type="button" class="ca-btn-secondary !px-2 !py-0.5 text-[0.7rem]" @click="konfirmasiHapusId = null">
                    {{ tcf('asisten.batalHapus') }}
                  </button>
                  <button type="button" class="ca-btn-secondary !px-2 !py-0.5 text-[0.7rem] ca-tone-danger" :disabled="sibukHapus" @click="hapusPercakapan(r.id)">
                    {{ tcf('asisten.yaHapus') }}
                  </button>
                </template>
                <button
                  v-else
                  type="button"
                  class="text-[0.7rem] font-semibold text-[var(--ca-subtle)] hover:text-[var(--ca-danger-text)]"
                  @click="konfirmasiHapusId = r.id"
                >
                  {{ tcf('asisten.hapusPercakapan') }}
                </button>
              </div>
            </li>
          </ul>
        </div>
      </aside>

      <!-- Ruang Chat Penuh -->
      <section class="ca-console-dialog cf-asisten-chat-kotak min-w-0 overflow-hidden">
        <CashflowDomiAdminChat
          :percakapan-id="aktifId"
          konteks-halaman="/console/cashflow/asisten"
          @percakapan-baru="saatPercakapanBaru"
          @selesai-jawab="saatSelesaiJawab"
        />
      </section>
    </div>
  </div>
</template>

<style scoped>
.cf-asisten-sidebar-daftar {
  max-height: 24rem;
  overflow-y: auto;
}
.cf-asisten-chat-kotak {
  min-height: 36rem;
  height: min(74vh, 48rem);
}
@media (min-width: 1024px) {
  .cf-asisten-sidebar-daftar {
    max-height: min(68vh, 44rem);
  }
}
</style>
