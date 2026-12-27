<script setup lang="ts">
/**
 * Panel Pelanggan Pro Aktif & Risiko Churn di halaman /console/cashflow/langganan.
 *
 * Memakai tabel semantik di dalam .table-wrapper (@container card-stack < 640px)
 * dengan kepala kolom sortable (aria-sort + Intl.Collator + nilai numerik mentah).
 */
import { angka, rupiah } from '~/adapters/cashflow'
import { alasanTampil } from '~/adapters/cashflowLangganan'
import {
  urutPelangganPro,
  type ArahUrut,
  type KolomUrutPelangganPro,
  type PelangganProAktif,
  type PelangganProRingkas,
  type ProAktifRingkas,
} from '~/adapters/cashflowPendapatan'
import { tanggalPendek } from '~/adapters/cashflowWaktu'

const props = defineProps<{
  ringkas: PelangganProRingkas
  proAktif: ProAktifRingkas
  daftar: readonly PelangganProAktif[]
}>()

const { tcf, bahasa } = useCashflowI18n()

const saring = ref<'semua' | 'churn'>('semua')
const urutKolom = ref<KolomUrutPelangganPro>('sisa_hari')
const urutArah = ref<ArahUrut>('asc')

const opsiSaring = computed(() => [
  { nilai: 'semua' as const, label: tcf('langganan.aktif.saring.semua') as string, jumlah: props.daftar.length },
  {
    nilai: 'churn' as const,
    label: tcf('langganan.aktif.saring.churn') as string,
    jumlah: props.daftar.filter(d => d.risikoChurn).length,
    nada: 'awas' as const,
  },
])

const barisTampil = computed(() => {
  const sumber = saring.value === 'churn' ? props.daftar.filter(d => d.risikoChurn) : props.daftar
  return urutPelangganPro(sumber, urutKolom.value, urutArah.value, bahasa.value)
})

const ketukUrut = (kolom: KolomUrutPelangganPro) => {
  if (urutKolom.value === kolom) {
    urutArah.value = urutArah.value === 'asc' ? 'desc' : 'asc'
  } else {
    urutKolom.value = kolom
    urutArah.value = kolom === 'pembeli' || kolom === 'sisa_hari' ? 'asc' : 'desc'
  }
}

const ariaSort = (kolom: KolomUrutPelangganPro): 'ascending' | 'descending' | 'none' => {
  if (urutKolom.value !== kolom) return 'none'
  return urutArah.value === 'asc' ? 'ascending' : 'descending'
}

const labelAlasan = (kode: string | null) => {
  if (!kode) return null
  const tampil = alasanTampil(kode)
  return tampil ? tcf(`langganan.alasan.${tampil}`) : kode
}

const labelPaket = (paket: string) => {
  if (paket === 'bulanan' || paket === 'triwulan' || paket === 'tahunan') {
    return tcf(`langganan.paket.${paket}`)
  }
  return paket
}

const kePengguna = (uid: string) => `/console/cashflow/pengguna/${uid}`
</script>

