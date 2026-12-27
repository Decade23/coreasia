<script setup lang="ts">
/**
 * Analitik Monetisasi, Pendapatan, Profit Bersih, Corong Paywall,
 * dan Prospek Kuota 50 Transaksi.
 *
 * Sumber data:
 * - admin_laporan_pendapatan(p_hari, p_tanpa_internal, p_terbuka)
 * - admin_analitik_monetisasi(p_hari, p_tanpa_internal, p_terbuka)
 *
 * Tabel memakai semantic <table> di dalam .table-wrapper (@container < 640px
 * card-stack) dengan header sortable (aria-sort + Intl.Collator + angka mentah).
 */
import { angka, rupiah } from '~/adapters/cashflow'
import { opsiDari } from '~/adapters/cashflowLaporan'
import {
  JENIS_PESANAN, RENTANG_PENDAPATAN, TAB_PENDAPATAN,
  formatPersen, keAnalitikMonetisasi, keLaporanPendapatan,
  pillJenisPesanan, pillStatusPesanan,
  saringDanUrutPesanan, urutPercobaanBatal, urutProspekKuota,
  type AnalitikMonetisasi, type ArahUrut, type FilterJenisPesanan,
  type KolomUrutBatalPaywall, type KolomUrutPesanan, type KolomUrutProspek,
  type LaporanPendapatan, type RentangPendapatan, type TabPendapatan,
} from '~/adapters/cashflowPendapatan'
import type { SkemaQuery } from '~/adapters/cashflowQuery'
import { tanggalPendek, waktuDetikWib } from '~/adapters/cashflowWaktu'

definePageMeta({ layout: 'console', middleware: ['console', 'cashflow-admin'] })

const { tcf, bahasa } = useCashflowI18n()
const { tc } = useConsoleI18n()
const api = useCashflowAdmin()
const sesi = useCashflowSesi()
const domiLaci = useCashflowDomiLaci()
const { memuat, galat, pesanGalat, muat, batal } = useCashflowMuat({ awal: true })

const SKEMA = {
  tab: { jenis: 'pilihan', opsi: TAB_PENDAPATAN, bawaan: 'ringkasan' },
  hari: { jenis: 'pilihan', opsi: RENTANG_PENDAPATAN, bawaan: '30' },
} as const satisfies SkemaQuery
const { nilai: q, setel } = useCashflowQuery(SKEMA)

const tanpaInternal = ref(true)
const pendapatan = shallowRef<LaporanPendapatan | null>(null)
const analitik = shallowRef<AnalitikMonetisasi | null>(null)
const belumAktif = computed(() => galat.value?.jenis === 'belum-aktif')
const bolehPii = computed(() => sesi.boleh('cashflow:pii'))

// ── State saringan & urutan lokal per tab ────────────────────────────────
const cariPesanan = ref('')
const filterJenis = ref<FilterJenisPesanan>('semua')
const urutPesananKolom = ref<KolomUrutPesanan>('waktu')
const urutPesananArah = ref<ArahUrut>('desc')

const urutBatalKolom = ref<KolomUrutBatalPaywall>('waktu')
const urutBatalArah = ref<ArahUrut>('desc')

const urutProspekKolom = ref<KolomUrutProspek>('tx')
const urutProspekArah = ref<ArahUrut>('desc')

const muatData = () => muat(async (terbaru) => {
  const hariNum = Number(q.value.hari)
  const terbuka = bolehPii.value
  const [lap, mon] = await Promise.all([
    api.laporanPendapatan(hariNum, tanpaInternal.value, terbuka),
    api.analitikMonetisasi(hariNum, tanpaInternal.value, terbuka),
  ])
  if (!terbaru()) return
  pendapatan.value = keLaporanPendapatan(lap)
  analitik.value = keAnalitikMonetisasi(mon)
})

watch(() => `${q.value.hari}|${tanpaInternal.value}`, () => { void muatData() })
onMounted(() => { void muatData() })
onBeforeUnmount(batal)

const opsiHari = computed(() => opsiDari(RENTANG_PENDAPATAN, h => tcf('pendapatan.hari')(h) as string))
const opsiTab = computed(() => opsiDari(TAB_PENDAPATAN, t => tcf(`pendapatan.tab.${t}`) as string))
const opsiJenisPesanan = computed(() => opsiDari(JENIS_PESANAN, j => tcf(`pendapatan.pesanan.jenis.${j}`) as string))

const pilihHari = (hari: RentangPendapatan) => { void setel({ hari }) }
const pilihTab = (tab: TabPendapatan) => { void setel({ tab }) }
const tanyaDomiPendapatan = () => { domiLaci.buka(tcf('pendapatan.promptDomi') as string) }

// ── Data turunan untuk ringkasan, grafik, dan tabel ──────────────────────
const marginTeks = computed(() => formatPersen(analitik.value?.ringkasProfit.marginPeriodePersen ?? null, bahasa.value))
const biayaAiPeriode = computed(() => analitik.value?.ringkasProfit.biayaAi.periode)
const biayaAiSepanjang = computed(() => analitik.value?.ringkasProfit.biayaAi.sepanjangWaktu)

const barisSumber = computed(() => {
  const p = pendapatan.value?.periode
  if (!p) return []
  const dasar = Math.max(1, p.totalKotor)
  return [
    {
      label: tcf('pendapatan.sumber.pro') as string,
      nilai: p.proKotor,
      persen: p.totalKotor > 0 ? Math.round((p.proKotor / dasar) * 100) : 0,
      keterangan: tcf('pendapatan.sumber.ketItem')(angka(p.proJml), rupiah(p.proBersih)),
    },
    {
      label: tcf('pendapatan.sumber.ai') as string,
      nilai: p.aiKotor,
      persen: p.totalKotor > 0 ? Math.round((p.aiKotor / dasar) * 100) : 0,
      keterangan: tcf('pendapatan.sumber.ketItem')(angka(p.aiJml), rupiah(p.aiBersih)),
    },
    {
      label: tcf('pendapatan.sumber.dukungan') as string,
      nilai: p.dukunganKotor,
      persen: p.totalKotor > 0 ? Math.round((p.dukunganKotor / dasar) * 100) : 0,
      keterangan: tcf('pendapatan.sumber.ketItem')(angka(p.dukunganJml), rupiah(p.dukunganBersih)),
    },
  ]
})

