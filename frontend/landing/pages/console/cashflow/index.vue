<script setup lang="ts">
/**
 * Ringkasan — menjawab "produk ini hidup atau tidak" dalam lima detik.
 * Satu angka terbesar: ukuran keberhasilan yang disepakati. Semua agregat,
 * tanpa PII, jadi tanpa alasan audit.
 *
 * Ukuran keberhasilan dari admin_ukuran_keberhasilan_v2 (0087): v1 ikut
 * memulangkan email utuh daftar pengecualian — keluarga/rekan pemilik — ke
 * setiap sesi console tanpa alasan, walau halaman ini tidak menampilkannya.
 * v2 hanya mengirim banyaknya; daftar utuhnya dibuka di Sakelar, dengan alasan.
 */
definePageMeta({ layout: 'console', middleware: ['console', 'cashflow-admin'] })
import { keCorong, keKohort, keSeri30Hari, keKeberhasilan, angka, rupiah } from '~/adapters/cashflow'
import type { StatsDTO, Keberhasilan, RetensiDTO, CorongDTO } from '~/adapters/cashflow'
import {
  formatPersen, keAnalitikMonetisasi, keLaporanPendapatan,
  type AnalitikMonetisasi, type LaporanPendapatan,
} from '~/adapters/cashflowPendapatan'
import { kunciKeadaan, namaPanggilan, waktuSapaan, type TingkatWa, type WaktuSapaan } from '~/utils/cashflow/sapaan'
const { tcf, bahasa } = useCashflowI18n()
const api = useCashflowAdmin()
const { memuat, galat, pesanGalat, muat } = useCashflowMuat({ awal: true })

const stats = ref<StatsDTO | null>(null)
const keberhasilan = ref<Keberhasilan | null>(null)
const corong = ref<CorongDTO[]>([])
const retensi = ref<RetensiDTO[]>([])
const pendapatan = shallowRef<LaporanPendapatan | null>(null)
const monetisasi = shallowRef<AnalitikMonetisasi | null>(null)

const muatRingkasan = () => muat(async () => {
  const [s, k, c, r] = await Promise.all([api.stats(), api.ukuranKeberhasilan(), api.corong(90), api.retensi(6)])
  stats.value = s; keberhasilan.value = keKeberhasilan(k); corong.value = c; retensi.value = r
  const [lap, mon] = await Promise.allSettled([
    api.laporanPendapatan(30, true, false),
    api.analitikMonetisasi(30, true, false),
  ])
  pendapatan.value = lap.status === 'fulfilled' ? keLaporanPendapatan(lap.value) : null
  monetisasi.value = mon.status === 'fulfilled' ? keAnalitikMonetisasi(mon.value) : null
})
onMounted(muatRingkasan)

/* Sapaan. Jamnya dibaca sesudah terpasang supaya render server dan peramban sama. */
const { user } = useAdminAuth()
const tingkatWa = ref<TingkatWa | null>(null)
const waktu = ref<WaktuSapaan | null>(null)
onMounted(() => { waktu.value = waktuSapaan(new Date()) })
const sapaan = computed(() => {
  const salam = tcf(`ringkasan.sapaan.${waktu.value ?? 'netral'}`)
  const nama = namaPanggilan(user.value?.full_name)
  return nama ? `${salam}, ${nama}` : salam
})
const keadaan = computed(() => {
  const k = kunciKeadaan({ wa: tingkatWa.value, pengguna: stats.value?.total_pengguna ?? null })
  if (k === 'memuat') return tcf('ringkasan.keadaan.memuat')
  const n = angka(stats.value?.total_pengguna ?? 0)
  return stats.value ? tcf(`ringkasan.keadaan.${k}`)(n) : tcf(`ringkasan.keadaanTanpaAngka.${k === 'angka' ? 'sehat' : k}`)
})

const seri = computed(() => stats.value ? keSeri30Hari(stats.value.transaksi_per_hari) : [])
const titikIsi = computed(() => seri.value.filter(v => v > 0).length)
const langkahCorong = computed(() => keCorong(corong.value).map(l => ({
  label: tcf(`ringkasan.langkah.${l.kunci}`), nilai: l.jumlah, persen: l.persenDariSebelumnya,
})))
const kohort = computed(() => keKohort(retensi.value))
const risikoChurnJumlah = computed(() => monetisasi.value?.pelangganPro.ringkas.risikoChurn ?? pendapatan.value?.proAktif.risikoChurn ?? 0)
const batalPaywallJumlah = computed(() => monetisasi.value?.corongPaywall.percobaanBatal.length ?? 0)
const marginRingkas = computed(() => formatPersen(monetisasi.value?.ringkasProfit.marginPeriodePersen ?? null, bahasa.value))
</script>

