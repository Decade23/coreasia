<script setup lang="ts">
/**
 * Komponen inti tanya-jawab Domi AI CashFlow Admin (dipakai bersama oleh
 * halaman penuh /console/cashflow/asisten dan laci cepat CashflowDomiAdminLaci).
 *
 * Fitur:
 * - Chip pertanyaan cepat (4 prompt analitik bisnis utama)
 * - Streaming SSE langsung via admin-domi-chat dengan tombol Hentikan (AbortController)
 * - Disclosure Turn Activity menampilkan alat analitik yang dipanggil + durasi ms
 * - Renderer blok terstruktur: angka, tabel, grafik SVG responsif, daftar (+ tautan Profil 360), saran
 * - Footer meta kecil (model, penyedia, token, biaya Rp, latensi ms)
 */
import { angka, rupiah } from '~/adapters/cashflow'
import {
  formatBiayaDomi, keDomiAdminPesan, PROMPT_CEPAT_KUNCI,
  type BlokAdminDomi, type DomiAdminPesan, type HasilSelesaiDomiAdminDTO, type RingkasAlatDipakai,
} from '~/adapters/cashflowDomiAdmin'

const props = withDefaults(defineProps<{
  percakapanId?: string | null
  konteksHalaman?: string | null
  promptAwal?: string | null
  ringkas?: boolean
}>(), {
  percakapanId: null,
  konteksHalaman: null,
  promptAwal: null,
  ringkas: false,
})

const emit = defineEmits<{
  percakapanBaru: [id: string, judul: string]
  selesaiJawab: [hasil: HasilSelesaiDomiAdminDTO]
  navigasi: []
}>()

const { tcf, bahasa } = useCashflowI18n()
const api = useCashflowAdmin()

const idAktif = ref<string | null>(props.percakapanId ?? null)
const pesanDaftar = ref<DomiAdminPesan[]>([])
const memuatRiwayat = ref(false)
const belumAktif = ref(false)
const galatTeks = ref('')

const masukan = ref('')
const sedangStream = ref(false)
const tahapKini = ref('')
const alatLive = ref<RingkasAlatDipakai[]>([])
const teksLive = ref('')
const pengendaliAbort = shallowRef<AbortController | null>(null)
const areaPesanRef = ref<HTMLElement | null>(null)

