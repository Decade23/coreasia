<script setup lang="ts">
/**
 * Kesehatan: sebaran versi aplikasi pengguna aktif (admin_versi_aplikasi,
 * 0110), diurutkan SemVer tertinggi ke terendah per kanal build, dengan laci
 * daftar pengguna interaktif saat satu baris versi diketuk.
 *
 * Memuat sendiri: galatnya hanya tampil di sini, ubin dan tabel lain di
 * halaman tetap tampil (KK-14). Laci daftar pengguna memanggil RPC daftar
 * pengguna berjenjang (v5 -> v4 -> v3) dengan p_alasan: null (tersamar, T0,
 * tanpa baris audit) dan jatuh anggun ke keadaan belum-aktif bila RPC belum
 * tersedia di server.
 */
import { angka, kePengguna, type DaftarPenggunaDTO, type Pengguna } from '~/adapters/cashflow'
import { jumlahHalaman } from '~/adapters/cashflowDaftar'
import { bacaDaftarV5 } from '~/adapters/cashflowPenggunaKolom'
import {
  RENTANG_HARI, cocokPenggunaSebaran, keSebaranVersi, kueriSaringVersi,
  type BarisSebaran, type SebaranVersi,
} from '~/adapters/cashflowVersi'

const PER_HAL_VERSI = 20

const props = defineProps<{ hari: number }>()
const emit = defineEmits<{ 'update:hari': [hari: number] }>()
const { tcf, bahasa, formatTanggal } = useCashflowI18n()
const api = useCashflowAdmin()
const { memuat, pesanGalat, muat, batal } = useCashflowMuat({ awal: true })
const laciMuat = useCashflowMuat()

const data = shallowRef<SebaranVersi | null>(null)
const muatData = () => muat(async (terbaru) => {
  const d = keSebaranVersi(await api.versiAplikasi(props.hari))
  if (terbaru()) data.value = d
})
onMounted(muatData)
watch(() => props.hari, muatData)
onBeforeUnmount(() => { batal(); laciMuat.batal() })

const opsi = computed(() => RENTANG_HARI.map(h => ({ nilai: String(h), label: tcf('umum.hari')(h) as string })))
const pilih = (v: string) => emit('update:hari', Number(v))
const tanggal = (iso: string) => (iso ? formatTanggal(iso) : '-')

// ── Laci drill-down pengguna per versi ───────────────────────────────────
const terpilih = shallowRef<BarisSebaran | null>(null)
const tanpaTimLaci = ref(false)
const halLaci = ref(1)
const serverV5 = ref<boolean | null>(null)
const serverV4 = ref<boolean | null>(null)
const daftarLaci = shallowRef<{ baris: Pengguna[]; total: number } | null>(null)

const kueriVersiAktif = computed(() => (terpilih.value ? kueriSaringVersi(terpilih.value) : null))
const laciBelumAktif = computed(() => laciMuat.galat.value?.jenis === 'belum-aktif')
const judulLaci = computed(() => {
  const b = terpilih.value
  if (!b) return ''
  return tcf('kesehatan.versi.laciJudul')(b.versi || String(b.kode), tcf(`kesehatan.versi.build.${b.build}`) as string) as string
})
const jumlahHalLaci = computed(() => jumlahHalaman(daftarLaci.value?.total ?? 0, PER_HAL_VERSI))
const kePengguna360 = (id: string) => `/console/cashflow/pengguna/${id}`

async function panggilDaftarVersi(kueriVersi: string, hal: number, tanpaTim: boolean): Promise<{ dto: DaftarPenggunaDTO; dariV4AtauV5: boolean }> {
  const dasar = {
    limit: PER_HAL_VERSI,
    offset: (Math.max(1, hal) - 1) * PER_HAL_VERSI,
    cari: '',
    segmen: 'semua',
    urut: 'aktif',
    arah: 'desc',
    bahasa: bahasa.value,
    alasan: null,
  }
  const filterLengkap: Record<string, string> = {
    versi: kueriVersi,
    ...(tanpaTim ? { internal: 'tidak' } : {}),
  }
  const filterV3: Record<string, string> = { versi: kueriVersi }
  let pakaiV4 = true
  const { hasil, v5 } = await bacaDaftarV5({
    kenalV5: serverV5.value,
    butuh: false,
    v5: () => api.daftarPenggunaHalamanV5({ ...dasar, filter: filterLengkap }),
    lama: async () => {
      if (serverV4.value !== false) {
        try {
          const d4 = await api.daftarPenggunaHalamanV4({ ...dasar, filter: filterLengkap })
          serverV4.value = true
          return d4
        } catch (e) {
          if ((e as { jenis?: unknown } | null)?.jenis !== 'belum-aktif') throw e
          serverV4.value = false
        }
      }
      pakaiV4 = false
      return api.daftarPenggunaHalaman({ ...dasar, filter: filterV3 })
    },
  })
  serverV5.value = v5
  if (v5) serverV4.value = true
  if (!hasil) throw Object.assign(new Error('belum-aktif'), { jenis: 'belum-aktif' })
  return { dto: hasil, dariV4AtauV5: v5 || pakaiV4 }
}

