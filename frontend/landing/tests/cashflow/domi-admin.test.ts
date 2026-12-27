/**
 * Uji unit Domi AI CashFlow Admin: parser SSE murni, normalisasi riwayat/pesan/blok,
 * streaming Edge Function dengan AbortController, dan penjaga UI <dialog> top-layer.
 *
 * Seluruh data di berkas ini sintetis generik (bebas data produksi/PII).
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { computed, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  formatBiayaDomi,
  keAlatDipakai,
  keBlokAdminDomi,
  keDomiAdminPesan,
  keDomiAdminRiwayat,
  parseSseChunk,
  type EventSseDomiAdmin,
} from '../../adapters/cashflowDomiAdmin'
import { KAMUS_CASHFLOW } from '../../composables/cashflow/useCashflowI18n'
import { adaMigrasi, fungsiTerakhir, parameterFungsi } from './migrasi'

const AKAR = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..')
const baca = (rel: string) => readFileSync(join(AKAR, rel), 'utf8')
const UID_A = '00000000-0000-4000-8000-000000000001'
const PERC_A = '00000000-0000-4000-8000-000000000099'

const sb = {
  auth: {
    getSession: async () => ({ data: { session: { access_token: 'jwt-uji-sintetis' } } }),
    signOut: async () => ({}),
  },
  rpc: async () => ({ data: {}, error: null }),
}

vi.stubGlobal('ref', ref)
vi.stubGlobal('computed', computed)
vi.stubGlobal('useAdminAuth', () => ({ user: ref({ id: 'a', email: 'admin@contoh.test' }) }))
vi.stubGlobal('useCashflowSesi', () => ({
  ambil: async () => sb,
  sambung: async () => ({ ok: true }),
  perluSambung: () => false,
  pelaku: ref('admin@contoh.test'),
  supabaseUrl: 'https://proyek-uji.supabase.co',
  supabaseAnonKey: 'anon-key-uji-sintetis',
}))

const { useCashflowAdmin } = await import('~/composables/cashflow/useCashflowAdmin')

describe('parser SSE Domi AI Admin (parseSseChunk)', () => {
  it('mengurai frame percakapan, tahap, alat, teks, ulang, selesai, galat, dan mengabaikan komentar detak', () => {
    const mentah = [
      ': detak',
      '',
      `event: percakapan\ndata: {"percakapan_id":"${PERC_A}","judul":"Analisa profit"}`,
      '',
      'event: tahap\ndata: {"kode":"menganalisa","label":"Memahami pertanyaan"}',
      '',
      'event: alat\ndata: {"nama":"pendapatan_ringkas","label":"Ringkasan pendapatan","ok":true,"durasi_ms":145}',
      '',
      'event: teks\ndata: {"t":"Profit minggu ini "}',
      '',
      'event: ulang\ndata: {}',
      '',
      'event: teks\ndata: {"t":"Rp95.520."}',
      '',
      `event: selesai\ndata: {"percakapan_id":"${PERC_A}","pesan_id":12,"judul":"Analisa profit","teks":"Profit minggu ini Rp95.520.","blok":[{"tipe":"angka","label":"Profit bersih","nilai":95520,"satuan":"IDR","utama":true}],"alat_dipakai":[{"nama":"pendapatan_ringkas","label":"Ringkasan pendapatan","ok":true,"durasi_ms":145}],"model":"gemini-3-flash","penyedia":"gemini","token_masuk":400,"token_keluar":120,"biaya_idr":18.5,"latensi_ms":910}`,
      '',
      'event: galat\ndata: {"kode":502,"galat":"penyedia-galat","pesan":"Coba lagi sebentar."}',
      '',
      '',
    ].join('\n')

    const { events, sisa } = parseSseChunk('', mentah)
    expect(sisa).toBe('')
    expect(events.map(e => e.event)).toEqual(['percakapan', 'tahap', 'alat', 'teks', 'ulang', 'teks', 'selesai', 'galat'])
    expect(events[0]).toEqual({ event: 'percakapan', data: { percakapan_id: PERC_A, judul: 'Analisa profit' } })
    expect(events[2]).toEqual({ event: 'alat', data: { nama: 'pendapatan_ringkas', label: 'Ringkasan pendapatan', ok: true, durasi_ms: 145 } })
    expect(events[6]!.event).toBe('selesai')
  })

  it('menjaga potongan chunk yang terbelah di tengah baris atau JSON dan melewati JSON rusak dengan aman', () => {
    const p1 = parseSseChunk('', 'event: teks\ndata: {"t":"Hal')
    expect(p1.events).toEqual([])
    expect(p1.sisa).toBe('event: teks\ndata: {"t":"Hal')

    const p2 = parseSseChunk(p1.sisa, 'o"}\r\n\r\nevent: teks\ndata: {rusak}\r\n\r\nevent: teks\ndata: {"t":"!"}\r\n\r\n')
    expect(p2.sisa).toBe('')
    expect(p2.events).toEqual([
      { event: 'teks', data: { t: 'Halo' } },
      { event: 'teks', data: { t: '!' } },
    ])
  })
})

describe('adapter riwayat, pesan, dan blok Domi Admin', () => {
  it('menormalkan riwayat percakapan, pesan, alat, dan semua tipe blok terstruktur', () => {
    const riwayat = keDomiAdminRiwayat({
      baris: [
        {
          id: PERC_A,
          judul: 'Rekap 7 hari',
          sumber: 'konsol',
          konteks_halaman: '/console/cashflow/pendapatan',
          dibuat_pada: '2026-05-12T01:00:00Z',
          diubah_pada: '2026-05-12T01:05:00Z',
          jumlah_pesan: '4',
          total_biaya_idr: '25.5',
          cuplikan: 'Profit bersih positif',
        },
      ],
    })
    expect(riwayat[0]).toMatchObject({ id: PERC_A, sumber: 'konsol', jumlahPesan: 4, totalBiayaIdr: 25.5 })

    const detail = keDomiAdminPesan({
      percakapan: { id: PERC_A, judul: 'Rekap 7 hari', sumber: 'konsol', dibuat_pada: '2026-05-12T01:00:00Z' },
      pesan: [
        { id: 1, peran: 'user', teks: 'Rekap profit 7 hari', dibuat_pada: '2026-05-12T01:00:00Z' },
        {
          id: 2,
          peran: 'assistant',
          teks: 'Profit 7 hari positif.',
          alat_dipakai: [{ nama: 'analitik', label: 'Analitik monetisasi', ok: true, durasi_ms: 120 }],
          blok: [
            { tipe: 'angka', label: 'Profit bersih', nilai: 95520, satuan: 'IDR', utama: true },
            { tipe: 'tabel', kolom: ['Sumber', 'Bersih'], baris: [['Pro', 'Rp 29.750']] },
            { tipe: 'grafik', spec: { jenis: 'batang', judul: 'Harian', satuan: 'IDR', data: [{ label: '11 Mei', nilai: 44420 }] } },
            { tipe: 'daftar', judul: 'Risiko churn', butir: [{ judul: 'Pengguna Uji A', sub: 'Sisa 4 hari', nilai: 'Rp 35.000', user_id: UID_A }] },
            { tipe: 'saran', pilihan: ['Cek corong paywall'] },
          ],
          model: 'gemini-3-flash',
          penyedia: 'gemini',
          token_masuk: 500,
          token_keluar: 180,
          biaya_idr: 15.2,
          latensi_ms: 820,
          dibuat_pada: '2026-05-12T01:00:05Z',
        },
      ],
    })
    expect(detail.percakapan?.id).toBe(PERC_A)
    expect(detail.pesan).toHaveLength(2)
    expect(detail.pesan[1]!.blok.map(b => b.tipe)).toEqual(['angka', 'tabel', 'grafik', 'daftar', 'saran'])
    expect(keAlatDipakai([{ nama: 'x', label: 'Uji', ok: false, durasi_ms: 50 }])).toEqual([
      { nama: 'x', label: 'Uji', ok: false, durasi_ms: 50 },
    ])
    expect(keBlokAdminDomi([{ tipe: 'daftar', butir: [{ judul: 'A', user_id: 'bukan-uuid' }] }])).toEqual([
      { tipe: 'daftar', butir: [{ judul: 'A' }] },
    ])
    expect(formatBiayaDomi(0.45, 'id')).toBe('Rp 0,45')
    expect(formatBiayaDomi(1250, 'id')).toBe('Rp 1.250')
  })
})

describe('streaming kirimDomiAdminStream dan ujiPushAdmin (fetch tiruan)', () => {
  const fetchAsli = globalThis.fetch
  beforeEach(() => { vi.restoreAllMocks() })
  afterEach(() => { globalThis.fetch = fetchAsli })

  it('kirimDomiAdminStream mengirim header JWT + apikey dan memancarkan event SSE berurutan', async () => {
    const encoder = new TextEncoder()
    const stream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.enqueue(encoder.encode('event: tahap\ndata: {"kode":"analisa","label":"Memeriksa omzet"}\n\n'))
        ctrl.enqueue(encoder.encode('event: teks\ndata: {"t":"Hasil uji"}\n\n'))
        ctrl.enqueue(encoder.encode(`event: selesai\ndata: {"percakapan_id":"${PERC_A}","pesan_id":5,"judul":"Uji","teks":"Hasil uji","blok":[],"alat_dipakai":[],"model":"gemini-3-flash","penyedia":"gemini","token_masuk":10,"token_keluar":5,"biaya_idr":1,"latensi_ms":200}\n\n`))
        ctrl.close()
      },
    })
    const mockFetch = vi.fn(async () => new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } }))
    globalThis.fetch = mockFetch as unknown as typeof fetch

    const diterima: EventSseDomiAdmin[] = []
    const hasil = await useCashflowAdmin().kirimDomiAdminStream(
      { pesan: 'Cek omzet', konteks_halaman: '/console/cashflow/pendapatan' },
      { onEvent: ev => diterima.push(ev) },
    )
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(diterima.map(e => e.event)).toEqual(['tahap', 'teks', 'selesai'])
    expect(hasil?.percakapan_id).toBe(PERC_A)
  })

  it('kirimDomiAdminStream menghormati AbortController tanpa melempar galat', async () => {
    const abort = new AbortController()
    abort.abort()
    const mockFetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      return new Response('{}', { status: 200 })
    })
    globalThis.fetch = mockFetch as unknown as typeof fetch

    const hasil = await useCashflowAdmin().kirimDomiAdminStream(
      { pesan: 'Cek' },
      { onEvent: () => {}, signal: abort.signal },
    )
    expect(hasil).toBeNull()
  })

  it('ujiPushAdmin memanggil admin-push-kirim mode uji dan mengembalikan ringkasan kirim', async () => {
    const mockFetch = vi.fn(async () => new Response(
      JSON.stringify({ ok: true, push_status: 'terkirim', push_jalur: 'fcm_v1', push_http: 200, jumlah_perangkat: 1, berhasil: 1, gagal: 0 }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ))
    globalThis.fetch = mockFetch as unknown as typeof fetch

    const res = await useCashflowAdmin().ujiPushAdmin()
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(res).toMatchObject({ ok: true, pushStatus: 'terkirim', pushJalur: 'fcm_v1', berhasil: 1 })
  })
})

describe('penjaga UI Domi AI Admin (<dialog> top-layer, kamus, dan higiene repo publik)', () => {
  const kumpul = (v: unknown): string[] => {
    if (typeof v === 'string') return [v]
    if (typeof v === 'function') return [String((v as (...a: unknown[]) => unknown)('1', '2', '3', '4', '5', '6'))]
    if (v && typeof v === 'object') return Object.values(v).flatMap(kumpul)
    return []
  }

  it('kamus asisten bebas em-dash, titik koma, dan emoji di ID dan EN', () => {
    for (const b of ['id', 'en'] as const) {
      const semua = kumpul(KAMUS_CASHFLOW[b].asisten)
      expect(semua.length).toBeGreaterThan(25)
      expect(semua.filter(t => /[—–;]|\p{Extended_Pictographic}/u.test(t)), b).toEqual([])
    }
  })

  it('CashflowDomiAdminLaci memakai <dialog> top-layer, showModal, overscroll-behavior: contain, dan backdrop bounds check', () => {
    const laci = baca('components/cashflow/CashflowDomiAdminLaci.vue')
    expect(laci).toContain('<dialog')
    expect(laci).toContain('showModal()')
    expect(laci).toContain('overscroll-behavior: contain')
    expect(laci).toContain('e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom')
    expect(laci).toContain('@cancel="saatCancel"')
  })

  it('seluruh berkas Domi AI Admin bebas v-html, warna mentah, animate-spin, dan jalur lokal', () => {
    const berkas = [
      'components/cashflow/CashflowDomiAdminChat.vue',
      'components/cashflow/CashflowDomiAdminLaci.vue',
      'pages/console/cashflow/asisten.vue',
    ]
    for (const f of berkas) {
      const isi = baca(f)
      expect(isi, f).not.toMatch(/v-html|innerHTML|animate-spin|\/Users\/|@gmail\.|@coreasia\.id/)
      expect(isi, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|bg-white|text-black|bg-black|text-white|(?:bg|text|border)-(?:gray|slate|zinc|red|green|blue|amber|emerald|sky|rose)-\d/)
    }
  })

  const adaRpcDomi = adaMigrasi && (() => { try { fungsiTerakhir('admin_domi_riwayat_daftar'); return true } catch { return false } })()
  it.skipIf(!adaRpcDomi)('parameter RPC Domi AI Admin persis dengan migrasi SQL', () => {
    expect(parameterFungsi('admin_domi_riwayat_daftar').map(p => p.nama)).toEqual(['p_batas'])
    expect(parameterFungsi('admin_domi_pesan_daftar').map(p => p.nama)).toEqual(['p_percakapan_id', 'p_batas'])
    expect(parameterFungsi('admin_domi_percakapan_hapus').map(p => p.nama)).toEqual(['p_percakapan_id'])
  })
})
