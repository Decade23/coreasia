/**
 * Uji paritas konsol web CashFlow 1.12.0 & UI craft:
 * - Sebaran versi interaktif (CashflowSebaranVersi.vue): urutan SemVer tertinggi
 *   ke terendah, baris dapat diketuk membuka laci pengguna, shimmer skeleton,
 *   dan fallback anggun saat RPC opsional belum aktif.
 * - Laporan Harian (pages/console/cashflow/laporan.vue): Hari Ini (Live WIB),
 *   Filter Pengecualian / Ignore Akun lintas tab, Advanced Sort multi-kolom
 *   tanpa <select> native baru, tanpa spinner putar baru, tanpa emoji, dan
 *   hanya memakai token tema var(--ca-*).
 * - Kebersihan tipe ketat (0 `any` di seluruh modul CashFlow) dan 0 atribut
 *   `:title` yang membeo persis `:aria-label`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { computed, createSSRApp, getCurrentInstance, h, onBeforeUnmount, onServerPrefetch, ref, shallowRef, watch } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { describe, expect, it, vi } from 'vitest'
import { KAMUS_CASHFLOW } from '../../composables/cashflow/useCashflowI18n'
import { tanggalPendek } from '../../adapters/cashflowWaktu'
import type { DaftarPenggunaDTO } from '../../adapters/cashflow'
import type { VersiAplikasiDTO } from '../../adapters/cashflowVersi'

const AKAR = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..')
const baca = (jalur: string) => readFileSync(join(AKAR, jalur), 'utf8')

function jelajah(dir: string, hasil: string[] = []): string[] {
  if (!existsSync(dir)) return hasil
  for (const nama of readdirSync(dir)) {
    const p = join(dir, nama)
    if (statSync(p).isDirectory()) jelajah(p, hasil)
    else if (/\.(ts|vue)$/.test(nama)) hasil.push(p)
  }
  return hasil
}

describe('paritas konsol CashFlow 1.12.0 & kebersihan UI craft', () => {
  it('modul CashFlow di konsol memiliki 0 penggunaan tipe `any`', () => {
    const folder = [
      'composables/cashflow',
      'components/cashflow',
      'pages/console/cashflow',
      'utils/cashflow',
      'server/api/cashflow',
    ]
    const berkasAdapter = readdirSync(join(AKAR, 'adapters'))
      .filter(f => f.startsWith('cashflow') && f.endsWith('.ts'))
      .map(f => join(AKAR, 'adapters', f))
    const semua = [...berkasAdapter, ...folder.flatMap(d => jelajah(join(AKAR, d)))]
    const temuan: string[] = []
    const polaAny = /(?::\s*any\b|\bas\s+any\b|<any>|Array<any>|Record<[^,>]+,\s*any>)/
    for (const f of semua) {
      const baris = readFileSync(f, 'utf8').split('\n')
      baris.forEach((isi, i) => {
        const tanpaKomentar = isi.replace(/\/\/.*$/, '')
        if (polaAny.test(tanpaKomentar)) {
          temuan.push(`${f.slice(AKAR.length + 1)}:${i + 1}: ${isi.trim()}`)
        }
      })
    }
    expect(temuan).toEqual([])
    expect(baca('composables/cashflow/useCashflowSesi.ts')).toContain('catch (e: unknown)')
  })

  it('komponen CashFlow bebas dari `:title` yang hanya membeo persis `:aria-label` atau label terlihat', () => {
    const semua = ['components/cashflow', 'pages/console/cashflow'].flatMap(d => jelajah(join(AKAR, d)))
    const membeo: string[] = []
    const polaSama = /:aria-label="([^"]+)"\s+:title="\1"|:title="([^"]+)"\s+:aria-label="\2"/g
    for (const f of semua) {
      const kode = readFileSync(f, 'utf8')
      for (const m of kode.matchAll(polaSama)) {
        membeo.push(`${f.slice(AKAR.length + 1)} -> ${m[1] || m[2]}`)
      }
    }
    expect(membeo).toEqual([])
    expect(baca('components/cashflow/CashflowKepala360.vue')).not.toContain(':title="tcf(\'umum.butuhTotp\')"')
    expect(baca('components/cashflow/CashflowKepalaRuang.vue')).not.toContain(':title="tcf(\'umum.butuhTotp\')"')
    expect(baca('components/cashflow/CashflowPaketTabel.vue')).not.toContain(':title="tcf(\'paket.kolom.')
  })

  it('CashflowSebaranVersi: baris interaktif membuka laci daftar pengguna dengan shimmer skeleton dan fallback belum-aktif', () => {
    const sebaran = baca('components/cashflow/CashflowSebaranVersi.vue')
    expect(sebaran).toContain('data-uji="sebaran-versi-buka"')
    expect(sebaran).toContain('<CashflowLaci :show="!!terpilih"')
    expect(sebaran).toContain('jenis="memuat" polos')
    expect(sebaran).toContain('jenis="belum-aktif" polos')
    expect(sebaran).toContain('api.daftarPenggunaHalamanV5')
    expect(sebaran).toContain('api.daftarPenggunaHalamanV4')
    expect(sebaran).toContain('api.daftarPenggunaHalaman(')
    expect(sebaran).not.toMatch(/<select\b|animate-spin|#[0-9a-fA-F]{3,8}\b|rgb\(|\p{Extended_Pictographic}/u)
  })

  it('halaman Laporan: Hari Ini (Live WIB), Filter Ignore Akun lintas tab, dan Advanced Sort tanpa <select> native baru', () => {
    const laporan = baca('pages/console/cashflow/laporan.vue')
    expect(laporan).toContain('data-uji="laporan-hari-ini"')
    expect(laporan).toContain('data-uji="hari-ini-jam"')
    expect(laporan).toContain('data-uji="laporan-saring-abaikan"')
    expect(laporan).toContain('data-uji="harian-urut-alat"')
    expect(laporan).toContain('data-uji="harian-urut-panel"')
    // Hanya 1 <select> lama (saldo-urut) yang dipertahankan untuk kompatibilitas, 0 <select> baru.
    const semuaSelect = [...laporan.matchAll(/<select\b[^>]*>/g)]
    expect(semuaSelect).toHaveLength(1)
    expect(semuaSelect[0]![0]).toContain('data-uji="saldo-urut"')
    // 0 spinner putar baru, 0 warna mentah, 0 emoji.
    expect(laporan).not.toMatch(/animate-spin|#[0-9a-fA-F]{3,8}\b|rgb\(|\p{Extended_Pictographic}/u)
  })
})

// ── Uji perilaku komponen CashflowSebaranVersi (SSR + laci drill-down) ──
let bahasaAktif: 'id' | 'en' = 'id'
const ambilKamus = (b: 'id' | 'en', jalur: string): unknown =>
  jalur.split('.').reduce<unknown>((a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined), KAMUS_CASHFLOW[b])

const VERSI_CONTOH: VersiAplikasiDTO = {
  hari: 30, aktif: 100, aktif_luar: 95, diketahui: 85, diketahui_luar: 82,
  baris: [
    { platform: 'android', varian: 'prod', kode: 26121001, versi: null, pengguna: 12, pengguna_luar: 12, terakhir: '2026-12-20T05:00:00Z' },
    { platform: 'android', varian: 'prod', kode: 26122004, versi: null, pengguna: 45, pengguna_luar: 43, terakhir: '2026-12-26T05:00:00Z' },
    { platform: 'android', varian: 'prod', kode: 26121202, versi: null, pengguna: 18, pengguna_luar: 17, terakhir: '2026-12-22T05:00:00Z' },
    { platform: 'android', varian: 'prod', kode: 26121601, versi: null, pengguna: 10, pengguna_luar: 10, terakhir: '2026-12-24T05:00:00Z' },
  ],
  tertinggi: [{ platform: 'android', varian: 'prod', kode: 26122004, versi: '1.12.0' }],
  konfig: { versi_android: { terbaru: 26122004 }, versi_android_uat: null, versi_android_ias: null },
}

const PENGGUNA_VERSI: DaftarPenggunaDTO = {
  total: 2,
  versi_terbaru: { android: '0001001200000000100000' },
  hapus_tersedia: true,
  jumlah_pakai_domi: null,
  baris: [
    {
      user_id: '00000000-0000-4000-8000-000000000001',
      email: 'sar***@contoh.invalid',
      display_name: '',
      created_at: '2026-11-01T00:00:00Z',
      last_sign_in: '2026-12-26T04:00:00Z',
      aktivitas_terakhir: '2026-12-26T04:00:00Z',
      banned_until: null,
      jumlah_ruang: null,
      jumlah_tx: null,
      total_semua: 2,
      versi_aplikasi: '1.12.0',
      platform: 'android',
      internal: false,
    },
    {
      user_id: '00000000-0000-4000-8000-000000000002',
      email: 'tim***@contoh.invalid',
      display_name: '',
      created_at: '2026-10-01T00:00:00Z',
      last_sign_in: '2026-12-26T03:00:00Z',
      aktivitas_terakhir: '2026-12-26T03:00:00Z',
      banned_until: null,
      jumlah_ruang: null,
      jumlah_tx: null,
      total_semua: 2,
      versi_aplikasi: '1.12.0',
      platform: 'android',
      internal: true,
    },
  ],
}

let modeMock: 'memuat' | 'isi' | 'jatuh-v3' | 'belum-aktif' = 'memuat'
let kaitSetelahMounted: ((inst: Record<string, unknown>) => Promise<void> | void) | null = null
const panggilanFilter: Array<{ rpc: string; filter: Record<string, string> }> = []
const belumAktifErr = () => Object.assign(new Error('PGRST202'), { jenis: 'belum-aktif' })

vi.stubGlobal('ref', ref)
vi.stubGlobal('shallowRef', shallowRef)
vi.stubGlobal('computed', computed)
vi.stubGlobal('watch', watch)
vi.stubGlobal('onMounted', (fn: () => unknown) => {
  const vm = getCurrentInstance()
  onServerPrefetch(async () => {
    if (modeMock === 'memuat') return
    await fn()
    if (kaitSetelahMounted && vm?.exposed) await kaitSetelahMounted(vm.exposed as Record<string, unknown>)
  })
})
vi.stubGlobal('onBeforeUnmount', onBeforeUnmount)
vi.stubGlobal('useCashflowI18n', () => ({
  tcf: (k: string) => ambilKamus(bahasaAktif, k) ?? k,
  bahasa: computed(() => bahasaAktif),
  formatTanggal: (iso: string) => tanggalPendek(iso, bahasaAktif),
}))
vi.stubGlobal('useCashflowMuat', (o?: { awal?: boolean }) => {
  const memuat = ref(Boolean(o?.awal))
  const galat = shallowRef<{ jenis?: string } | null>(null)
  const pesanGalat = ref('')
  const muat = async (fn: (terbaru: () => boolean) => Promise<void>) => {
    memuat.value = true
    galat.value = null
    pesanGalat.value = ''
    try {
      await fn(() => true)
      return true
    } catch (e) {
      const g = e as { jenis?: string; message?: string }
      galat.value = g
      pesanGalat.value = g.message || 'galat'
      return false
    } finally {
      memuat.value = false
    }
  }
  return {
    memuat,
    galat,
    pesanGalat,
    muat,
    batal: () => {},
    pakaiSimpanan: () => { memuat.value = false; galat.value = null; pesanGalat.value = '' },
  }
})
vi.stubGlobal('useCashflowAdmin', () => ({
  versiAplikasi: async () => VERSI_CONTOH,
  daftarPenggunaHalamanV5: async (p: { filter: Record<string, string> }) => {
    panggilanFilter.push({ rpc: 'v5', filter: p.filter })
    if (modeMock === 'jatuh-v3' || modeMock === 'belum-aktif') throw belumAktifErr()
    return PENGGUNA_VERSI
  },
  daftarPenggunaHalamanV4: async (p: { filter: Record<string, string> }) => {
    panggilanFilter.push({ rpc: 'v4', filter: p.filter })
    if (modeMock === 'jatuh-v3' || modeMock === 'belum-aktif') throw belumAktifErr()
    return PENGGUNA_VERSI
  },
  daftarPenggunaHalaman: async (p: { filter: Record<string, string> }) => {
    panggilanFilter.push({ rpc: 'v3', filter: p.filter })
    if (modeMock === 'belum-aktif') throw belumAktifErr()
    return PENGGUNA_VERSI
  },
}))

const { default: SebaranVersi } = await import('../../components/cashflow/CashflowSebaranVersi.vue')
const { default: Keadaan } = await import('../../components/cashflow/CashflowKeadaan.vue')
const { default: KeadaanKosong } = await import('../../components/cashflow/CashflowKeadaanKosong.vue')
const { default: Segmen } = await import('../../components/cashflow/CashflowSegmen.vue')

describe('perilaku render CashflowSebaranVersi', () => {
  const renderSebaran = async (kait?: (inst: Record<string, unknown>) => Promise<void> | void) => {
    kaitSetelahMounted = kait ?? null
    try {
      const app = createSSRApp({
        render: () => h(SebaranVersi, { hari: 30 }),
      })
      app.component('Icon', { props: ['name'], render(this: { name: string }) { return h('i', { 'data-ikon': this.name }) } })
      app.component('NuxtLink', { props: ['to'], render(this: { to: string }) { return h('a', { href: this.to }, this.$slots.default?.()) } })
      app.component('CashflowStatTile', { props: ['label', 'nilai'], render(this: { label: string; nilai: string }) { return h('div', `${this.label}:${this.nilai}`) } })
      app.component('CashflowHalaman', { render: () => h('div', { 'data-halaman': '' }) })
      app.component('CashflowDomiMaskot', { render: () => h('div') })
      app.component('CashflowLaci', {
        props: ['show', 'judul'],
        render(this: { show: boolean; judul: string }) {
          return this.show ? h('aside', { 'data-laci-terbuka': this.judul }, this.$slots.default?.()) : null
        },
      })
      app.component('CashflowKeadaan', Keadaan)
      app.component('CashflowKeadaanKosong', KeadaanKosong)
      app.component('CashflowSegmen', Segmen)
      return await renderToString(app)
    } finally {
      kaitSetelahMounted = null
    }
  }

  it('saat awal memuat menampilkan shimmer skeleton (data-keadaan="memuat")', async () => {
    bahasaAktif = 'id'
    modeMock = 'memuat'
    const html = await renderSebaran()
    expect(html).toContain('data-keadaan="memuat"')
    expect(html).toContain('cf-kerangka')
  })

  it('merender daftar versi berurut SemVer tertinggi ke terendah (1.12.0 -> 1.11.1 -> 1.10.0 -> 1.9.3) dan membuka laci pengguna saat diklik', async () => {
    bahasaAktif = 'id'
    modeMock = 'isi'
    panggilanFilter.length = 0
    const html = await renderSebaran(async (inst) => {
      const dataRef = inst.data as { value: { baris: Array<{ versi: string | null }> } }
      expect(dataRef.value.baris.map(b => b.versi)).toEqual(['1.12.0', '1.11.1', '1.10.0', '1.9.3'])
      const bukaBaris = inst.bukaBaris as (b: unknown) => void
      bukaBaris(dataRef.value.baris[0])
      await new Promise(r => setTimeout(r, 10))
    })
    expect(panggilanFilter).toEqual([{ rpc: 'v5', filter: { versi: '1.12.0 · Android' } }])
    expect(html).toContain('data-laci-terbuka="Pengguna versi 1.12.0 (Play)"')
    expect(html).toContain('sar***@contoh.invalid')
    expect(html).toContain('href="/console/cashflow/pengguna/00000000-0000-4000-8000-000000000001"')
  })

  it('jatuh anggun ke v3 lalu ke keadaan belum-aktif bila RPC daftar pengguna opsional belum tersedia', async () => {
    bahasaAktif = 'en'
    modeMock = 'jatuh-v3'
    panggilanFilter.length = 0
    const htmlV3 = await renderSebaran(async (inst) => {
      const dataRef = inst.data as { value: { baris: unknown[] } }
      ;(inst.bukaBaris as (b: unknown) => void)(dataRef.value.baris[0])
      await new Promise(r => setTimeout(r, 10))
    })
    expect(panggilanFilter.map(p => p.rpc)).toEqual(['v5', 'v4', 'v3'])
    expect(htmlV3).toContain('Users on version 1.12.0 (Play)')
    expect(htmlV3).toContain('sar***@contoh.invalid')

    modeMock = 'belum-aktif'
    panggilanFilter.length = 0
    const htmlBelum = await renderSebaran(async (inst) => {
      const dataRef = inst.data as { value: { baris: unknown[] } }
      ;(inst.bukaBaris as (b: unknown) => void)(dataRef.value.baris[0])
      await new Promise(r => setTimeout(r, 10))
    })
    expect(htmlBelum).toContain('data-keadaan="belum-aktif"')
    expect(htmlBelum).toContain('Per-version user list not active yet')
  })
})
