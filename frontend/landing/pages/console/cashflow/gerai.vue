<script setup lang="ts">
import { PERIODE_GERAI, keRingkasGerai, type PeriodeGerai, type RingkasGerai } from '~/adapters/cashflowGerai'
import { opsiDari } from '~/adapters/cashflowLaporan'
import type { SkemaQuery } from '~/adapters/cashflowQuery'

definePageMeta({ layout: 'console', middleware: ['console', 'cashflow-admin'] })

const { tcf } = useCashflowI18n()
const { tc } = useConsoleI18n()
const api = useCashflowAdmin()
const { memuat, galat, pesanGalat, muat, batal } = useCashflowMuat({ awal: true })
const skema = { hari: { jenis: 'pilihan', opsi: PERIODE_GERAI, bawaan: '30' } } as const satisfies SkemaQuery
const { nilai: q, setel } = useCashflowQuery(skema)
const ringkas = shallowRef<RingkasGerai | null>(null)

const muatLaporan = () => {
  ringkas.value = null
  return muat(async (terbaru) => {
    const d = await api.geraiRingkas(Number(q.value.hari))
    if (terbaru()) ringkas.value = keRingkasGerai(d)
  })
}
watch(() => q.value.hari, () => { void muatLaporan() })
onMounted(() => { void muatLaporan() })
onBeforeUnmount(batal)

const opsi = computed(() => opsiDari(PERIODE_GERAI, h => tcf('gerai.hari')(h) as string))
const pilih = (hari: PeriodeGerai) => { void setel({ hari }) }

useConsoleRemah().pasang(() => [
  { label: tc('layout.cashflow'), to: '/console/cashflow' },
  { label: tcf('nav.gerai') },
])
</script>

<template>
  <div class="space-y-5" data-uji="gerai-ringkas">
    <ConsolePageHeader :title="tcf('nav.gerai')" kicker="CashFlow" ringkas>
      <template #meta><CashflowNav /></template>
      <template #actions>
        <button type="button" class="ca-btn-secondary inline-flex items-center gap-2" :disabled="memuat" @click="muatLaporan()">
          <Icon name="lucide:refresh-cw" class="h-4 w-4" aria-hidden="true" />
          {{ tcf('gerai.kembali') }}
        </button>
      </template>
    </ConsolePageHeader>
    <CashflowSegmen :opsi="opsi" :nilai="q.hari" :label="tcf('gerai.periode')" @pilih="pilih" />

    <p v-if="galat?.jenis === 'belum-aktif'" class="text-sm text-[var(--ca-muted)]" role="status" data-uji="gerai-belum-berlaku">
      {{ tcf('gerai.belumBerlaku') }}
    </p>
    <CashflowIzinKurang v-else-if="galat?.jenis === 'izin'" baca />
    <CashflowKeadaan
      v-else-if="pesanGalat" jenis="galat" :judul="tcf('umum.galatJudul')" :pesan="pesanGalat"
      :label-ulang="tcf('umum.cobaLagi')" @ulang="muatLaporan()"
    />
    <CashflowKeadaan v-else-if="!ringkas" jenis="memuat" :pesan="tcf('umum.memuat')" :baris="6" :kolom="4" />
    <CashflowGeraiRingkas v-else :ringkas="ringkas" />
  </div>
</template>