<template>
  <div class="space-y-5" data-uji="langganan-aktif-panel">
    <p class="max-w-3xl text-sm text-[var(--ca-muted)]">{{ tcf('langganan.aktif.ket') }}</p>

    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <CashflowStatTile
        icon="lucide:crown"
        warna="emerald"
        :label="tcf('langganan.aktif.ubin.berbayar')"
        :nilai="angka(ringkas.berbayarAktif)"
      />
      <CashflowStatTile
        icon="lucide:repeat"
        warna="sky"
        :label="tcf('langganan.aktif.ubin.autoRenew')"
        :nilai="angka(ringkas.autoRenewAktif)"
      />
      <CashflowStatTile
        icon="lucide:alert-triangle"
        :warna="ringkas.risikoChurn > 0 ? 'rose' : 'netral'"
        :label="tcf('langganan.aktif.ubin.churn')"
        :nilai="angka(ringkas.risikoChurn)"
      />
      <CashflowStatTile
        icon="lucide:wallet"
        warna="amber"
        :label="tcf('langganan.aktif.ubin.mrr')"
        :nilai="rupiah(proAktif.mrrIdr)"
        :keterangan="tcf('langganan.aktif.ubin.mrrKet')(rupiah(proAktif.bersihBulananIdr))"
      />
      <CashflowStatTile
        icon="lucide:award"
        warna="netral"
        :label="tcf('langganan.aktif.ubin.lainnya')"
        :nilai="angka(ringkas.pelopor + ringkas.adminManual)"
        :keterangan="tcf('langganan.aktif.ubin.lainnyaKet')(angka(ringkas.pelopor), angka(ringkas.adminManual))"
      />
    </div>

    <section class="ca-console-dialog min-w-0 overflow-hidden" aria-labelledby="cf-pro-aktif-judul">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--ca-border)] p-4">
        <h2 id="cf-pro-aktif-judul" class="font-display text-base font-bold text-[var(--ca-text)]">
          {{ tcf('langganan.aktif.daftarJudul') }}
        </h2>
        <CashflowSegmen :opsi="opsiSaring" :nilai="saring" :label="tcf('langganan.aktif.saringLabel')" @pilih="(v) => { saring = v }" />
      </div>

      <CashflowKeadaan
        v-if="!barisTampil.length"
        jenis="kosong"
        polos
        icon="lucide:crown"
        :judul="tcf('langganan.aktif.kosongJudul')"
        :pesan="tcf('langganan.aktif.kosong')"
      />

      <div
        v-else
        class="table-wrapper ca-scrollbar"
        tabindex="0"
        role="region"
        aria-labelledby="cf-pro-aktif-judul"
        data-uji="langganan-aktif-tabel"
      >
        <table class="cf-tabel cf-stack-tabel">
          <thead>
            <tr>
              <th scope="col" :aria-sort="ariaSort('pembeli')">
                <button type="button" class="cf-sort-btn" @click="ketukUrut('pembeli')">
                  <span>{{ tcf('langganan.aktif.kolom.pembeli') }}</span>
                  <Icon v-if="urutKolom === 'pembeli'" :name="urutArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" :aria-sort="ariaSort('paket')">
                <button type="button" class="cf-sort-btn" @click="ketukUrut('paket')">
                  <span>{{ tcf('langganan.aktif.kolom.paket') }}</span>
                  <Icon v-if="urutKolom === 'paket'" :name="urutArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" class="cf-ka" :aria-sort="ariaSort('harga')">
                <button type="button" class="cf-sort-btn ml-auto" @click="ketukUrut('harga')">
                  <span>{{ tcf('langganan.aktif.kolom.harga') }}</span>
                  <Icon v-if="urutKolom === 'harga'" :name="urutArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" :aria-sort="ariaSort('sisa_hari')">
                <button type="button" class="cf-sort-btn" @click="ketukUrut('sisa_hari')">
                  <span>{{ tcf('langganan.aktif.kolom.status') }}</span>
                  <Icon v-if="urutKolom === 'sisa_hari'" :name="urutArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" :aria-sort="ariaSort('mulai')">
                <button type="button" class="cf-sort-btn" @click="ketukUrut('mulai')">
                  <span>{{ tcf('langganan.aktif.kolom.berlaku') }}</span>
                  <Icon v-if="urutKolom === 'mulai'" :name="urutArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" class="cf-ka" :aria-sort="ariaSort('tx')">
                <button type="button" class="cf-sort-btn ml-auto" @click="ketukUrut('tx')">
                  <span>{{ tcf('langganan.aktif.kolom.aktivitas') }}</span>
                  <Icon v-if="urutKolom === 'tx'" :name="urutArah === 'asc' ? 'lucide:arrow-up' : 'lucide:arrow-down'" class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in barisTampil" :key="p.userId || p.samaran">
              <td :data-label="tcf('langganan.aktif.kolom.pembeli')">
                <NuxtLink v-if="p.userId" :to="kePengguna(p.userId)" class="cf-kuat underline-offset-2 hover:underline">
                  {{ p.labelPembeli }}
                </NuxtLink>
                <span v-else class="cf-kuat">{{ p.labelPembeli }}</span>
                <span v-if="p.email && p.email !== p.labelPembeli" class="cf-dua break-all">{{ p.email }}</span>
                <span class="cf-dua font-mono">{{ p.samaran }}</span>
              </td>
              <td :data-label="tcf('langganan.aktif.kolom.paket')">
                <span class="font-semibold text-[var(--ca-text)]">{{ labelPaket(p.basePlanId) }}</span>
                <span v-if="p.offerId" class="cf-dua">{{ p.offerId }}</span>
              </td>
              <td class="cf-ka" :data-label="tcf('langganan.aktif.kolom.harga')">
                <span class="cf-kuat whitespace-nowrap">{{ rupiah(p.hargaIdr) }}</span>
                <span class="cf-dua whitespace-nowrap">{{ tcf('langganan.aktif.bersihLabel')(rupiah(p.bersihIdr)) }}</span>
              </td>
              <td :data-label="tcf('langganan.aktif.kolom.status')">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span :class="p.risikoChurn ? 'ca-pill-danger' : 'ca-pill-emerald'" class="!px-2 !py-0.5 text-xs">
                    {{ p.risikoChurn ? tcf('langganan.aktif.risikoLencana') : tcf('langganan.aktif.autoRenewLencana') }}
                  </span>
                  <span class="text-xs font-semibold tabular-nums text-[var(--ca-muted)]">
                    {{ tcf('langganan.aktif.sisaHari')(p.sisaHari) }}
                  </span>
                </div>
                <p v-if="p.batalAlasan || p.batalAlasanTeks" class="mt-1 text-xs text-[var(--ca-muted)] [overflow-wrap:anywhere]">
                  {{ labelAlasan(p.batalAlasan) }}<template v-if="p.batalAlasanTeks"> - {{ p.batalAlasanTeks }}</template>
                </p>
              </td>
              <td :data-label="tcf('langganan.aktif.kolom.berlaku')" class="whitespace-nowrap text-xs tabular-nums">
                <span>{{ tanggalPendek(p.mulaiIso, bahasa) }}</span>
                <span class="cf-dua">{{ tanggalPendek(p.berakhirIso, bahasa) }}</span>
              </td>
              <td class="cf-ka" :data-label="tcf('langganan.aktif.kolom.aktivitas')">
                <span class="font-semibold tabular-nums">{{ tcf('langganan.aktif.txLabel')(angka(p.jumlahTxTotal)) }}</span>
                <span v-if="p.terakhirCatatIso" class="cf-dua whitespace-nowrap">{{ tanggalPendek(p.terakhirCatatIso, bahasa) }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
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