const pesananTampil = computed(() => saringDanUrutPesanan(pendapatan.value?.pesanan ?? [], {
  jenis: filterJenis.value,
  cari: cariPesanan.value,
  kolom: urutPesananKolom.value,
  arah: urutPesananArah.value,
  bahasa: bahasa.value,
}))

const ketukUrutPesanan = (kolom: KolomUrutPesanan) => {
  if (urutPesananKolom.value === kolom) {
    urutPesananArah.value = urutPesananArah.value === 'asc' ? 'desc' : 'asc'
  } else {
    urutPesananKolom.value = kolom
    urutPesananArah.value = kolom === 'pembeli' || kolom === 'jenis' || kolom === 'status' ? 'asc' : 'desc'
  }
}
const ariaSortPesanan = (kolom: KolomUrutPesanan): 'ascending' | 'descending' | 'none' =>
  urutPesananKolom.value !== kolom ? 'none' : urutPesananArah.value === 'asc' ? 'ascending' : 'descending'

const corongPaywallBaris = computed(() => {
  const c = analitik.value?.corongPaywall
  if (!c) return []
  const dasar = Math.max(1, c.pembukaLayarOrang || c.proBukaOrang)
  const pct = (v: number) => (c.pembukaLayarOrang > 0 ? Math.round((v / dasar) * 100) : null)
  return [
    { label: tcf('pendapatan.paywall.langkah.layar') as string, nilai: c.pembukaLayarOrang, persen: null },
    { label: tcf('pendapatan.paywall.langkah.buka') as string, nilai: c.proBukaOrang, persen: pct(c.proBukaOrang) },
    { label: tcf('pendapatan.paywall.langkah.harga') as string, nilai: c.hargaMuatOrang, persen: pct(c.hargaMuatOrang) },
    { label: tcf('pendapatan.paywall.langkah.pilih') as string, nilai: c.paketPilihOrang, persen: pct(c.paketPilihOrang) },
    { label: tcf('pendapatan.paywall.langkah.ketuk') as string, nilai: c.beliKetukOrang, persen: pct(c.beliKetukOrang) },
    { label: tcf('pendapatan.paywall.langkah.aktif') as string, nilai: c.beliAktifOrang, persen: pct(c.beliAktifOrang) },
    { label: tcf('pendapatan.paywall.langkah.batal') as string, nilai: c.beliBatalOrang, persen: pct(c.beliBatalOrang) },
    { label: tcf('pendapatan.paywall.langkah.gagal') as string, nilai: c.beliGagalOrang, persen: pct(c.beliGagalOrang) },
  ]
})

const barisAsalPaywall = computed(() =>
  (analitik.value?.corongPaywall.perAsal ?? []).map(a => ({ label: a.asal, nilai: a.orang, keterangan: `${angka(a.total)}x` })),
)
const barisPaketPaywall = computed(() =>
  (analitik.value?.corongPaywall.perPaket ?? []).map(p => ({ label: p.paket, nilai: p.orang, keterangan: `${angka(p.total)}x` })),
)

const batalPaywallTampil = computed(() =>
  urutPercobaanBatal(analitik.value?.corongPaywall.percobaanBatal ?? [], urutBatalKolom.value, urutBatalArah.value, bahasa.value),
)
const ketukUrutBatal = (kolom: KolomUrutBatalPaywall) => {
  if (urutBatalKolom.value === kolom) {
    urutBatalArah.value = urutBatalArah.value === 'asc' ? 'desc' : 'asc'
  } else {
    urutBatalKolom.value = kolom
    urutBatalArah.value = kolom === 'pembeli' || kolom === 'paket' ? 'asc' : 'desc'
  }
}
const ariaSortBatal = (kolom: KolomUrutBatalPaywall): 'ascending' | 'descending' | 'none' =>
  urutBatalKolom.value !== kolom ? 'none' : urutBatalArah.value === 'asc' ? 'ascending' : 'descending'

const prospekTampil = computed(() =>
  urutProspekKuota(analitik.value?.prospekKuota.daftar ?? [], urutProspekKolom.value, urutProspekArah.value, bahasa.value),
)
const ketukUrutProspek = (kolom: KolomUrutProspek) => {
  if (urutProspekKolom.value === kolom) {
    urutProspekArah.value = urutProspekArah.value === 'asc' ? 'desc' : 'asc'
  } else {
    urutProspekKolom.value = kolom
    urutProspekArah.value = kolom === 'pembeli' ? 'asc' : 'desc'
  }
}
const ariaSortProspek = (kolom: KolomUrutProspek): 'ascending' | 'descending' | 'none' =>
  urutProspekKolom.value !== kolom ? 'none' : urutProspekArah.value === 'asc' ? 'ascending' : 'descending'

const waktu = (iso: string | null) => (iso ? waktuDetikWib(iso, bahasa.value, { zona: false }) : '-')
const kePengguna = (uid: string) => `/console/cashflow/pengguna/${uid}`

useConsoleRemah().pasang(() => [
  { label: tc('layout.cashflow'), to: '/console/cashflow' },
  { label: tcf('nav.pendapatan') },
])
</script>