<template>
  <div class="space-y-6">
    <!-- Sapaan: satu kalimat menurut jam dan satu kalimat keadaan dari data yang sudah dimuat halaman ini. -->
    <ConsolePageHeader :title="sapaan" :description="keadaan" kicker="CashFlow" ringkas>
      <template #meta><CashflowNav /></template>
      <template #awal><CashflowDomiMaskot :ukuran="72" napas /></template>
    </ConsolePageHeader>

    <CashflowStatusWa ringkas @tingkat="(t) => { tingkatWa = t }" />

    <CashflowKeadaan v-if="memuat" jenis="memuat" :pesan="tcf('umum.memuat')" :baris="4" :kolom="3" />

    <CashflowKeadaan
      v-else-if="galat" jenis="galat" :judul="tcf('umum.galatJudul')" :pesan="pesanGalat ?? ''"
      :rincian="galat.message && galat.message !== pesanGalat ? galat.message : ''"
      :label-ulang="tcf('umum.cobaLagi')" @ulang="muatRingkasan()"
    />

    <template v-else-if="stats && keberhasilan">
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <CashflowStatTile
          utama icon="lucide:target" warna="emerald"
          :label="tcf('ringkasan.keberhasilan')"
          :nilai="angka(keberhasilan.jumlah)" :nilai-mentah="keberhasilan.jumlah" :pembanding="keberhasilan.pembanding"
          :keterangan="tcf('ringkasan.keberhasilanKet')(keberhasilan.pengecualian)"
        />
        <CashflowStatTile icon="lucide:users" warna="amber" :label="tcf('ringkasan.pengguna')" :nilai="angka(stats.total_pengguna)" />
        <CashflowStatTile icon="lucide:layers" warna="sky" :label="tcf('ringkasan.ruang')" :nilai="angka(stats.total_ruang)" />
      </div>

      <!-- Ringkasan Monetisasi & Profit (non-blocking bila RPC tersedia) -->
      <section v-if="pendapatan" class="space-y-3" data-uji="ringkasan-monetisasi">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('ringkasan.monetisasi.judul') }}</h2>
          <div class="flex flex-wrap items-center gap-2">
            <NuxtLink to="/console/cashflow/pendapatan" class="ca-btn-secondary !px-3 !py-1.5 text-xs font-semibold">
              {{ tcf('ringkasan.monetisasi.lihatPendapatan') }}
            </NuxtLink>
            <NuxtLink to="/console/cashflow/asisten" class="ca-btn-secondary !px-3 !py-1.5 text-xs font-semibold">
              {{ tcf('ringkasan.monetisasi.tanyaDomi') }}
            </NuxtLink>
          </div>
        </div>
        <div class="grid gap-4 sm:grid-cols-3">
          <CashflowStatTile
            icon="lucide:wallet"
            warna="amber"
            :label="tcf('ringkasan.monetisasi.omzetJudul')"
            :nilai="rupiah(pendapatan.periode.totalKotor)"
            :keterangan="tcf('ringkasan.monetisasi.omzetKet')(rupiah(pendapatan.kemarin.totalKotor), rupiah(pendapatan.periode.totalBersih))"
          />
          <CashflowStatTile
            icon="lucide:crown"
            warna="sky"
            :label="tcf('ringkasan.monetisasi.mrrJudul')"
            :nilai="rupiah(pendapatan.proAktif.mrrIdr)"
            :keterangan="tcf('ringkasan.monetisasi.mrrKet')(angka(pendapatan.proAktif.berbayarAktif), angka(risikoChurnJumlah))"
          />
          <CashflowStatTile
            icon="lucide:trending-up"
            :warna="pendapatan.periode.profitBersihIdr >= 0 ? 'emerald' : 'rose'"
            :label="tcf('ringkasan.monetisasi.profitJudul')"
            :nilai="rupiah(pendapatan.periode.profitBersihIdr)"
            :keterangan="tcf('ringkasan.monetisasi.profitKet')(rupiah(pendapatan.periode.biayaAiIdr), marginRingkas)"
          />
        </div>
        <div v-if="risikoChurnJumlah > 0 || batalPaywallJumlah > 0" class="grid gap-3 md:grid-cols-2">
          <div
            v-if="risikoChurnJumlah > 0"
            class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[color:var(--ca-danger-border)] bg-[var(--ca-danger-bg)] px-4 py-3 text-xs text-[var(--ca-text)]"
          >
            <span>{{ tcf('ringkasan.monetisasi.awasChurn')(angka(risikoChurnJumlah)) }}</span>
            <NuxtLink to="/console/cashflow/langganan?tab=aktif" class="font-bold underline-offset-2 hover:underline">
              {{ tcf('ringkasan.monetisasi.tinjauChurn') }}
            </NuxtLink>
          </div>
          <div
            v-if="batalPaywallJumlah > 0"
            class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[color:var(--ca-gold-border)] bg-[var(--ca-gold-bg)] px-4 py-3 text-xs text-[var(--ca-text)]"
          >
            <span>{{ tcf('ringkasan.monetisasi.awasBatal')(angka(batalPaywallJumlah)) }}</span>
            <NuxtLink to="/console/cashflow/pendapatan?tab=paywall" class="font-bold underline-offset-2 hover:underline">
              {{ tcf('ringkasan.monetisasi.tinjauPaywall') }}
            </NuxtLink>
          </div>
        </div>
      </section>

      <div class="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section class="ca-console-dialog min-w-0 p-5">
          <h2 class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('ringkasan.perHari') }}</h2>
          <div class="mt-4">
            <CashflowSparkline v-if="titikIsi >= 3" :data="seri" :label="tcf('ringkasan.perHari')" />
            <CashflowKeadaanKosong v-else :pesan="tcf('ringkasan.sedikit')(titikIsi, 3)" icon="lucide:activity" />
          </div>
        </section>
        <section class="ca-console-dialog min-w-0 p-5">
          <h2 class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('ringkasan.aksesCepat') }}</h2>
          <p class="mt-1 text-xs text-[var(--ca-subtle)]">{{ tcf('ringkasan.aksesCepatKet') }}</p>
          <div class="mt-4 divide-y divide-[color:var(--ca-border)]">
            <NuxtLink to="/console/cashflow/pendapatan" class="flex items-center justify-between gap-3 py-3 text-sm font-semibold text-[var(--ca-text)] hover:text-[var(--ca-brand-deep)]">
              {{ tcf('nav.pendapatan') }} <Icon name="lucide:chevron-right" class="h-4 w-4" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink to="/console/cashflow/asisten" class="flex items-center justify-between gap-3 py-3 text-sm font-semibold text-[var(--ca-text)] hover:text-[var(--ca-brand-deep)]">
              {{ tcf('nav.asisten') }} <Icon name="lucide:chevron-right" class="h-4 w-4" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink to="/console/cashflow/hapus-akun" class="flex items-center justify-between gap-3 py-3 text-sm font-semibold text-[var(--ca-text)] hover:text-[var(--ca-brand-deep)]">
              {{ tcf('nav.hapusAkun') }} <Icon name="lucide:chevron-right" class="h-4 w-4" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink to="/console/cashflow/pengguna" class="flex items-center justify-between gap-3 py-3 text-sm font-semibold text-[var(--ca-text)] hover:text-[var(--ca-brand-deep)]">
              {{ tcf('pengguna.daftarJudul') }} <Icon name="lucide:chevron-right" class="h-4 w-4" aria-hidden="true" />
            </NuxtLink>
          </div>
        </section>
      </div>

      <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section class="ca-console-dialog min-w-0 p-5">
          <h2 class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('ringkasan.corong') }}</h2>
          <p class="mt-1 text-xs text-[var(--ca-subtle)]">{{ tcf('ringkasan.corongKet') }}</p>
          <div class="mt-4">
            <CashflowBarRows v-if="langkahCorong.length" :baris="langkahCorong" />
            <CashflowKeadaanKosong v-else :pesan="tcf('umum.kosong')" />
          </div>
        </section>
        <section class="ca-console-dialog min-w-0 p-5">
          <h2 class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('ringkasan.kohort') }}</h2>
          <div class="mt-4">
            <CashflowCohortGrid v-if="kohort.some(k => k.mendaftar > 0)" :baris="kohort" />
            <CashflowKeadaanKosong v-else :pesan="tcf('umum.kosong')" icon="lucide:grid-2x2" />
          </div>
        </section>
      </div>
    </template>
  </div>
</template>