const muatLaci = () => {
  const baris = terpilih.value
  const kueri = kueriVersiAktif.value
  if (!baris || !kueri) {
    laciMuat.pakaiSimpanan()
    daftarLaci.value = null
    return Promise.resolve(false)
  }
  const hal = halLaci.value
  const tanpaTim = tanpaTimLaci.value
  return laciMuat.muat(async (terbaru) => {
    const { dto, dariV4AtauV5 } = await panggilDaftarVersi(kueri, hal, tanpaTim)
    if (!terbaru()) return
    let dipetakan = (dto.baris ?? []).map(d => kePengguna(d, bahasa.value))
    // Jaring pengaman di sisi klien agar pencocokan substring ILIKE di server selalu presisi SemVer.
    dipetakan = dipetakan.filter(p => cocokPenggunaSebaran(p, baris) && (!tanpaTim || dariV4AtauV5 || !p.tim))
    const totalAsli = Number(dto.total ?? dipetakan.length)
    const selisihHalaman = Math.max(0, (dto.baris?.length ?? 0) - dipetakan.length)
    const total = Math.max(dipetakan.length, totalAsli - selisihHalaman)
    const maks = jumlahHalaman(total, PER_HAL_VERSI)
    if (total > 0 && hal > maks) {
      halLaci.value = maks
      return
    }
    daftarLaci.value = { baris: dipetakan, total }
  })
}

const bukaBaris = (b: BarisSebaran) => {
  const sama = terpilih.value?.kunci === b.kunci
  terpilih.value = b
  if (!sama) {
    halLaci.value = 1
    daftarLaci.value = null
  }
  void muatLaci()
}

const tutupLaci = () => {
  laciMuat.batal()
  terpilih.value = null
  daftarLaci.value = null
}

const balikTanpaTimLaci = () => {
  tanpaTimLaci.value = !tanpaTimLaci.value
  halLaci.value = 1
  void muatLaci()
}

const gantiHalLaci = (h: number) => {
  halLaci.value = h
  void muatLaci()
}

defineExpose({ data, terpilih, daftarLaci, muatData, bukaBaris, tutupLaci, balikTanpaTimLaci })
</script>