const gulirKeBawah = () => {
  nextTick(() => {
    const el = areaPesanRef.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

async function muatPesan(id: string | null) {
  idAktif.value = id
  galatTeks.value = ''
  if (!id) {
    pesanDaftar.value = []
    belumAktif.value = false
    return
  }
  memuatRiwayat.value = true
  try {
    const res = await api.domiAdminPesan(id, 60)
    const parsed = keDomiAdminPesan(res)
    pesanDaftar.value = parsed.pesan
    belumAktif.value = false
    gulirKeBawah()
  } catch (e: unknown) {
    const jenis = (e as { jenis?: string } | null)?.jenis
    if (jenis === 'belum-aktif') {
      belumAktif.value = true
    } else {
      galatTeks.value = e instanceof Error ? e.message : tcf('umum.gagal')
    }
  } finally {
    memuatRiwayat.value = false
  }
}

watch(() => props.percakapanId, (baru) => {
  if (baru !== idAktif.value) {
    hentikanStream()
    void muatPesan(baru ?? null)
  }
})

watch(() => props.promptAwal, (p) => {
  if (p && p.trim() && !sedangStream.value) {
    masukan.value = p.trim()
  }
}, { immediate: true })

onMounted(() => {
  if (props.percakapanId) void muatPesan(props.percakapanId)
})

function hentikanStream() {
  if (pengendaliAbort.value) {
    pengendaliAbort.value.abort()
    pengendaliAbort.value = null
  }
  if (sedangStream.value) {
    if (teksLive.value.trim()) {
      pesanDaftar.value.push({
        id: `stop-${Date.now()}`,
        peran: 'assistant',
        teks: `${teksLive.value.trim()}\n\n(${tcf('asisten.dihentikan')})`,
        blok: [],
        alatDipakai: [...alatLive.value],
        model: null,
        penyedia: null,
        tokenMasuk: 0,
        tokenKeluar: 0,
        biayaIdr: 0,
        latensiMs: 0,
        dibuatIso: new Date().toISOString(),
      })
    }
    sedangStream.value = false
    tahapKini.value = ''
    teksLive.value = ''
    alatLive.value = []
  }
}

async function kirimPesan(teksManual?: string) {
  const isi = (teksManual ?? masukan.value).trim()
  if (!isi || sedangStream.value) return

  masukan.value = ''
  galatTeks.value = ''
  belumAktif.value = false

  pesanDaftar.value.push({
    id: `u-${Date.now()}`,
    peran: 'user',
    teks: isi,
    blok: [],
    alatDipakai: [],
    model: null,
    penyedia: null,
    tokenMasuk: 0,
    tokenKeluar: 0,
    biayaIdr: 0,
    latensiMs: 0,
    dibuatIso: new Date().toISOString(),
  })
  gulirKeBawah()

  sedangStream.value = true
  tahapKini.value = tcf('asisten.sedangMenjawab') as string
  teksLive.value = ''
  alatLive.value = []

  const abort = new AbortController()
  pengendaliAbort.value = abort

  try {
    const hasil = await api.kirimDomiAdminStream(
      {
        pesan: isi,
        percakapan_id: idAktif.value,
        konteks_halaman: props.konteksHalaman ?? null,
      },
      {
        signal: abort.signal,
        onEvent: (ev) => {
          if (ev.event === 'percakapan') {
            idAktif.value = ev.data.percakapan_id
            emit('percakapanBaru', ev.data.percakapan_id, ev.data.judul)
          } else if (ev.event === 'tahap') {
            tahapKini.value = ev.data.label
          } else if (ev.event === 'alat') {
            alatLive.value = [...alatLive.value, ev.data]
            gulirKeBawah()
          } else if (ev.event === 'teks') {
            teksLive.value += ev.data.t
            gulirKeBawah()
          } else if (ev.event === 'ulang') {
            teksLive.value = ''
          } else if (ev.event === 'galat') {
            galatTeks.value = ev.data.pesan
          }
        },
      },
    )

    if (hasil) {
      idAktif.value = hasil.percakapan_id || idAktif.value
      pesanDaftar.value.push({
        id: String(hasil.pesan_id || `a-${Date.now()}`),
        peran: 'assistant',
        teks: hasil.teks,
        blok: hasil.blok,
        alatDipakai: hasil.alat_dipakai,
        model: hasil.model || null,
        penyedia: hasil.penyedia || null,
        tokenMasuk: hasil.token_masuk,
        tokenKeluar: hasil.token_keluar,
        biayaIdr: hasil.biaya_idr,
        latensiMs: hasil.latensi_ms,
        dibuatIso: new Date().toISOString(),
      })
      emit('selesaiJawab', hasil)
      gulirKeBawah()
    }
  } catch (e: unknown) {
    const jenis = (e as { jenis?: string } | null)?.jenis
    if (jenis === 'belum-aktif') {
      belumAktif.value = true
    } else if (!(e instanceof DOMException && e.name === 'AbortError')) {
      galatTeks.value = e instanceof Error ? e.message : tcf('umum.gagal')
    }
  } finally {
    pengendaliAbort.value = null
    sedangStream.value = false
    tahapKini.value = ''
    teksLive.value = ''
    alatLive.value = []
  }
}

const tekanEnter = (e: KeyboardEvent) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    void kirimPesan()
  }
}

onBeforeUnmount(() => {
  pengendaliAbort.value?.abort()
})

// ── Pembantu render blok terstruktur ─────────────────────────────────────
const formatNilaiAngka = (nilai: number, satuan: string) => {
  const s = satuan.trim().toLowerCase()
  if (s === 'idr' || s === 'rp' || s === 'rupiah') return rupiah(nilai)
  if (s === '%') return `${String(Math.round(nilai * 10) / 10).replace('.', bahasa.value === 'id' ? ',' : '.')}%`
  return satuan ? `${angka(nilai)} ${satuan}` : angka(nilai)
}

const blokAngkaDari = (blok: readonly BlokAdminDomi[]) =>
  blok.filter((b): b is Extract<BlokAdminDomi, { tipe: 'angka' }> => b.tipe === 'angka')

const blokNonAngkaDari = (blok: readonly BlokAdminDomi[]) =>
  blok.filter(b => b.tipe !== 'angka')

const skalaGrafik = (data: ReadonlyArray<{ label: string; nilai: number }>) => {
  const maks = Math.max(1, ...data.map(d => Math.abs(d.nilai)))
  return maks
}

const titikGarisSvg = (data: ReadonlyArray<{ label: string; nilai: number }>) => {
  const n = data.length
  const maks = skalaGrafik(data)
  return data.map((d, i) => {
    const x = n > 1 ? 16 + (288 / (n - 1)) * i : 160
    const y = 112 - (Math.max(0, d.nilai) / maks) * 86
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), label: d.label, nilai: d.nilai }
  })
}

