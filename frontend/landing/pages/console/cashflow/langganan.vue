<script setup lang="ts">
/**
 * Langganan CashFlow Pro: siapa yang membatalkan lewat Google Play, jenis
 * pembatalannya, kapan, dan alasan yang dipilih di survei Google. Kontrak
 * RPC: adapters/cashflowLangganan.ts.
 *
 * - Ringkasan (CashflowLanggananRingkas): dibatalkan, masih berhak, aktif
 *   lagi, rekap per alasan dan per jenis. Server menghitungnya atas seluruh
 *   rentang hari yang dipilih, tanpa pembelian uji dan pergantian paket.
 *   Diambil dari halaman pertama.
 * - Daftar: terbaru dulu, rentang hari di URL (?hari, replace). "Muat lebih
 *   banyak" memakai p_sebelum = `lanjut` jawaban terakhir. Jawaban untuk
 *   rentang lama dibuang.
 * - AUDIT. Daftar memuat isi survei pembatalan, jadi server mencatat SETIAP
 *   panggilan di audit. Karena itu tidak ada muat berkala: server hanya
 *   dipanggil saat halaman dibuka, rentang diganti, atau admin menekan Muat
 *   ulang, Coba lagi, Periksa lagi, atau Muat lebih banyak.
 * - IZIN. Penjaganya server: tanpa cashflow:pii dijawab 42501 izin-kurang dan
 *   CashflowIzinKurang (baca) menjelaskan jalan keluarnya.
 * - RPC belum ada (console tayang lebih dulu dari migrasinya): PGRST202, atau
 *   42883 yang menyebut RPC itu sendiri, ditulis "belum tersedia di server".
 * - Tulisan survei tampil sebagai teks polos.
 */
import {
  BATAS_DAFTAR_LANGGANAN, PERIODE_LANGGANAN, gabungLangganan, halamanLangganan, kursorLangganan,
  type BatalPro, type PeriodeLangganan, type RekapLangganan,
} from '~/adapters/cashflowLangganan'
import { opsiDari } from '~/adapters/cashflowLaporan'
import { keAnalitikMonetisasi, type AnalitikMonetisasi } from '~/adapters/cashflowPendapatan'
import type { SkemaQuery } from '~/adapters/cashflowQuery'

definePageMeta({ layout: 'console', middleware: ['console', 'cashflow-admin'] })

const TAB_LANGGANAN = ['aktif', 'batal'] as const
type TabLangganan = typeof TAB_LANGGANAN[number]

const { tcf } = useCashflowI18n()
const { tc } = useConsoleI18n()
const api = useCashflowAdmin()
const sesi = useCashflowSesi()
const { memuat, galat, pesanGalat, muat, aksi, batal } = useCashflowMuat({ awal: true })

const SKEMA = {
  tab: { jenis: 'pilihan', opsi: TAB_LANGGANAN, bawaan: 'aktif' },
  hari: { jenis: 'pilihan', opsi: PERIODE_LANGGANAN, bawaan: '90' },
} as const satisfies SkemaQuery
const { nilai: q, setel } = useCashflowQuery(SKEMA)

const analitik = shallowRef<AnalitikMonetisasi | null>(null)
const rekap = shallowRef<RekapLangganan | null>(null)
const daftar = shallowRef<BatalPro[]>([])
const lanjut = ref<string | null>(null)
const memuatLagi = ref(false)
/** Saat jawaban terakhir diterima: patokan "masih berhak" tanpa pengatur waktu. */
const kini = ref(0)
const belumAktif = computed(() => galat.value?.jenis === 'belum-aktif')

/** Halaman pertama beserta rekapnya. Daftar lama dibuang lebih dulu,
 *  supaya baris rentang lama tidak tampil di bawah rentang baru. */
const muatAwal = () => {
  if (q.value.tab === 'aktif') {
    analitik.value = null
    return muat(async (terbaru) => {
      const res = await api.analitikMonetisasi(Number(q.value.hari), true, sesi.boleh('cashflow:pii'))
      if (!terbaru()) return
      analitik.value = keAnalitikMonetisasi(res)
    })
  }
  daftar.value = []
  rekap.value = null
  lanjut.value = null
  return muat(async (terbaru) => {
    const h = halamanLangganan(await api.proBatalDaftar(Number(q.value.hari), BATAS_DAFTAR_LANGGANAN, null))
    if (!terbaru()) return
    kini.value = Date.now()
    rekap.value = h.rekap
    daftar.value = h.baris
    lanjut.value = kursorLangganan(null, h)
  })
}
watch(() => q.value.hari, () => { void muatAwal() })
watch(() => q.value.tab, () => { void muatAwal() })
onMounted(() => { void muatAwal() })
onBeforeUnmount(batal)