<template>
  <section class="ca-console-dialog p-5" aria-labelledby="cf-sebaran-judul" data-uji="sebaran-versi">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="max-w-2xl">
        <h2 id="cf-sebaran-judul" class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('kesehatan.versi.judul') }}</h2>
        <p class="mt-1 text-xs text-[var(--ca-subtle)]">{{ tcf('kesehatan.versi.ket') }}</p>
      </div>
      <CashflowSegmen :opsi="opsi" :nilai="String(hari)" :label="tcf('umum.rentangHari')" @pilih="pilih" />
    </div>

    <p v-if="pesanGalat" class="mt-3 text-sm ca-tone-danger" role="alert">{{ pesanGalat }}</p>
    <CashflowKeadaan v-else-if="memuat && !data" class="mt-4" jenis="memuat" polos :pesan="tcf('umum.memuat')" :baris="4" :kolom="4" />
    <template v-else-if="data">
      <div class="mt-4 grid gap-4 sm:grid-cols-3" :class="memuat ? 'opacity-60' : ''">
        <CashflowStatTile icon="lucide:smartphone" warna="sky" :label="tcf('kesehatan.versi.aktif')(data.hari)" :nilai="angka(data.aktif)" />
        <CashflowStatTile
          icon="lucide:badge-check" warna="emerald" :label="tcf('kesehatan.versi.diketahui')" :nilai="angka(data.diketahui)"
          :keterangan="data.persen == null ? '' : tcf('kesehatan.versi.persen')(data.persen)"
        />
        <CashflowStatTile
          v-if="data.terbaruPlay != null && data.diBawahTerbaru != null"
          icon="lucide:arrow-down-circle" warna="amber" :label="tcf('kesehatan.versi.diBawah')" :nilai="angka(data.diBawahTerbaru)"
          :keterangan="tcf('kesehatan.versi.diBawahKet')(data.terbaruPlay)"
        />
      </div>

      <CashflowKeadaanKosong v-if="!data.aktif" class="mt-4" :pesan="tcf('kesehatan.versi.kosong')" icon="lucide:smartphone" />
      <div v-else class="mt-4 overflow-x-auto">
        <table class="w-full min-w-[34rem] text-sm">
          <thead><tr class="cf-kepala-polos text-left">
            <th class="py-2 pr-3">{{ tcf('kesehatan.versi.kolom.versi') }}</th>
            <th class="py-2 px-3">{{ tcf('kesehatan.versi.kolom.kode') }}</th>
            <th class="py-2 px-3">{{ tcf('kesehatan.versi.kolom.build') }}</th>
            <th class="py-2 px-3 text-right">{{ tcf('kesehatan.versi.kolom.pengguna') }}</th>
            <th class="py-2 px-3 text-right">{{ tcf('kesehatan.versi.kolom.luar') }}</th>
            <th class="py-2 pl-3">{{ tcf('kesehatan.versi.kolom.terakhir') }}</th>
          </tr></thead>
          <tbody>
            <tr
              v-for="b in data.baris" :key="b.kunci"
              class="cf-versi-baris border-t border-[color:var(--ca-border)] text-[var(--ca-text)] transition-colors hover:bg-[var(--ca-panel-bg-strong)]"
              :class="{ 'cf-versi-terpilih': terpilih?.kunci === b.kunci }"
              :data-versi-baris="b.kunci"
              @click="bukaBaris(b)"
            >
              <td class="py-1.5 pr-3 tabular-nums">
                <button
                  type="button"
                  class="cf-versi-tombol"
                  :aria-expanded="terpilih?.kunci === b.kunci"
                  :aria-label="tcf('kesehatan.versi.bukaDaftar')(b.versi || String(b.kode), tcf(`kesehatan.versi.build.${b.build}`) as string, angka(b.pengguna))"
                  data-uji="sebaran-versi-buka"
                  @click.stop="bukaBaris(b)"
                >
                  <Icon name="lucide:chevron-right" class="h-4 w-4 shrink-0 text-[var(--ca-subtle)]" aria-hidden="true" />
                  <span>{{ b.versi || '-' }}</span>
                </button>
              </td>
              <td class="py-1.5 px-3 font-mono text-xs">{{ b.kode }}</td>
              <td class="py-1.5 px-3">{{ tcf(`kesehatan.versi.build.${b.build}`) }}</td>
              <td class="py-1.5 px-3 text-right font-semibold tabular-nums">{{ angka(b.pengguna) }}</td>
              <td class="py-1.5 px-3 text-right tabular-nums">{{ angka(b.penggunaLuar) }}</td>
              <td class="py-1.5 pl-3 whitespace-nowrap text-xs text-[var(--ca-subtle)]">{{ tanggal(b.terakhirIso) }}</td>
            </tr>
            <tr v-if="data.takTahu.pengguna > 0" class="border-t border-[color:var(--ca-border)] text-[var(--ca-muted)]" data-uji="versi-tak-tahu">
              <td class="py-1.5 pr-3" colspan="3">{{ tcf('kesehatan.versi.takTahu') }}</td>
              <td class="py-1.5 px-3 text-right tabular-nums">{{ angka(data.takTahu.pengguna) }}</td>
              <td class="py-1.5 px-3 text-right tabular-nums">{{ angka(data.takTahu.penggunaLuar) }}</td>
              <td class="py-1.5 pl-3 text-xs">-</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <CashflowLaci :show="!!terpilih" :judul="judulLaci" @close="tutupLaci">
      <div v-if="terpilih" class="space-y-4" data-uji="sebaran-versi-laci">
        <div class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg-strong)] p-3.5 text-xs text-[var(--ca-muted)]" data-uji="sebaran-versi-ringkas">
          <p class="font-semibold text-[var(--ca-text)]">
            {{ tcf('kesehatan.versi.laciRingkas')(terpilih.kode, angka(terpilih.pengguna), angka(terpilih.penggunaLuar)) }}
          </p>
          <p class="mt-1 text-[var(--ca-subtle)]">{{ tcf('kesehatan.versi.daftarKet') }}</p>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            role="switch"
            :aria-checked="tanpaTimLaci"
            class="ca-btn-secondary inline-flex items-center gap-2 !px-3 !py-1.5 text-xs"
            data-uji="sebaran-versi-tanpa-tim"
            @click="balikTanpaTimLaci"
          >
            <Icon :name="tanpaTimLaci ? 'lucide:check-circle-2' : 'lucide:circle'" class="h-3.5 w-3.5" aria-hidden="true" />
            <span>{{ tcf('kesehatan.versi.tanpaTim') }}</span>
          </button>
          <NuxtLink
            to="/console/cashflow/pengguna"
            class="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ca-text)] underline-offset-2 hover:underline"
          >
            <span>{{ tcf('kesehatan.versi.kePengguna') }}</span>
            <Icon name="lucide:arrow-up-right" class="h-3.5 w-3.5" aria-hidden="true" />
          </NuxtLink>
        </div>

        <CashflowKeadaan
          v-if="!kueriVersiAktif"
          jenis="kosong" polos :maskot="false" icon="lucide:smartphone"
          :judul="tcf('kesehatan.versi.tanpaNamaJudul')"
          :pesan="tcf('kesehatan.versi.tanpaNamaKet')(terpilih.kode)"
        />
        <CashflowKeadaan
          v-else-if="laciBelumAktif"
          jenis="belum-aktif" polos
          :judul="tcf('kesehatan.versi.belumAktifJudul')"
          :pesan="tcf('kesehatan.versi.belumAktifKet')"
        />
        <CashflowKeadaan
          v-else-if="laciMuat.pesanGalat.value"
          jenis="galat" polos
          :judul="tcf('umum.galatJudul')"
          :pesan="laciMuat.pesanGalat.value"
          :label-ulang="tcf('umum.cobaLagi')"
          :sibuk="laciMuat.memuat.value"
          @ulang="muatLaci()"
        />
        <CashflowKeadaan
          v-else-if="laciMuat.memuat.value && !daftarLaci"
          jenis="memuat" polos
          :pesan="tcf('umum.memuat')"
          :baris="4" :kolom="2"
        />
        <CashflowKeadaan
          v-else-if="daftarLaci && !daftarLaci.baris.length"
          jenis="kosong" polos :maskot="false" icon="lucide:users"
          :judul="tcf('umum.kosongJudul')"
          :pesan="tcf('kesehatan.versi.daftarKosong')"
        />
        <div v-else-if="daftarLaci" class="space-y-3" :class="laciMuat.memuat.value ? 'opacity-60' : ''" data-uji="sebaran-versi-daftar">
          <ul class="divide-y divide-[color:var(--ca-border)] rounded-xl border border-[color:var(--ca-border)]">
            <li v-for="u in daftarLaci.baris" :key="u.id" class="relative px-3.5 py-2.5 transition-colors hover:bg-[var(--ca-panel-bg-strong)]">
              <div class="flex items-start justify-between gap-2">
                <NuxtLink
                  :to="kePengguna360(u.id)"
                  class="cf-kuat min-w-0 break-all text-sm underline-offset-2 hover:underline after:absolute after:inset-0"
                  :aria-label="tcf('kesehatan.versi.bukaPengguna')(u.emailTersamar)"
                >{{ u.emailTersamar }}</NuxtLink>
                <span v-if="u.tim" class="ca-pill-info shrink-0 !px-2 !py-0.5 text-[0.68rem]">{{ tcf('pengguna.domi.tim') }}</span>
              </div>
              <p class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[var(--ca-subtle)] tabular-nums">
                <span v-if="u.labelVersi">{{ u.labelVersi }}</span>
                <span>{{ tcf('kesehatan.versi.aktifPada')(u.aktivitasTerakhir) }}</span>
                <span>{{ tcf('kesehatan.versi.daftarPada')(u.daftar) }}</span>
              </p>
            </li>
          </ul>
          <CashflowHalaman
            v-if="jumlahHalLaci > 1"
            :hal="halLaci"
            :jumlah-halaman="jumlahHalLaci"
            :total="daftarLaci.total"
            :per="PER_HAL_VERSI"
            :memuat="laciMuat.memuat.value"
            @ganti="gantiHalLaci"
          />
        </div>
      </div>
    </CashflowLaci>
  </section>
</template>

<style scoped>
.cf-versi-baris {
  cursor: pointer;
}
.cf-versi-terpilih {
  background: var(--ca-panel-bg-strong);
  box-shadow: inset 3px 0 0 var(--ca-accent);
}
.cf-versi-tombol {
  display: inline-flex;
  min-height: 1.75rem;
  align-items: center;
  gap: 0.375rem;
  border-radius: 0.375rem;
  text-align: left;
  font-weight: 600;
  color: var(--ca-text);
}
.cf-versi-tombol:focus-visible {
  outline: 2px solid var(--ca-accent);
  outline-offset: 2px;
}
</style>
