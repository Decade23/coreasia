<script setup lang="ts">
/**
 * Bagian atas halaman Langganan: tiga ubin (dibatalkan, masih berhak, aktif
 * lagi), lalu rekap per alasan survei Google dan per jenis pembatalan.
 * Angkanya dari server, untuk seluruh rentang hari yang dipilih (bukan hanya
 * baris yang tampil), tanpa pembelian uji dan tanpa pergantian paket.
 *
 * Survei Google hanya muncul saat pengguna membatalkan sendiri, jadi persen
 * alasan dihitung dari pembatalan oleh pengguna, bukan dari semua pembatalan.
 *
 * Kode alasan yang belum dikenal sudah digabung adapter ke "Alasan lain (kode
 * baru)", jadi tidak ada kode Google mentah yang tampil.
 *
 * Hanya menampilkan; halaman yang memanggil server.
 */
import { angka } from '~/adapters/cashflow'
import { persenDari, type RekapLangganan } from '~/adapters/cashflowLangganan'

const props = defineProps<{ rekap: RekapLangganan; hari: string }>()
const { tcf } = useCashflowI18n()

const KET_ALASAN = new Set(['tanpa_survei', 'kode_baru'])
const barisAlasan = computed(() => props.rekap.perAlasan.map(a => ({
  label: tcf(`langganan.alasan.${a.alasan}`) as string,
  nilai: a.jumlah,
  persen: persenDari(a.jumlah, props.rekap.olehPengguna),
  ...(KET_ALASAN.has(a.alasan) ? { keterangan: tcf(`langganan.alasanKet.${a.alasan}`) as string } : {}),
})))
const dasarAlasan = computed(() => Math.max(1, ...props.rekap.perAlasan.map(a => a.jumlah)))
const barisJenis = computed(() => props.rekap.perJenis.map(j => ({
  label: tcf(`langganan.jenis.${j.jenis}`) as string,
  nilai: j.jumlah,
  persen: persenDari(j.jumlah, props.rekap.total),
  keterangan: tcf(`langganan.jenisKet.${j.jenis}`) as string,
})))
const dasarJenis = computed(() => Math.max(1, ...props.rekap.perJenis.map(j => j.jumlah)))
</script>

<template>
  <section class="space-y-4" :aria-label="tcf('langganan.judul')" data-uji="langganan-ringkas">
    <div class="grid gap-4 sm:grid-cols-3">
      <CashflowStatTile
        icon="lucide:calendar-x" warna="rose" :label="tcf('langganan.ubin.total')"
        :nilai="angka(rekap.total)" :keterangan="tcf('langganan.ubin.totalKet')(hari)"
      />
      <CashflowStatTile
        icon="lucide:hourglass" warna="amber" :label="tcf('langganan.ubin.masihBerhak')"
        :nilai="angka(rekap.masihBerhak)" :keterangan="tcf('langganan.ubin.masihBerhakKet')"
      />
      <CashflowStatTile
        icon="lucide:undo-2" warna="emerald" :label="tcf('langganan.ubin.dipulihkan')"
        :nilai="angka(rekap.dipulihkan)" :keterangan="tcf('langganan.ubin.dipulihkanKet')"
      />
    </div>

    <!-- Tanpa pembatalan, kedua rekap tidak punya isi: daftar di bawah yang menjelaskan kosongnya. -->
    <div v-if="rekap.total" class="grid gap-4 lg:grid-cols-2">
      <section class="ca-console-dialog min-w-0 p-4" aria-labelledby="cf-langganan-alasan" data-uji="langganan-per-alasan">
        <h2 id="cf-langganan-alasan" class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('langganan.perAlasan') }}</h2>
        <p v-if="rekap.olehPengguna" class="mt-1 text-xs text-[var(--ca-muted)]">{{ tcf('langganan.perAlasanKet')(angka(rekap.olehPengguna)) }}</p>
        <div class="mt-4">
          <CashflowBarRows v-if="barisAlasan.length" :baris="barisAlasan" :dasar="dasarAlasan" />
          <p v-else class="text-sm text-[var(--ca-muted)]">{{ tcf('langganan.kosongRekap') }}</p>
        </div>
      </section>
      <section class="ca-console-dialog min-w-0 p-4" aria-labelledby="cf-langganan-jenis" data-uji="langganan-per-jenis">
        <h2 id="cf-langganan-jenis" class="font-display text-base font-bold text-[var(--ca-text)]">{{ tcf('langganan.perJenis') }}</h2>
        <div class="mt-4">
          <CashflowBarRows :baris="barisJenis" :dasar="dasarJenis" />
        </div>
      </section>
    </div>

    <p class="flex items-start gap-2 text-xs text-[var(--ca-muted)]" data-uji="langganan-catatan">
      <Icon name="lucide:info" class="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ca-subtle)]" aria-hidden="true" />
      <span>{{ tcf('langganan.catatan') }}</span>
    </p>
  </section>
</template>