const muatLagi = async () => {
  if (memuatLagi.value || memuat.value || !lanjut.value) return
  memuatLagi.value = true
  const hari = q.value.hari
  const sebelum = lanjut.value
  try {
    await aksi(async () => {
      const h = halamanLangganan(await api.proBatalDaftar(Number(hari), BATAS_DAFTAR_LANGGANAN, sebelum))
      if (hari !== q.value.hari) return
      daftar.value = gabungLangganan(daftar.value, h.baris)
      lanjut.value = kursorLangganan(sebelum, h)
    })
  } finally {
    memuatLagi.value = false
  }
}

const opsiTab = computed(() => opsiDari(TAB_LANGGANAN, t => tcf(`langganan.tab.${t}`) as string))
const opsi = computed(() => opsiDari(PERIODE_LANGGANAN, h => tcf('langganan.hari')(h) as string))
const pilihTab = (tab: TabLangganan) => { void setel({ tab }) }
const pilih = (hari: PeriodeLangganan) => { void setel({ hari }) }

useConsoleRemah().pasang(() => [
  { label: tc('layout.cashflow'), to: '/console/cashflow' },
  { label: tcf('nav.langganan') },
])
</script>

<template>
  <div class="space-y-6" data-uji="langganan">
    <ConsolePageHeader :title="tcf('langganan.judul')" kicker="CashFlow" ringkas>
      <template #meta><CashflowNav /></template>
      <template #actions>
        <button
          type="button" class="ca-btn-secondary inline-flex items-center gap-2" :disabled="memuat || memuatLagi || belumAktif"
          data-uji="langganan-muat-ulang" @click="muatAwal"
        >
          <Icon name="lucide:refresh-cw" class="h-4 w-4" :class="memuat ? 'animate-spin' : ''" aria-hidden="true" />{{ tcf('langganan.muatUlang') }}
        </button>
      </template>
    </ConsolePageHeader>
    <div class="flex flex-wrap items-center gap-2.5">
      <CashflowSegmen :opsi="opsiTab" :nilai="q.tab" :label="tcf('langganan.tabLabel')" @pilih="pilihTab" />
      <CashflowSegmen :opsi="opsi" :nilai="q.hari" :label="tcf('langganan.periode')" @pilih="pilih" />
    </div>
    <p v-if="q.tab === 'batal'" class="max-w-3xl text-sm text-[var(--ca-muted)]">{{ tcf('langganan.ket') }}</p>

    <CashflowKeadaan
      v-if="belumAktif" jenis="belum-aktif" :judul="tcf('langganan.belumAktifJudul')" :pesan="tcf('langganan.belumAktif')"
      :label-ulang="tcf('langganan.periksaLagi')" :sibuk="memuat" data-uji="langganan-belum-aktif" @ulang="muatAwal"
    />
    <CashflowIzinKurang v-else-if="galat?.jenis === 'izin'" :pesan="tcf('langganan.izinKurang')" baca />
    <CashflowKeadaan
      v-else-if="pesanGalat" jenis="galat" :judul="tcf('umum.galatJudul')" :pesan="pesanGalat"
      :label-ulang="tcf('langganan.cobaLagi')" :sibuk="memuat" data-uji="langganan-galat" @ulang="muatAwal"
    />

    <template v-else-if="q.tab === 'aktif'">
      <CashflowKeadaan v-if="memuat && !analitik" jenis="memuat" :pesan="tcf('umum.memuat')" :baris="4" :kolom="6" />
      <CashflowLanggananAktif
        v-else-if="analitik"
        :ringkas="analitik.pelangganPro.ringkas"
        :pro-aktif="analitik.ringkasProfit.proAktif"
        :daftar="analitik.pelangganPro.aktif"
      />
    </template>

    <template v-else>
      <CashflowLanggananRingkas v-if="rekap" :rekap="rekap" :hari="q.hari" />

      <section class="ca-console-dialog min-w-0 overflow-hidden" aria-labelledby="cf-langganan-daftar">
        <div class="border-b border-[color:var(--ca-border)] p-4">
          <h2 id="cf-langganan-daftar" class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('langganan.daftar') }}</h2>
        </div>

        <CashflowKeadaan v-if="!daftar.length && memuat" jenis="memuat" polos :pesan="tcf('umum.memuat')" :baris="4" :kolom="6" />
        <CashflowKeadaan
          v-else-if="!daftar.length" jenis="kosong" polos icon="lucide:calendar-x"
          :judul="tcf('langganan.kosongJudul')" :pesan="tcf('langganan.kosong')" data-uji="langganan-kosong"
        />
        <CashflowLanggananTabel v-else :daftar="daftar" :kini-ms="kini" />

        <div v-if="daftar.length" class="cf-tabel-kaki">
          <span class="tabular-nums">{{ tcf('langganan.ditampilkan')(daftar.length) }}</span>
          <button v-if="lanjut" type="button" class="ca-btn-secondary text-sm" :disabled="memuatLagi" data-uji="langganan-muat-lagi" @click="muatLagi">
            {{ memuatLagi ? tcf('langganan.memuatLagi') : tcf('langganan.muatLagi') }}
          </button>
          <span v-else>{{ tcf('langganan.habis') }}</span>
        </div>
      </section>
    </template>
  </div>
</template>