<template>
  <div class="space-y-6" data-uji="halaman-pendapatan">
    <ConsolePageHeader :title="tcf('pendapatan.judul')" kicker="CashFlow" ringkas>
      <template #meta><CashflowNav /></template>
      <template #actions>
        <div class="flex max-w-full flex-wrap items-center gap-2">
          <button
            type="button"
            class="ca-btn-primary inline-flex max-w-full items-center gap-1.5 !px-3 text-xs sm:!px-4 sm:text-sm"
            data-uji="pendapatan-tanya-domi"
            @click="tanyaDomiPendapatan"
          >
            <Icon name="lucide:sparkles" class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ tcf('pendapatan.tanyaDomi') }}</span>
          </button>
          <button
            type="button"
            class="ca-btn-secondary inline-flex shrink-0 items-center gap-1.5 !px-3 text-xs sm:!px-4 sm:text-sm"
            :disabled="memuat"
            data-uji="pendapatan-muat-ulang"
            @click="muatData"
          >
            <Icon name="lucide:refresh-cw" class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{{ tcf('pendapatan.muatUlang') }}</span>
          </button>
        </div>
      </template>
    </ConsolePageHeader>

    <p class="max-w-3xl text-sm text-[var(--ca-muted)]">{{ tcf('pendapatan.ket') }}</p>

    <!-- Kontrol rentang hari + sakelar abaikan internal/uji -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <CashflowSegmen :opsi="opsiHari" :nilai="q.hari" :label="tcf('pendapatan.rentangLabel')" @pilih="pilihHari" />
      <div class="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          role="switch"
          :aria-checked="tanpaInternal"
          class="ca-btn-secondary inline-flex items-center gap-2 !px-3 !py-1.5 text-xs"
          data-uji="pendapatan-tanpa-internal"
          @click="tanpaInternal = !tanpaInternal"
        >
          <Icon :name="tanpaInternal ? 'lucide:check-circle-2' : 'lucide:circle'" class="h-3.5 w-3.5" aria-hidden="true" />
          <span>{{ tcf('pendapatan.abaikanInternal') }}</span>
        </button>
        <span v-if="pendapatan && pendapatan.meta.jumlahUjiDiabaikan > 0 && tanpaInternal" class="text-xs text-[var(--ca-subtle)]">
          {{ tcf('pendapatan.ujiDiabaikan')(angka(pendapatan.meta.jumlahUjiDiabaikan)) }}
        </span>
      </div>
    </div>

    <CashflowKeadaan
      v-if="belumAktif"
      jenis="belum-aktif"
      :judul="tcf('pendapatan.belumAktifJudul')"
      :pesan="tcf('pendapatan.belumAktif')"
      :label-ulang="tcf('umum.cobaLagi')"
      :sibuk="memuat"
      data-uji="pendapatan-belum-aktif"
      @ulang="muatData"
    />
    <CashflowKeadaan
      v-else-if="pesanGalat"
      jenis="galat"
      :judul="tcf('umum.galatJudul')"
      :pesan="pesanGalat"
      :label-ulang="tcf('umum.cobaLagi')"
      :sibuk="memuat"
      @ulang="muatData"
    />
    <CashflowKeadaan v-else-if="memuat && !pendapatan" jenis="memuat" :pesan="tcf('umum.memuat')" :baris="5" :kolom="4" />

    <template v-else-if="pendapatan && analitik">
      <!-- 6 Strip KPI Utama -->
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6" data-uji="pendapatan-kpi">
        <CashflowStatTile
          icon="lucide:zap"
          warna="emerald"
          :label="tcf('pendapatan.kpi.hariIni')"
          :nilai="rupiah(pendapatan.hariIni.totalKotor)"
          :keterangan="tcf('pendapatan.kpi.hariIniKet')(angka(pendapatan.hariIni.totalJml), rupiah(pendapatan.hariIni.totalBersih))"
        />
        <CashflowStatTile
          icon="lucide:calendar-check"
          warna="sky"
          :label="tcf('pendapatan.kpi.kemarin')"
          :nilai="rupiah(pendapatan.kemarin.totalKotor)"
          :keterangan="tcf('pendapatan.kpi.kemarinKet')(angka(pendapatan.kemarin.totalJml), rupiah(pendapatan.kemarin.totalBersih))"
        />
        <CashflowStatTile
          icon="lucide:wallet"
          warna="amber"
          :label="tcf('pendapatan.kpi.periode')(q.hari)"
          :nilai="rupiah(pendapatan.periode.totalKotor)"
          :keterangan="tcf('pendapatan.kpi.periodeKet')(rupiah(pendapatan.periode.totalBersih), rupiah(pendapatan.periode.totalFee))"
        />
        <CashflowStatTile
          icon="lucide:cpu"
          warna="rose"
          :label="tcf('pendapatan.kpi.biayaAi')"
          :nilai="rupiah(pendapatan.periode.biayaAiIdr)"
          :keterangan="tcf('pendapatan.kpi.biayaAiKet')(rupiah(biayaAiPeriode?.adminDomiIdr ?? 0))"
        />
        <CashflowStatTile
          icon="lucide:trending-up"
          :warna="pendapatan.periode.profitBersihIdr >= 0 ? 'emerald' : 'rose'"
          :label="tcf('pendapatan.kpi.profit')"
          :nilai="rupiah(pendapatan.periode.profitBersihIdr)"
          :keterangan="tcf('pendapatan.kpi.profitKet')(marginTeks)"
        />
        <CashflowStatTile
          icon="lucide:crown"
          warna="sky"
          :label="tcf('pendapatan.kpi.mrr')"
          :nilai="rupiah(pendapatan.proAktif.mrrIdr)"
          :keterangan="tcf('pendapatan.kpi.mrrKet')(angka(pendapatan.proAktif.berbayarAktif), angka(pendapatan.proAktif.risikoChurn))"
        />
      </div>

      <!-- 4 Tab Terstruktur -->
      <CashflowSegmen :opsi="opsiTab" :nilai="q.tab" :label="tcf('pendapatan.tabLabel')" gulir @pilih="pilihTab" />

      <!-- ── TAB 1: Ringkasan & Tren ───────────────────────────────────── -->
      <div v-if="q.tab === 'ringkasan'" class="space-y-6" data-uji="pendapatan-tab-ringkasan">
        <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <!-- Perbandingan Hari Ini vs Kemarin -->
          <section class="ca-console-dialog min-w-0 p-5">
            <h2 class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('pendapatan.banding.judul') }}</h2>
            <p class="mt-1 text-xs text-[var(--ca-subtle)]">{{ tcf('pendapatan.banding.ket') }}</p>
            <div class="mt-4">
              <CashflowTabel polos rapat>
                <thead>
                  <tr>
                    <th scope="col">{{ tcf('pendapatan.banding.kolom.pos') }}</th>
                    <th scope="col" class="cf-ka">{{ tcf('pendapatan.banding.kolom.hariIni') }}</th>
                    <th scope="col" class="cf-ka">{{ tcf('pendapatan.banding.kolom.kemarin') }}</th>
                    <th scope="col" class="cf-ka">{{ tcf('pendapatan.banding.kolom.periode') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{{ tcf('pendapatan.banding.pro') }}</td>
                    <td class="cf-ka">{{ rupiah(pendapatan.hariIni.proKotor) }}<span class="cf-dua">{{ angka(pendapatan.hariIni.proJml) }}x</span></td>
                    <td class="cf-ka">{{ rupiah(pendapatan.kemarin.proKotor) }}<span class="cf-dua">{{ angka(pendapatan.kemarin.proJml) }}x</span></td>
                    <td class="cf-ka">{{ rupiah(pendapatan.periode.proKotor) }}<span class="cf-dua">{{ angka(pendapatan.periode.proJml) }}x</span></td>
                  </tr>
                  <tr>
                    <td>{{ tcf('pendapatan.banding.ai') }}</td>
                    <td class="cf-ka">{{ rupiah(pendapatan.hariIni.aiKotor) }}<span class="cf-dua">{{ angka(pendapatan.hariIni.aiJml) }}x</span></td>
                    <td class="cf-ka">{{ rupiah(pendapatan.kemarin.aiKotor) }}<span class="cf-dua">{{ angka(pendapatan.kemarin.aiJml) }}x</span></td>
                    <td class="cf-ka">{{ rupiah(pendapatan.periode.aiKotor) }}<span class="cf-dua">{{ angka(pendapatan.periode.aiJml) }}x</span></td>
                  </tr>
                  <tr>
                    <td>{{ tcf('pendapatan.banding.dukungan') }}</td>
                    <td class="cf-ka">{{ rupiah(pendapatan.hariIni.dukunganKotor) }}</td>
                    <td class="cf-ka">{{ rupiah(pendapatan.kemarin.dukunganKotor) }}</td>
                    <td class="cf-ka">{{ rupiah(pendapatan.periode.dukunganKotor) }}</td>
                  </tr>
                  <tr>
                    <td class="cf-kuat">{{ tcf('pendapatan.banding.bersih') }}</td>
                    <td class="cf-ka cf-kuat">{{ rupiah(pendapatan.hariIni.totalBersih) }}</td>
                    <td class="cf-ka cf-kuat">{{ rupiah(pendapatan.kemarin.totalBersih) }}</td>
                    <td class="cf-ka cf-kuat">{{ rupiah(pendapatan.periode.totalBersih) }}</td>
                  </tr>
                  <tr>
                    <td>{{ tcf('pendapatan.banding.biayaAi') }}</td>
                    <td class="cf-ka ca-tone-danger">{{ rupiah(pendapatan.hariIni.biayaAiIdr) }}</td>
                    <td class="cf-ka ca-tone-danger">{{ rupiah(pendapatan.kemarin.biayaAiIdr) }}</td>
                    <td class="cf-ka ca-tone-danger">{{ rupiah(pendapatan.periode.biayaAiIdr) }}</td>
                  </tr>
                  <tr>
                    <td class="cf-kuat">{{ tcf('pendapatan.banding.profit') }}</td>
                    <td class="cf-ka cf-kuat" :class="pendapatan.hariIni.profitBersihIdr < 0 ? 'ca-tone-danger' : 'ca-tone-emerald'">{{ rupiah(pendapatan.hariIni.profitBersihIdr) }}</td>
                    <td class="cf-ka cf-kuat" :class="pendapatan.kemarin.profitBersihIdr < 0 ? 'ca-tone-danger' : 'ca-tone-emerald'">{{ rupiah(pendapatan.kemarin.profitBersihIdr) }}</td>
                    <td class="cf-ka cf-kuat" :class="pendapatan.periode.profitBersihIdr < 0 ? 'ca-tone-danger' : 'ca-tone-emerald'">{{ rupiah(pendapatan.periode.profitBersihIdr) }}</td>
                  </tr>
                </tbody>
              </CashflowTabel>
            </div>
          </section>

          <!-- Grafik Tren Harian Omzet Bersih vs Biaya AI -->
          <section class="ca-console-dialog min-w-0 p-5">
            <h2 class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('pendapatan.grafik.judul') }}</h2>
            <p class="mt-1 text-xs text-[var(--ca-subtle)]">{{ tcf('pendapatan.grafik.ket') }}</p>
            <div class="mt-4">
              <CashflowPendapatanGrafik :harian="pendapatan.harian" />
            </div>
          </section>
        </div>

        <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <!-- Rincian Sumber Pendapatan -->
          <section class="ca-console-dialog min-w-0 p-5">
            <h2 class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('pendapatan.sumber.judul') }}</h2>
            <div class="mt-4">
              <CashflowBarRows :baris="barisSumber" :dasar="Math.max(1, pendapatan.periode.totalKotor)" />
            </div>
          </section>

          <!-- Rincian Biaya API AI per Penyedia -->
          <section class="ca-console-dialog min-w-0 p-5">
            <h2 class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('pendapatan.biayaAi.judul') }}</h2>
            <p class="mt-1 text-xs text-[var(--ca-subtle)]">{{ tcf('pendapatan.biayaAi.ket') }}</p>
            <div class="mt-4">
              <CashflowTabel polos rapat>
                <thead>
                  <tr>
                    <th scope="col">{{ tcf('pendapatan.biayaAi.kolom.penyedia') }}</th>
                    <th scope="col" class="cf-ka">{{ tcf('pendapatan.biayaAi.kolom.periode') }}</th>
                    <th scope="col" class="cf-ka">{{ tcf('pendapatan.biayaAi.kolom.sepanjang') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{{ tcf('pendapatan.biayaAi.gemini') }}</td>
                    <td class="cf-ka">{{ rupiah(biayaAiPeriode?.geminiIdr ?? 0) }}</td>
                    <td class="cf-ka">{{ rupiah(biayaAiSepanjang?.geminiIdr ?? 0) }}</td>
                  </tr>
                  <tr>
                    <td>{{ tcf('pendapatan.biayaAi.openai') }}</td>
                    <td class="cf-ka">{{ rupiah(biayaAiPeriode?.openaiIdr ?? 0) }}</td>
                    <td class="cf-ka">{{ rupiah(biayaAiSepanjang?.openaiIdr ?? 0) }}</td>
                  </tr>
                  <tr>
                    <td>{{ tcf('pendapatan.biayaAi.claude') }}</td>
                    <td class="cf-ka">{{ rupiah(biayaAiPeriode?.claudeIdr ?? 0) }}</td>
                    <td class="cf-ka">{{ rupiah(biayaAiSepanjang?.claudeIdr ?? 0) }}</td>
                  </tr>
                  <tr>
                    <td>{{ tcf('pendapatan.biayaAi.adminDomi') }}</td>
                    <td class="cf-ka">{{ rupiah(biayaAiPeriode?.adminDomiIdr ?? 0) }}</td>
                    <td class="cf-ka">{{ rupiah(biayaAiSepanjang?.adminDomiIdr ?? 0) }}</td>
                  </tr>
                  <tr>
                    <td class="cf-kuat">{{ tcf('pendapatan.biayaAi.total') }}</td>
                    <td class="cf-ka cf-kuat ca-tone-danger">{{ rupiah(biayaAiPeriode?.totalIdr ?? 0) }}</td>
                    <td class="cf-ka cf-kuat ca-tone-danger">{{ rupiah(biayaAiSepanjang?.totalIdr ?? 0) }}</td>
                  </tr>
                </tbody>
              </CashflowTabel>
            </div>
          </section>
        </div>
      </div>

      <!-- ── TAB 2: Daftar Pesanan Sortable + Responsive ───────────────── -->
      <section v-else-if="q.tab === 'pesanan'" class="ca-console-dialog min-w-0 overflow-hidden" aria-labelledby="cf-pesanan-judul" data-uji="pendapatan-tab-pesanan">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--ca-border)] p-4">
          <h2 id="cf-pesanan-judul" class="font-display text-base font-bold text-[var(--ca-text)]">
            {{ tcf('pendapatan.pesanan.judul') }}
          </h2>
          <div class="flex min-w-0 flex-wrap items-center gap-2">
            <input
              v-model="cariPesanan"
              type="search"
              maxlength="120"
              class="ca-input min-w-0 !w-60 !py-1.5 text-xs"
              :placeholder="tcf('pendapatan.pesanan.cariPlaceholder')"
              :aria-label="tcf('pendapatan.pesanan.cariPlaceholder')"
              data-uji="pendapatan-pesanan-cari"
            >
            <CashflowSegmen :opsi="opsiJenisPesanan" :nilai="filterJenis" :label="tcf('pendapatan.pesanan.saringJenis')" @pilih="(v) => { filterJenis = v }" />
          </div>
        </div>

        <CashflowKeadaan
          v-if="!pesananTampil.length"
          jenis="kosong"
          polos
          icon="lucide:receipt"
          :judul="tcf('pendapatan.pesanan.kosongJudul')"
          :pesan="tcf('pendapatan.pesanan.kosong')"
        />

        <div
          v-else
          class="table-wrapper ca-scrollbar"
          tabindex="0"
          role="region"
          aria-labelledby="cf-pesanan-judul"
          data-uji="pendapatan-pesanan-tabel"
        >
          <table class="cf-tabel cf-stack-tabel">
            <thead>
              <tr>
                <th scope="col" :aria-sort="ariaSortPesanan('waktu')">
                  <button type="button" class="cf-sort-btn" @click="ketukUrutPesanan('waktu')">
                    <span>{{ tcf('pendapatan.pesanan.kolom.waktu') }}</span>
                    <Icon v-if="urutPesananKolom === 'waktu'" :name="urutPesananArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" :aria-sort="ariaSortPesanan('jenis')">
                  <button type="button" class="cf-sort-btn" @click="ketukUrutPesanan('jenis')">
                    <span>{{ tcf('pendapatan.pesanan.kolom.jenis') }}</span>
                    <Icon v-if="urutPesananKolom === 'jenis'" :name="urutPesananArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col">{{ tcf('pendapatan.pesanan.kolom.kode') }}</th>
                <th scope="col" :aria-sort="ariaSortPesanan('pembeli')">
                  <button type="button" class="cf-sort-btn" @click="ketukUrutPesanan('pembeli')">
                    <span>{{ tcf('pendapatan.pesanan.kolom.pembeli') }}</span>
                    <Icon v-if="urutPesananKolom === 'pembeli'" :name="urutPesananArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" class="cf-ka" :aria-sort="ariaSortPesanan('harga')">
                  <button type="button" class="cf-sort-btn ml-auto" @click="ketukUrutPesanan('harga')">
                    <span>{{ tcf('pendapatan.pesanan.kolom.harga') }}</span>
                    <Icon v-if="urutPesananKolom === 'harga'" :name="urutPesananArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" class="cf-ka" :aria-sort="ariaSortPesanan('fee')">
                  <button type="button" class="cf-sort-btn ml-auto" @click="ketukUrutPesanan('fee')">
                    <span>{{ tcf('pendapatan.pesanan.kolom.fee') }}</span>
                    <Icon v-if="urutPesananKolom === 'fee'" :name="urutPesananArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" class="cf-ka" :aria-sort="ariaSortPesanan('bersih')">
                  <button type="button" class="cf-sort-btn ml-auto" @click="ketukUrutPesanan('bersih')">
                    <span>{{ tcf('pendapatan.pesanan.kolom.bersih') }}</span>
                    <Icon v-if="urutPesananKolom === 'bersih'" :name="urutPesananArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </th>
                <th scope="col" :aria-sort="ariaSortPesanan('status')">
                  <button type="button" class="cf-sort-btn" @click="ketukUrutPesanan('status')">
                    <span>{{ tcf('pendapatan.pesanan.kolom.status') }}</span>
                    <Icon v-if="urutPesananKolom === 'status'" :name="urutPesananArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in pesananTampil" :key="p.id">
                <td :data-label="tcf('pendapatan.pesanan.kolom.waktu')" class="whitespace-nowrap text-xs tabular-nums">
                  {{ waktu(p.waktuIso) }}
                </td>
                <td :data-label="tcf('pendapatan.pesanan.kolom.jenis')">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span :class="pillJenisPesanan(p.jenis)" class="!px-2 !py-0.5 text-xs">
                      {{ tcf(`pendapatan.pesanan.jenis.${p.jenis}`) }}
                    </span>
                    <span v-if="p.perpanjangan" class="ca-pill-muted !px-1.5 !py-0 text-[0.6875rem]">{{ tcf('pendapatan.pesanan.perpanjangan') }}</span>
                    <span v-if="p.uji" class="ca-pill-gold !px-1.5 !py-0 text-[0.6875rem]">{{ tcf('pendapatan.pesanan.uji') }}</span>
                  </div>
                  <span class="cf-dua">{{ p.paket }} ({{ p.jalur }})</span>
                </td>
                <td :data-label="tcf('pendapatan.pesanan.kolom.kode')" class="font-mono text-xs [overflow-wrap:anywhere]">
                  {{ p.kodePesanan }}
                </td>
                <td :data-label="tcf('pendapatan.pesanan.kolom.pembeli')">
                  <NuxtLink v-if="p.userId" :to="kePengguna(p.userId)" class="cf-kuat underline-offset-2 hover:underline">
                    {{ p.labelPembeli }}
                  </NuxtLink>
                  <span v-else class="cf-kuat">{{ p.labelPembeli }}</span>
                  <span v-if="p.email && p.email !== p.labelPembeli" class="cf-dua break-all">{{ p.email }}</span>
                </td>
                <td class="cf-ka whitespace-nowrap" :data-label="tcf('pendapatan.pesanan.kolom.harga')">{{ rupiah(p.hargaJualIdr) }}</td>
                <td class="cf-ka whitespace-nowrap text-[var(--ca-muted)]" :data-label="tcf('pendapatan.pesanan.kolom.fee')">{{ rupiah(p.feePlatformEstIdr) }}</td>
                <td class="cf-ka cf-kuat whitespace-nowrap" :data-label="tcf('pendapatan.pesanan.kolom.bersih')">{{ rupiah(p.bersihIdr) }}</td>
                <td :data-label="tcf('pendapatan.pesanan.kolom.status')">
                  <span :class="pillStatusPesanan(p.status)" class="!px-2 !py-0.5 text-xs">{{ p.status }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="pesananTampil.length" class="cf-tabel-kaki">
          <span class="tabular-nums">{{ tcf('pendapatan.pesanan.ditampilkan')(angka(pesananTampil.length)) }}</span>
        </div>
      </section>

      <!-- ── TAB 3: Corong Paywall & Batal Beli ────────────────────────── -->
      <div v-else-if="q.tab === 'paywall'" class="space-y-6" data-uji="pendapatan-tab-paywall">
        <div class="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section class="ca-console-dialog min-w-0 p-5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('pendapatan.paywall.judul') }}</h2>
                <p class="mt-1 text-xs text-[var(--ca-subtle)]">{{ tcf('pendapatan.paywall.ket') }}</p>
              </div>
              <span class="ca-pill-emerald !px-2.5 !py-1 text-xs tabular-nums">
                {{ tcf('pendapatan.paywall.konversi')(formatPersen(analitik.corongPaywall.konversiPersen, bahasa)) }}
              </span>
            </div>
            <div class="mt-4">
              <CashflowBarRows :baris="corongPaywallBaris" :dasar="Math.max(1, analitik.corongPaywall.pembukaLayarOrang, analitik.corongPaywall.proBukaOrang)" />
            </div>
          </section>

          <div class="space-y-6">
            <section class="ca-console-dialog min-w-0 p-5">
              <h2 class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('pendapatan.paywall.asalJudul') }}</h2>
              <div class="mt-4">
                <CashflowBarRows v-if="barisAsalPaywall.length" :baris="barisAsalPaywall" />
                <CashflowKeadaanKosong v-else :pesan="tcf('umum.kosong')" />
              </div>
            </section>
            <section class="ca-console-dialog min-w-0 p-5">
              <h2 class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('pendapatan.paywall.paketJudul') }}</h2>
              <div class="mt-4">
                <CashflowBarRows v-if="barisPaketPaywall.length" :baris="barisPaketPaywall" />
                <CashflowKeadaanKosong v-else :pesan="tcf('umum.kosong')" />
              </div>
            </section>
          </div>
        </div>

        <section class="ca-console-dialog min-w-0 overflow-hidden" aria-labelledby="cf-paywall-batal-judul">
          <div class="border-b border-[color:var(--ca-border)] p-4">
            <h2 id="cf-paywall-batal-judul" class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('pendapatan.paywall.batalJudul') }}</h2>
            <p class="mt-0.5 text-xs text-[var(--ca-subtle)]">{{ tcf('pendapatan.paywall.batalKet') }}</p>
          </div>

          <CashflowKeadaan
            v-if="!batalPaywallTampil.length"
            jenis="kosong"
            polos
            icon="lucide:shield-check"
            :judul="tcf('pendapatan.paywall.kosongJudul')"
            :pesan="tcf('pendapatan.paywall.kosong')"
          />

          <div v-else class="table-wrapper ca-scrollbar" tabindex="0" role="region" aria-labelledby="cf-paywall-batal-judul">
            <table class="cf-tabel cf-stack-tabel">
              <thead>
                <tr>
                  <th scope="col" :aria-sort="ariaSortBatal('waktu')">
                    <button type="button" class="cf-sort-btn" @click="ketukUrutBatal('waktu')">
                      <span>{{ tcf('pendapatan.paywall.kolom.waktu') }}</span>
                      <Icon v-if="urutBatalKolom === 'waktu'" :name="urutBatalArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th scope="col" :aria-sort="ariaSortBatal('pembeli')">
                    <button type="button" class="cf-sort-btn" @click="ketukUrutBatal('pembeli')">
                      <span>{{ tcf('pendapatan.paywall.kolom.pembeli') }}</span>
                      <Icon v-if="urutBatalKolom === 'pembeli'" :name="urutBatalArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th scope="col" :aria-sort="ariaSortBatal('paket')">
                    <button type="button" class="cf-sort-btn" @click="ketukUrutBatal('paket')">
                      <span>{{ tcf('pendapatan.paywall.kolom.paket') }}</span>
                      <Icon v-if="urutBatalKolom === 'paket'" :name="urutBatalArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th scope="col" :aria-sort="ariaSortBatal('hasil')">
                    <button type="button" class="cf-sort-btn" @click="ketukUrutBatal('hasil')">
                      <span>{{ tcf('pendapatan.paywall.kolom.hasil') }}</span>
                      <Icon v-if="urutBatalKolom === 'hasil'" :name="urutBatalArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th scope="col">{{ tcf('pendapatan.paywall.kolom.asal') }}</th>
                  <th scope="col" class="cf-ka" :aria-sort="ariaSortBatal('tx')">
                    <button type="button" class="cf-sort-btn ml-auto" @click="ketukUrutBatal('tx')">
                      <span>{{ tcf('pendapatan.paywall.kolom.tx') }}</span>
                      <Icon v-if="urutBatalKolom === 'tx'" :name="urutBatalArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th scope="col">{{ tcf('pendapatan.paywall.kolom.statusKini') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="b in batalPaywallTampil" :key="b.kunci">
                  <td :data-label="tcf('pendapatan.paywall.kolom.waktu')" class="whitespace-nowrap text-xs tabular-nums">{{ waktu(b.waktuIso) }}</td>
                  <td :data-label="tcf('pendapatan.paywall.kolom.pembeli')">
                    <NuxtLink v-if="b.userId" :to="kePengguna(b.userId)" class="cf-kuat underline-offset-2 hover:underline">{{ b.labelPembeli }}</NuxtLink>
                    <span v-else class="cf-kuat">{{ b.labelPembeli }}</span>
                    <span class="cf-dua font-mono">{{ b.samaran }}</span>
                  </td>
                  <td :data-label="tcf('pendapatan.paywall.kolom.paket')">{{ b.paket }}</td>
                  <td :data-label="tcf('pendapatan.paywall.kolom.hasil')">
                    <span :class="b.hasil === 'batal' ? 'ca-pill-gold' : 'ca-pill-danger'" class="!px-2 !py-0.5 text-xs">{{ b.hasil }}</span>
                  </td>
                  <td :data-label="tcf('pendapatan.paywall.kolom.asal')">{{ b.asalTerakhir }}</td>
                  <td class="cf-ka tabular-nums" :data-label="tcf('pendapatan.paywall.kolom.tx')">{{ angka(b.jumlahTxTotal) }}</td>
                  <td :data-label="tcf('pendapatan.paywall.kolom.statusKini')">
                    <span :class="b.sudahProKini ? 'ca-pill-emerald' : 'ca-pill-muted'" class="!px-2 !py-0.5 text-xs">
                      {{ b.sudahProKini ? tcf('pendapatan.paywall.sudahPro') : tcf('pendapatan.paywall.masihGratis') }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <!-- ── TAB 4: Prospek Kuota 50 Transaksi ─────────────────────────── -->
      <div v-else class="space-y-6" data-uji="pendapatan-tab-prospek">
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <CashflowStatTile icon="lucide:users" warna="sky" :label="tcf('pendapatan.prospek.ubin.mendekati')" :nilai="angka(analitik.prospekKuota.totalMendekati)" />
          <CashflowStatTile icon="lucide:flame" warna="rose" :label="tcf('pendapatan.prospek.ubin.mentok')" :nilai="angka(analitik.prospekKuota.totalMentok)" />
          <CashflowStatTile icon="lucide:eye" warna="amber" :label="tcf('pendapatan.prospek.ubin.bukaPro')" :nilai="angka(analitik.prospekKuota.sudahBukaPro)" />
          <CashflowStatTile
            icon="lucide:gauge"
            warna="netral"
            :label="tcf('pendapatan.prospek.ubin.batas')"
            :nilai="`${angka(analitik.prospekKuota.batasTx)} tx`"
            :keterangan="tcf('pendapatan.prospek.ubin.batasKet')(angka(analitik.prospekKuota.batasJadwal), angka(analitik.prospekKuota.batasRencana))"
          />
        </div>

        <section class="ca-console-dialog min-w-0 overflow-hidden" aria-labelledby="cf-prospek-judul">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[color:var(--ca-border)] p-4">
            <div>
              <h2 id="cf-prospek-judul" class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('pendapatan.prospek.judul') }}</h2>
              <p class="mt-0.5 text-xs text-[var(--ca-subtle)]">{{ tcf('pendapatan.prospek.ket') }}</p>
            </div>
            <span v-if="analitik.prospekKuota.periodeReset" class="text-xs font-semibold tabular-nums text-[var(--ca-muted)]">
              {{ tcf('pendapatan.prospek.resetKet')(tanggalPendek(analitik.prospekKuota.periodeReset, bahasa)) }}
            </span>
          </div>

          <CashflowKeadaan
            v-if="!prospekTampil.length"
            jenis="kosong"
            polos
            icon="lucide:users"
            :judul="tcf('pendapatan.prospek.kosongJudul')"
            :pesan="tcf('pendapatan.prospek.kosong')"
          />

          <div v-else class="table-wrapper ca-scrollbar" tabindex="0" role="region" aria-labelledby="cf-prospek-judul">
            <table class="cf-tabel cf-stack-tabel">
              <thead>
                <tr>
                  <th scope="col" :aria-sort="ariaSortProspek('pembeli')">
                    <button type="button" class="cf-sort-btn" @click="ketukUrutProspek('pembeli')">
                      <span>{{ tcf('pendapatan.prospek.kolom.pembeli') }}</span>
                      <Icon v-if="urutProspekKolom === 'pembeli'" :name="urutProspekArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th scope="col" class="cf-ka" :aria-sort="ariaSortProspek('tx')">
                    <button type="button" class="cf-sort-btn ml-auto" @click="ketukUrutProspek('tx')">
                      <span>{{ tcf('pendapatan.prospek.kolom.kuota') }}</span>
                      <Icon v-if="urutProspekKolom === 'tx'" :name="urutProspekArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th scope="col" :aria-sort="ariaSortProspek('persen')">
                    <button type="button" class="cf-sort-btn" @click="ketukUrutProspek('persen')">
                      <span>{{ tcf('pendapatan.prospek.kolom.persen') }}</span>
                      <Icon v-if="urutProspekKolom === 'persen'" :name="urutProspekArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th scope="col" class="cf-ka" :aria-sort="ariaSortProspek('jadwal')">
                    <button type="button" class="cf-sort-btn ml-auto" @click="ketukUrutProspek('jadwal')">
                      <span>{{ tcf('pendapatan.prospek.kolom.jadwal') }}</span>
                      <Icon v-if="urutProspekKolom === 'jadwal'" :name="urutProspekArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th scope="col" class="cf-ka" :aria-sort="ariaSortProspek('rencana')">
                    <button type="button" class="cf-sort-btn ml-auto" @click="ketukUrutProspek('rencana')">
                      <span>{{ tcf('pendapatan.prospek.kolom.rencana') }}</span>
                      <Icon v-if="urutProspekKolom === 'rencana'" :name="urutProspekArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </th>
                  <th scope="col">{{ tcf('pendapatan.prospek.kolom.minat') }}</th>
                  <th scope="col" :aria-sort="ariaSortProspek('terakhir')">
                    <button type="button" class="cf-sort-btn" @click="ketukUrutProspek('terakhir')">
                      <span>{{ tcf('pendapatan.prospek.kolom.terakhir') }}</span>
                      <Icon v-if="urutProspekKolom === 'terakhir'" :name="urutProspekArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="k in prospekTampil" :key="k.userId || k.samaran">
                  <td :data-label="tcf('pendapatan.prospek.kolom.pembeli')">
                    <NuxtLink v-if="k.userId" :to="kePengguna(k.userId)" class="cf-kuat underline-offset-2 hover:underline">{{ k.labelPembeli }}</NuxtLink>
                    <span v-else class="cf-kuat">{{ k.labelPembeli }}</span>
                    <span class="cf-dua font-mono">{{ k.samaran }}</span>
                  </td>
                  <td class="cf-ka cf-kuat whitespace-nowrap tabular-nums" :data-label="tcf('pendapatan.prospek.kolom.kuota')">
                    {{ angka(k.txPeriodeIni) }} / {{ angka(analitik.prospekKuota.batasTx) }}
                  </td>
                  <td :data-label="tcf('pendapatan.prospek.kolom.persen')">
                    <div class="flex items-center gap-2">
                      <span class="block h-2 w-20 overflow-hidden rounded-full bg-[var(--ca-panel-bg-strong)]">
                        <span
                          class="block h-full rounded-full"
                          :style="{ width: `${k.persenKuota}%`, background: k.persenKuota >= 100 ? 'var(--ca-danger-text)' : 'var(--ca-accent)' }"
                        />
                      </span>
                      <span class="text-xs font-bold tabular-nums">{{ k.persenKuota }}%</span>
                    </div>
                  </td>
                  <td class="cf-ka tabular-nums" :data-label="tcf('pendapatan.prospek.kolom.jadwal')">{{ angka(k.jadwalAktif) }}</td>
                  <td class="cf-ka tabular-nums" :data-label="tcf('pendapatan.prospek.kolom.rencana')">{{ angka(k.rencanaAktif) }}</td>
                  <td :data-label="tcf('pendapatan.prospek.kolom.minat')">
                    <span :class="k.pernahBukaPro ? 'ca-pill-gold' : 'ca-pill-muted'" class="!px-2 !py-0.5 text-xs">
                      {{ k.pernahBukaPro ? tcf('pendapatan.prospek.pernah') : tcf('pendapatan.prospek.belum') }}
                    </span>
                  </td>
                  <td :data-label="tcf('pendapatan.prospek.kolom.terakhir')" class="whitespace-nowrap text-xs tabular-nums">{{ waktu(k.terakhirCatatIso) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.table-wrapper {
  container-type: inline-size;
  overflow-x: auto;
}
.cf-sort-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  border: 0;
  background: transparent;
  padding: 0;
  color: inherit;
  font: inherit;
}
.cf-sort-btn:hover {
  color: var(--ca-text);
}
@container (width < 640px) {
  .cf-stack-tabel thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .cf-stack-tabel,
  .cf-stack-tabel tbody,
  .cf-stack-tabel tr,
  .cf-stack-tabel td {
    display: block;
    width: 100%;
  }
  .cf-stack-tabel tbody tr {
    padding: 0.75rem 1rem;
  }
  .cf-stack-tabel tbody td {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    padding: 0.35rem 0;
    text-align: left;
  }
  .cf-stack-tabel tbody td.cf-ka {
    text-align: left;
  }
  .cf-stack-tabel tbody td::before {
    content: attr(data-label);
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--ca-subtle);
  }
}
</style>