const jalurGarisSvg = (data: ReadonlyArray<{ label: string; nilai: number }>) =>
  titikGarisSvg(data).map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')

const kePengguna = (uid: string) => `/console/cashflow/pengguna/${uid}`
</script>

<template>
  <div class="cf-domi-chat" :class="ringkas ? 'cf-domi-chat-ringkas' : ''" data-uji="cf-domi-admin-chat">
    <div ref="areaPesanRef" class="cf-domi-pesan-area ca-scrollbar">
      <CashflowKeadaan
        v-if="belumAktif"
        jenis="belum-aktif"
        polos
        :judul="tcf('asisten.belumAktifJudul')"
        :pesan="tcf('asisten.belumAktif')"
      />

      <CashflowKeadaan
        v-else-if="memuatRiwayat && !pesanDaftar.length"
        jenis="memuat"
        polos
        :pesan="tcf('umum.memuat')"
        :baris="4"
        :kolom="2"
      />

      <!-- Keadaan awal kosong + 4 pertanyaan cepat -->
      <div v-else-if="!pesanDaftar.length && !sedangStream" class="flex flex-col items-start gap-4 py-4">
        <div class="flex items-start gap-3">
          <Icon name="lucide:sparkles" class="mt-0.5 h-6 w-6 shrink-0 text-[var(--ca-brand-deep)]" aria-hidden="true" />
          <div class="min-w-0">
            <h2 class="text-base font-bold text-[var(--ca-text)]">{{ tcf('asisten.kosongJudul') }}</h2>
            <p class="mt-0.5 text-xs text-[var(--ca-muted)]">{{ tcf('asisten.kosongKet') }}</p>
          </div>
        </div>

        <div class="grid w-full gap-2 sm:grid-cols-2" data-uji="cf-domi-prompt-cepat">
          <button
            v-for="kunci in PROMPT_CEPAT_KUNCI"
            :key="kunci"
            type="button"
            class="cf-domi-prompt-chip"
            @click="kirimPesan(tcf(`asisten.promptCepat.${kunci}`))"
          >
            <Icon name="lucide:sparkles" class="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ca-brand-deep)]" aria-hidden="true" />
            <span class="text-left">{{ tcf(`asisten.promptCepat.${kunci}`) }}</span>
          </button>
        </div>
      </div>

      <!-- Riwayat pesan -->
      <div v-else class="space-y-4 py-2">
        <article
          v-for="m in pesanDaftar"
          :key="m.id"
          class="min-w-0"
          :class="m.peran === 'user' ? 'flex justify-end' : 'space-y-2.5'"
        >
          <div
            v-if="m.peran === 'user'"
            class="max-w-[88%] rounded-2xl bg-[var(--cf-inti)] px-3.5 py-2.5 text-sm text-[var(--cf-on-inti)] [overflow-wrap:anywhere]"
          >
            {{ m.teks }}
          </div>

          <div v-else class="min-w-0 space-y-3 rounded-2xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3.5 sm:p-4">
            <!-- Turn Activity disclosure -->
            <details v-if="m.alatDipakai.length" class="cf-domi-alat-rinci" data-uji="cf-domi-turn-activity">
              <summary class="cursor-pointer text-xs font-semibold text-[var(--ca-subtle)] hover:text-[var(--ca-text)]">
                {{ tcf('asisten.aktivitasAlat')(m.alatDipakai.length) }}
              </summary>
              <ul class="mt-2 space-y-1 border-t border-[color:var(--ca-border)] pt-2">
                <li
                  v-for="(a, idx) in m.alatDipakai"
                  :key="`${a.nama}-${idx}`"
                  class="flex items-center justify-between gap-2 text-xs"
                >
                  <span class="min-w-0 truncate text-[var(--ca-muted)]">{{ a.label }}</span>
                  <span class="flex shrink-0 items-center gap-1.5 tabular-nums">
                    <span class="text-[var(--ca-subtle)]">{{ angka(a.durasi_ms) }} ms</span>
                    <span :class="a.ok ? 'ca-pill-emerald' : 'ca-pill-danger'" class="!px-1.5 !py-0 text-[0.6875rem]">
                      {{ a.ok ? tcf('asisten.alatOk') : tcf('asisten.alatGagal') }}
                    </span>
                  </span>
                </li>
              </ul>
            </details>

            <!-- Prosa utama dalam teks polos -->
            <p class="whitespace-pre-line text-sm leading-relaxed text-[var(--ca-text)] [overflow-wrap:anywhere]">{{ m.teks }}</p>

            <!-- Blok KPI angka -->
            <div v-if="blokAngkaDari(m.blok).length" class="grid gap-2 sm:grid-cols-2">
              <div
                v-for="(b, idx) in blokAngkaDari(m.blok)"
                :key="`angka-${idx}`"
                class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg-strong)] p-3"
                :class="b.utama ? 'sm:col-span-2' : ''"
              >
                <p class="text-xs font-semibold text-[var(--ca-subtle)]">{{ b.label }}</p>
                <p class="mt-0.5 text-lg font-bold tabular-nums text-[var(--ca-text)]">
                  {{ formatNilaiAngka(b.nilai, b.satuan) }}
                </p>
              </div>
            </div>

            <!-- Blok non-angka: tabel, grafik, daftar, saran -->
            <template v-for="(b, idx) in blokNonAngkaDari(m.blok)" :key="`blok-${idx}`">
              <p v-if="b.tipe === 'teks'" class="whitespace-pre-line text-sm text-[var(--ca-text)]">{{ b.teks }}</p>

              <!-- Tabel -->
              <div v-else-if="b.tipe === 'tabel'" class="cf-tabel-wadah min-w-0 max-w-full overflow-hidden">
                <div class="cf-tabel-gulir ca-scrollbar max-w-full overflow-x-auto">
                  <table class="cf-tabel cf-tabel-rapat min-w-full text-xs">
                    <thead>
                      <tr>
                        <th v-for="(kol, ci) in b.kolom" :key="ci" scope="col" class="whitespace-nowrap !px-2.5 !py-1.5">{{ kol }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(baris, ri) in b.baris" :key="ri">
                        <td v-for="(sel, ci) in baris" :key="ci" class="whitespace-nowrap !px-2.5 !py-1.5 tabular-nums">{{ sel }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <!-- Grafik SVG responsif bertoken tema -->
              <figure v-else-if="b.tipe === 'grafik'" class="rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg-strong)] p-3">
                <figcaption v-if="b.spec.judul" class="mb-2 text-xs font-bold text-[var(--ca-text)]">
                  {{ b.spec.judul }}
                </figcaption>
                <svg viewBox="0 0 320 136" class="h-auto w-full" role="img" :aria-label="b.spec.judul || tcf('asisten.judul')">
                  <line x1="16" x2="304" y1="112" y2="112" stroke="var(--ca-border)" stroke-width="1" />
                  <template v-if="b.spec.jenis === 'garis' || b.spec.jenis === 'area'">
                    <path :d="jalurGarisSvg(b.spec.data)" fill="none" stroke="var(--ca-accent)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
                    <circle
                      v-for="(pt, pi) in titikGarisSvg(b.spec.data)"
                      :key="pi"
                      :cx="pt.x"
                      :cy="pt.y"
                      r="3"
                      fill="var(--ca-accent)"
                    />
                    <text
                      v-for="(pt, pi) in titikGarisSvg(b.spec.data)"
                      :key="`lbl-${pi}`"
                      :x="pt.x"
                      y="128"
                      text-anchor="middle"
                      fill="var(--ca-subtle)"
                      font-size="9"
                    >{{ pt.label.slice(0, 8) }}</text>
                  </template>
                  <template v-else>
                    <g v-for="(pt, pi) in b.spec.data" :key="pi">
                      <rect
                        :x="16 + (288 / Math.max(1, b.spec.data.length)) * pi + 4"
                        :y="112 - (Math.max(0, pt.nilai) / skalaGrafik(b.spec.data)) * 88"
                        :width="Math.max(8, (288 / Math.max(1, b.spec.data.length)) - 8)"
                        :height="Math.max(2, (Math.max(0, pt.nilai) / skalaGrafik(b.spec.data)) * 88)"
                        rx="4"
                        :fill="pt.nilai < 0 ? 'var(--ca-danger-text)' : 'var(--ca-accent)'"
                      />
                      <text
                        :x="16 + (288 / Math.max(1, b.spec.data.length)) * (pi + 0.5)"
                        y="128"
                        text-anchor="middle"
                        fill="var(--ca-subtle)"
                        font-size="9"
                      >{{ pt.label.slice(0, 8) }}</text>
                    </g>
                  </template>
                </svg>
              </figure>

              <!-- Daftar dengan tautan Profil 360 -->
              <div v-else-if="b.tipe === 'daftar'" class="space-y-1.5 rounded-xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg-strong)] p-3">
                <p v-if="b.judul" class="text-xs font-bold text-[var(--ca-text)]">{{ b.judul }}</p>
                <ul class="divide-y divide-[color:var(--ca-border)]">
                  <li v-for="(butir, bi) in b.butir" :key="bi" class="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-1 last:pb-0">
                    <div class="min-w-0">
                      <NuxtLink
                        v-if="butir.user_id"
                        :to="kePengguna(butir.user_id)"
                        class="text-xs font-bold text-[var(--ca-text)] underline-offset-2 hover:underline"
                        @click="emit('navigasi')"
                      >
                        {{ butir.judul }}
                      </NuxtLink>
                      <p v-else class="text-xs font-bold text-[var(--ca-text)]">{{ butir.judul }}</p>
                      <p v-if="butir.sub" class="text-[0.72rem] text-[var(--ca-subtle)]">{{ butir.sub }}</p>
                    </div>
                    <div class="flex shrink-0 items-center gap-2">
                      <span v-if="butir.nilai" class="text-xs font-semibold tabular-nums text-[var(--ca-text)]">{{ butir.nilai }}</span>
                      <NuxtLink
                        v-if="butir.user_id"
                        :to="kePengguna(butir.user_id)"
                        class="text-[0.7rem] font-semibold text-[var(--ca-info-text)] underline-offset-2 hover:underline"
                        @click="emit('navigasi')"
                      >
                        {{ tcf('asisten.bukaPengguna') }}
                      </NuxtLink>
                    </div>
                  </li>
                </ul>
              </div>

              <!-- Chip saran lanjutan -->
              <div v-else-if="b.tipe === 'saran'" class="flex flex-wrap gap-1.5 pt-1">
                <button
                  v-for="(saran, si) in b.pilihan"
                  :key="si"
                  type="button"
                  class="ca-btn-secondary !px-2.5 !py-1 text-xs"
                  :disabled="sedangStream"
                  @click="kirimPesan(saran)"
                >
                  {{ saran }}
                </button>
              </div>
            </template>

            <!-- Meta kecil jawaban -->
            <p v-if="m.model" class="border-t border-[color:var(--ca-border)] pt-2 text-[0.7rem] tabular-nums text-[var(--ca-subtle)]">
              {{ tcf('asisten.metaJawaban')(m.model, m.penyedia || '-', angka(m.tokenMasuk), angka(m.tokenKeluar), formatBiayaDomi(m.biayaIdr, bahasa), angka(m.latensiMs)) }}
            </p>
          </div>
        </article>

        <!-- Status live streaming -->
        <div v-if="sedangStream" class="space-y-2.5 rounded-2xl border border-[color:var(--ca-border)] bg-[var(--ca-panel-bg)] p-3.5" role="status" data-uji="cf-domi-stream-live">
          <div class="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--ca-muted)]">
            <span>{{ tahapKini || tcf('asisten.sedangMenjawab') }}</span>
            <span class="inline-block h-2 w-2 rounded-full bg-[var(--ca-accent)]" aria-hidden="true" />
          </div>

          <details v-if="alatLive.length" open class="cf-domi-alat-rinci">
            <summary class="cursor-pointer text-xs font-semibold text-[var(--ca-subtle)]">
              {{ tcf('asisten.aktivitasAlat')(alatLive.length) }}
            </summary>
            <ul class="mt-2 space-y-1 border-t border-[color:var(--ca-border)] pt-2">
              <li v-for="(a, idx) in alatLive" :key="`${a.nama}-${idx}`" class="flex items-center justify-between gap-2 text-xs">
                <span class="truncate text-[var(--ca-muted)]">{{ a.label }}</span>
                <span class="shrink-0 tabular-nums text-[var(--ca-subtle)]">{{ angka(a.durasi_ms) }} ms</span>
              </li>
            </ul>
          </details>

          <p v-if="teksLive" class="whitespace-pre-line text-sm leading-relaxed text-[var(--ca-text)] [overflow-wrap:anywhere]">{{ teksLive }}</p>
        </div>
      </div>

      <p
        v-if="galatTeks"
        role="alert"
        class="mt-3 rounded-xl border border-[color:var(--ca-danger-border)] bg-[var(--ca-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--ca-danger-text)]"
      >
        {{ galatTeks }}
      </p>
    </div>

    <!-- Komposer pesan -->
    <form class="cf-domi-komposer" @submit.prevent="kirimPesan()">
      <textarea
        v-model="masukan"
        rows="2"
        maxlength="2000"
        class="ca-input min-h-[2.75rem] max-h-36 flex-1 resize-y text-sm"
        :placeholder="tcf('asisten.inputPlaceholder')"
        :aria-label="tcf('asisten.inputPlaceholder')"
        :disabled="sedangStream || belumAktif"
        data-uji="cf-domi-input"
        @keydown="tekanEnter"
      />
      <div class="flex shrink-0 items-end gap-2">
        <button
          v-if="sedangStream"
          type="button"
          class="ca-btn-secondary inline-flex items-center gap-1.5 text-sm"
          data-uji="cf-domi-stop"
          @click="hentikanStream"
        >
          <Icon name="lucide:square" class="h-3.5 w-3.5" aria-hidden="true" />
          <span>{{ tcf('asisten.hentikan') }}</span>
        </button>
        <button
          v-else
          type="submit"
          class="ca-btn-primary inline-flex items-center gap-1.5 text-sm"
          :disabled="!masukan.trim() || belumAktif"
          data-uji="cf-domi-kirim"
        >
          <Icon name="lucide:send" class="h-3.5 w-3.5" aria-hidden="true" />
          <span>{{ tcf('asisten.kirim') }}</span>
        </button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.cf-domi-chat {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.cf-domi-pesan-area {
  flex: 1 1 0;
  min-height: 16rem;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.75rem 1rem;
}
.cf-domi-chat-ringkas .cf-domi-pesan-area {
  padding: 0.75rem;
}
.cf-domi-prompt-chip {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.65rem 0.75rem;
  border: 1px solid var(--ca-border);
  border-radius: 12px;
  background: var(--ca-panel-bg-strong);
  color: var(--ca-text);
  font-size: 0.8125rem;
  font-weight: 600;
  transition: border-color 0.15s;
}
.cf-domi-prompt-chip:hover {
  border-color: var(--cf-fokus);
}
.cf-domi-alat-rinci {
  border: 1px solid var(--ca-border);
  border-radius: 10px;
  background: var(--ca-panel-bg-strong);
  padding: 0.5rem 0.75rem;
}
.cf-domi-komposer {
  display: flex;
  align-items: flex-end;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  border-top: 1px solid var(--ca-border);
  background: var(--ca-panel-bg);
}
.cf-domi-chat-ringkas .cf-domi-komposer {
  padding: 0.75rem;
}
</style>
