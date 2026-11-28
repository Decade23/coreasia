<script setup lang="ts">
import { angka } from '~/adapters/cashflow'
import type { RingkasGerai } from '~/adapters/cashflowGerai'
import { tanggalPendek } from '~/adapters/cashflowWaktu'

const props = defineProps<{ ringkas: RingkasGerai }>()
const { tcf, bahasa } = useCashflowI18n()

const tanggal = (v: string) => tanggalPendek(v, bahasa.value)
const nilaiRata = computed(() => props.ringkas.rata === null
  ? tcf('gerai.belumNilai')
  : new Intl.NumberFormat(bahasa.value === 'en' ? 'en' : 'id-ID', { maximumFractionDigits: 2 }).format(props.ringkas.rata))
const harian = computed(() => [...props.ringkas.harian].reverse())
</script>

<template>
  <div class="min-w-0 space-y-6" data-uji="gerai-isi">
    <section class="space-y-3" aria-labelledby="gerai-kondisi">
      <div class="flex flex-wrap items-baseline gap-x-2">
        <h2 id="gerai-kondisi" class="text-base font-semibold">{{ tcf('gerai.kondisi') }}</h2>
        <p v-if="ringkas.hariIni" class="text-sm text-[var(--ca-muted)]">{{ tanggal(ringkas.hariIni) }}</p>
      </div>
      <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <CashflowStatTile icon="lucide:store" warna="emerald" :label="tcf('gerai.gerai')" :nilai="angka(ringkas.gerai)" />
        <CashflowStatTile
          icon="lucide:ticket-check" warna="sky" :label="tcf('gerai.berlaku')" :nilai="angka(ringkas.berlaku)"
          :keterangan="`${tcf('gerai.aktif')} ${angka(ringkas.aktif)}`"
        />
        <CashflowStatTile icon="lucide:users" warna="amber" :label="tcf('gerai.minat')" :nilai="angka(ringkas.minat)" />
        <CashflowStatTile
          icon="lucide:star" warna="netral" :label="tcf('gerai.nilai')" :nilai="nilaiRata"
          :keterangan="tcf('gerai.jumlahNilai')(angka(ringkas.nilai))"
        />
      </div>
    </section>

    <section class="space-y-3" aria-labelledby="gerai-aktivitas">
      <h2 id="gerai-aktivitas" class="text-base font-semibold">{{ tcf('gerai.aktivitas') }}</h2>
      <p v-if="ringkas.dari && ringkas.sampai" class="text-sm text-[var(--ca-muted)]">
        {{ tcf('gerai.rentang')(tanggal(ringkas.dari), tanggal(ringkas.sampai)) }}
      </p>
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <CashflowStatTile icon="lucide:receipt" warna="emerald" :label="tcf('gerai.nota')" :nilai="angka(ringkas.pesanan)" />
        <CashflowStatTile icon="lucide:circle-x" warna="netral" :label="tcf('gerai.batal')" :nilai="angka(ringkas.batal)" />
        <CashflowStatTile class="col-span-2 sm:col-span-1" icon="lucide:link-2" warna="sky" :label="tcf('gerai.dibuka')" :nilai="angka(ringkas.dibuka)" />
      </div>
      <p class="text-sm text-[var(--ca-muted)]">{{ tcf('gerai.simpanLacak') }}</p>
      <details v-if="harian.length" class="space-y-2">
        <summary class="cursor-pointer py-2 text-sm font-semibold">{{ tcf('gerai.harian') }}</summary>
        <CashflowTabel lebar-min="23rem" rapat>
          <thead>
            <tr>
              <th scope="col">{{ tcf('gerai.tanggal') }}</th>
              <th scope="col" class="cf-ka">{{ tcf('gerai.nota') }}</th>
              <th scope="col" class="cf-ka">{{ tcf('gerai.dibuka') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="h in harian" :key="h.tanggal">
              <th scope="row" class="text-left">{{ tanggal(h.tanggal) }}</th>
              <td class="cf-ka">{{ angka(h.pesanan) }}</td>
              <td class="cf-ka">{{ angka(h.dibuka) }}</td>
            </tr>
          </tbody>
        </CashflowTabel>
      </details>
    </section>

    <section class="space-y-3" aria-labelledby="gerai-ragam">
      <h2 id="gerai-ragam" class="text-base font-semibold">{{ tcf('gerai.ragam') }}</h2>
      <CashflowTabel lebar-min="32rem" rapat>
        <thead>
          <tr>
            <th scope="col">{{ tcf('gerai.ragam') }}</th>
            <th scope="col">{{ tcf('gerai.status') }}</th>
            <th scope="col" class="cf-ka">{{ tcf('gerai.jumlah') }}</th>
            <th scope="col" class="cf-ka">{{ tcf('gerai.aktif') }}</th>
            <th scope="col" class="cf-ka">{{ tcf('gerai.berlaku') }}</th>
            <th scope="col" class="cf-ka">{{ tcf('gerai.minat') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in ringkas.ragam" :key="r.ragam">
            <th scope="row" class="text-left">{{ tcf(`gerai.jenis.${r.ragam}`) }}</th>
            <td>{{ tcf(`gerai.kesiapan.${r.status}`) }}</td>
            <td class="cf-ka">{{ angka(r.jumlah) }}</td>
            <td class="cf-ka">{{ angka(r.aktif) }}</td>
            <td class="cf-ka">{{ angka(r.berlaku) }}</td>
            <td class="cf-ka">{{ angka(r.minat) }}</td>
          </tr>
        </tbody>
      </CashflowTabel>
    </section>

    <section class="space-y-3" aria-labelledby="gerai-paket">
      <h2 id="gerai-paket" class="text-base font-semibold">{{ tcf('gerai.paket') }}</h2>
      <CashflowKeadaanKosong v-if="!ringkas.paket.length" :pesan="tcf('gerai.kosongPaket')" icon="lucide:ticket" />
      <CashflowTabel v-else lebar-min="25rem" rapat>
        <thead>
          <tr>
            <th scope="col">{{ tcf('gerai.status') }}</th>
            <th scope="col">{{ tcf('gerai.sumber') }}</th>
            <th scope="col" class="cf-ka">{{ tcf('gerai.jumlah') }}</th>
            <th scope="col" class="cf-ka">{{ tcf('gerai.berlaku') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(p, i) in ringkas.paket" :key="i">
            <th scope="row" class="text-left">{{ tcf(`gerai.statusPaket.${p.status}`) }}</th>
            <td>{{ tcf(`gerai.sumberPaket.${p.sumber}`) }}</td>
            <td class="cf-ka">{{ angka(p.jumlah) }}</td>
            <td class="cf-ka">{{ angka(p.berlaku) }}</td>
          </tr>
        </tbody>
      </CashflowTabel>
    </section>
  </div>
</template>
