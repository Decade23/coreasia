<script setup lang="ts">
/**
 * Grafik SVG dua seri harian: Omzet Bersih (batang) vs Biaya API AI (garis).
 * Memakai token warna tema sepenuhnya, tanpa pustaka grafik tambahan.
 */
import { rupiah } from '~/adapters/cashflow'
import type { HarianPendapatan } from '~/adapters/cashflowPendapatan'
import { tanggalPendek } from '~/adapters/cashflowWaktu'

const props = defineProps<{
  harian: readonly HarianPendapatan[]
}>()

const { tcf, bahasa } = useCashflowI18n()
const indeksSorot = ref<number | null>(null)

const W = 640
const H = 200
const KIRI = 12
const KANAN = 12
const ATAS = 16
const BAWAH = 28
const plotW = W - KIRI - KANAN
const plotH = H - ATAS - BAWAH

const n = computed(() => props.harian.length)
const maks = computed(() => {
  let m = 0
  for (const h of props.harian) {
    if (h.totalBersih > m) m = h.totalBersih
    if (h.biayaAiIdr > m) m = h.biayaAiIdr
  }
  return Math.max(1, m)
})
const adaNilai = computed(() => props.harian.some(h => h.totalBersih > 0 || h.biayaAiIdr > 0))
const lebarSlot = computed(() => plotW / Math.max(1, n.value))
const lebarBatang = computed(() => Math.max(3, Math.min(22, lebarSlot.value * 0.58)))
const langkahLabel = computed(() => Math.max(1, Math.ceil(n.value / 7)))

const yNilai = (v: number) => ATAS + plotH - (Math.max(0, v) / maks.value) * plotH
const xTengah = (i: number) => KIRI + lebarSlot.value * (i + 0.5)

const jalurBiayaAi = computed(() =>
  props.harian
    .map((h, i) => `${i === 0 ? 'M' : 'L'}${xTengah(i).toFixed(1)},${yNilai(h.biayaAiIdr).toFixed(1)}`)
    .join(' '),
)

const sorot = computed(() => (indeksSorot.value === null ? null : props.harian[indeksSorot.value] ?? null))
</script>

<template>
  <div class="space-y-3" data-uji="cf-pendapatan-grafik">
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="flex flex-wrap items-center gap-4">
        <span class="inline-flex items-center gap-1.5 font-semibold text-[var(--ca-text)]">
          <span class="inline-block h-2.5 w-2.5 rounded-sm bg-[var(--ca-emerald-text)]" aria-hidden="true" />
          {{ tcf('pendapatan.grafik.omzetBersih') }}
        </span>
        <span class="inline-flex items-center gap-1.5 font-semibold text-[var(--ca-text)]">
          <span class="inline-block h-2.5 w-2.5 rounded-full bg-[var(--ca-danger-text)]" aria-hidden="true" />
          {{ tcf('pendapatan.grafik.biayaAi') }}
        </span>
      </div>
      <span v-if="sorot" class="font-semibold tabular-nums text-[var(--ca-text)]">
        {{ tanggalPendek(sorot.tanggal, bahasa) }} - {{ tcf('pendapatan.grafik.omzetBersih') }}: {{ rupiah(sorot.totalBersih) }}, {{ tcf('pendapatan.grafik.biayaAi') }}: {{ rupiah(sorot.biayaAiIdr) }}
      </span>
    </div>

    <CashflowKeadaanKosong v-if="!adaNilai" :pesan="tcf('pendapatan.grafik.kosong')" icon="lucide:bar-chart-3" />

    <svg
      v-else
      :viewBox="`0 0 ${W} ${H}`"
      class="h-auto w-full"
      role="img"
      :aria-label="tcf('pendapatan.grafik.judul')"
      @mouseleave="indeksSorot = null"
    >
      <line :x1="KIRI" :x2="W - KANAN" :y1="ATAS + plotH" :y2="ATAS + plotH" stroke="var(--ca-border)" stroke-width="1" />
      <line :x1="KIRI" :x2="W - KANAN" :y1="ATAS + plotH * 0.5" :y2="ATAS + plotH * 0.5" stroke="var(--ca-border)" stroke-dasharray="3 3" stroke-width="1" />

      <g v-for="(h, i) in harian" :key="h.tanggal">
        <rect
          :x="xTengah(i) - lebarBatang / 2"
          :y="yNilai(h.totalBersih)"
          :width="lebarBatang"
          :height="Math.max(1, ATAS + plotH - yNilai(h.totalBersih))"
          rx="3"
          fill="var(--ca-emerald-text)"
          :fill-opacity="indeksSorot === i ? 1 : 0.72"
        />
        <rect
          :x="KIRI + lebarSlot * i"
          :y="ATAS"
          :width="lebarSlot"
          :height="plotH"
          fill="transparent"
          @mouseenter="indeksSorot = i"
        />
        <text
          v-if="i % langkahLabel === 0 || i === n - 1"
          :x="xTengah(i)"
          :y="H - 8"
          text-anchor="middle"
          fill="var(--ca-subtle)"
          font-size="10"
        >
          {{ h.tanggal.slice(5) }}
        </text>
      </g>

      <path
        v-if="jalurBiayaAi"
        :d="jalurBiayaAi"
        fill="none"
        stroke="var(--ca-danger-text)"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <circle
        v-for="(h, i) in harian"
        :key="`ai-${h.tanggal}`"
        :cx="xTengah(i)"
        :cy="yNilai(h.biayaAiIdr)"
        :r="indeksSorot === i ? 4 : 2.2"
        fill="var(--ca-danger-text)"
      />
    </svg>
  </div>
</template>
