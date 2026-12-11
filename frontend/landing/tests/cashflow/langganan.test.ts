/**
 * Halaman Langganan Pro: adapter (baris pembatalan, rekap per alasan dan per
 * jenis, kursor, gabung halaman), kontrak terkunci lewat contoh jawaban dan
 * Supabase tiruan, galat, kamus, penjaga halaman, dan kontrak terhadap
 * migrasi CashFlow.
 *
 * Kontrak terkunci (bentuk jsonb admin_pro_batal_daftar) ditulis sekali di
 * KONTRAK dan dibandingkan dengan contoh jawaban. Begitu fungsinya ada di
 * folder migrasi CashFlow (tests/cashflow/migrasi.ts), bentuk yang sama
 * dibandingkan dengan badan fungsinya. Sebelum itu bagian migrasi DILEWATI
 * dan terlihat "skipped".
 *
 * Semua id, samaran, waktu, dan tulisan survei di sini karangan.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { computed, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ALASAN_BATAL, ALASAN_TAMPIL, BATAS_DAFTAR_LANGGANAN, JENIS_BATAL, JENIS_REKAP, PAKET_PRO, PANJANG_TEKS_SURVEI, PERIODE_LANGGANAN,
  POLA_ALASAN, STATUS_TOKEN,
  alasanTampil, barisLangganan, gabungLangganan, halamanLangganan, keBatalPro, keRekapLangganan, kursorLangganan, masihBerhak,
  persenDari, pillStatusToken, samaranDari, teksSurvei,
  type BatalProDTO, type DaftarBatalProDTO,
} from '../../adapters/cashflowLangganan'
import {
  adaMigrasi, DIR_MIGRASI, fungsiTerakhir, parameterFungsi, pohonContoh, semuaPohonJsonb, urutPohon, type PohonKunci,
} from './migrasi'
import { KAMUS_CASHFLOW } from '../../composables/cashflow/useCashflowI18n'

// ── Global tiruan (tanpa Nuxt, lihat vitest.config.ts) ───────────────────
type Jawab = { data: unknown; error: unknown }
const panggilan: Array<{ nama: string; a: Record<string, unknown> }> = []
let jawaban: Jawab = { data: null, error: null }
const sb = {
  auth: { getSession: async () => ({ data: { session: { access_token: 'x' } } }), signOut: async () => ({}) },
  rpc: async (nama: string, a: Record<string, unknown>) => { panggilan.push({ nama, a }); return jawaban },
}
vi.stubGlobal('ref', ref)
vi.stubGlobal('computed', computed)
vi.stubGlobal('useAdminAuth', () => ({ user: ref({ id: 'a', email: 'staf@contoh.id' }) }))
vi.stubGlobal('useCashflowSesi', () => ({ ambil: async () => sb, sambung: async () => ({ ok: true }), perluSambung: () => false, pelaku: ref('staf@contoh.id') }))
vi.stubGlobal('useCashflowI18n', () => ({ tcf: (k: string) => k }))
vi.stubGlobal('useRoute', () => ({ fullPath: '/console/cashflow/langganan' }))
vi.stubGlobal('useToast', () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }))
vi.stubGlobal('navigateTo', vi.fn())
const { useCashflowAdmin, petakanGalat } = await import('~/composables/cashflow/useCashflowAdmin')

const AKAR = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..')
const baca = (rel: string) => readFileSync(join(AKAR, rel), 'utf8')

const RPC = 'admin_pro_batal_daftar'
const U1 = '0a1b2c3d-0000-4000-8000-000000000001'
const U2 = 'f9e8d7c6-0000-4000-8000-000000000002'
const W_BATAL = '2026-03-04T05:06:07.123456+00:00'
const W_LIHAT = '2026-03-04T05:06:11.654321+00:00'
const W_AKHIR = '2026-03-25T08:09:00+00:00'
const W_LAMA = '2026-02-02T03:00:00+00:00'

/* Kontrak terkunci (spek 8.2): kunci jsonb persis seperti yang dijanjikan RPC.
   per_alasan berkunci dinamis (kode Google), jadi diwakili satu contoh kunci. */
const KONTRAK: PohonKunci = {
  rekap: {
    total: null,
    per_jenis: { pengguna: null, sistem: null, developer: null },
    per_alasan: { CANCEL_SURVEY_REASON_COST_RELATED: null, tanpa_survei: null },
    masih_berhak: null,
    dipulihkan: null,
  },
  baris: {
    user_id: null, samaran: null, base_plan_id: null, jenis: null, alasan: null, alasan_teks: null,
    batal_pada: null, terlihat_pada: null, berakhir_pada: null, status: null, auto_renew: null,
  },
  lanjut: null,
}

const BARIS_LAIN: BatalProDTO = {
  user_id: U1, samaran: 'U-0A1B2C', base_plan_id: 'bulanan', jenis: 'pengguna',
  alasan: 'CANCEL_SURVEY_REASON_OTHERS', alasan_teks: 'Saya pakai catatan kertas saja <b>dulu</b>',
  batal_pada: W_BATAL, terlihat_pada: W_LIHAT, berakhir_pada: W_AKHIR, status: 'batal', auto_renew: false,
}
const BARIS_SISTEM: BatalProDTO = {
  user_id: U2, samaran: 'U-F9E8D7', base_plan_id: 'tahunan', jenis: 'sistem',
  alasan: null, alasan_teks: null,
  batal_pada: null, terlihat_pada: W_LAMA, berakhir_pada: W_LAMA, status: 'habis', auto_renew: null,
}
const DAFTAR: DaftarBatalProDTO = {
  rekap: {
    // Sesuai kontrak: per_alasan hanya menghitung jenis pengguna, jumlahnya = per_jenis.pengguna.
    total: 3,
    per_jenis: { pengguna: 2, sistem: '1', developer: 0 },
    per_alasan: { CANCEL_SURVEY_REASON_COST_RELATED: 0, tanpa_survei: 1, CANCEL_SURVEY_REASON_OTHERS: 1 } as Record<string, number>,
    masih_berhak: 1,
    dipulihkan: 0,
  },
  baris: [BARIS_LAIN, BARIS_SISTEM],
  lanjut: W_LAMA,
}

beforeEach(() => {
  panggilan.length = 0
  jawaban = { data: null, error: null }
})

// ── Adapter ──────────────────────────────────────────────────────────────
describe('adapter: baris pembatalan', () => {
  it('memetakan setiap kunci; kode alasan Google jadi alasan yang dikenal', () => {
    const b = keBatalPro(BARIS_LAIN)
    expect(b).toEqual({
      kunci: expect.any(String),
      userId: U1, samaran: 'U-0A1B2C', paket: 'bulanan', jenis: 'pengguna', alasan: 'OTHERS',
      teks: 'Saya pakai catatan kertas saja <b>dulu</b>',
      batalIso: W_BATAL, terlihatIso: W_LIHAT, berakhirIso: W_AKHIR, status: 'batal', autoRenew: false,
    })
    const s = keBatalPro(BARIS_SISTEM)
    expect([s.alasan, s.teks, s.batalIso, s.autoRenew, s.jenis]).toEqual([null, null, null, null, 'sistem'])
  })

  it('enam enum Google dikenal; kode sah yang baru jadi kode_baru; bentuk rusak jadi tanpa survei', () => {
    for (const a of ALASAN_BATAL) expect(alasanTampil(`CANCEL_SURVEY_REASON_${a}`)).toBe(a)
    expect(alasanTampil('CANCEL_SURVEY_REASON_PRICE_TOO_HIGH')).toBe('kode_baru')
    for (const rusak of ['cost_related', 'CANCEL_SURVEY_REASON_', 'CANCEL_SURVEY_REASON_cost', 'OTHERS', 42, null, '', '  ']) {
      expect(alasanTampil(rusak), String(rusak)).toBeNull()
    }
    // Regex console sama dengan check kolom server.
    expect(POLA_ALASAN.source).toBe('^CANCEL_SURVEY_REASON_[A-Z_]{1,40}$')
  })

  it('nilai asing jatuh ke null, tidak dipaksa; user_id bukan UUID dibuang', () => {
    const b = keBatalPro({
      ...BARIS_LAIN, user_id: 'bukan-uuid', samaran: '<script>', base_plan_id: 'mingguan', jenis: 'robot',
      status: 'dibekukan', auto_renew: 'ya' as unknown as boolean, batal_pada: 'kemarin', terlihat_pada: '', berakhir_pada: null,
    })
    expect([b.userId, b.samaran, b.paket, b.jenis, b.status, b.autoRenew, b.batalIso, b.terlihatIso, b.berakhirIso])
      .toEqual([null, null, null, null, null, null, null, null, null])
  })

  it('samaran dari server, atau dibentuk dari user_id dengan pola server', () => {
    expect(samaranDari('U-ABCDEF', U1)).toBe('U-ABCDEF')
    expect(samaranDari(null, U1)).toBe('U-0A1B2C')
    expect(samaranDari('u-abcdef', U2)).toBe('U-F9E8D7')
    expect(samaranDari(null, null)).toBeNull()
    expect(keBatalPro({ ...BARIS_LAIN, user_id: U1.toUpperCase(), samaran: null }).samaran).toBe('U-0A1B2C')
  })

  it('tulisan survei: dipangkas, kosong jadi null, dipotong 500 huruf tanpa membelah emoji', () => {
    expect(teksSurvei('  ok  ')).toBe('ok')
    expect(teksSurvei('   ')).toBeNull()
    expect(teksSurvei(12)).toBeNull()
    const pas = '🙂'.repeat(PANJANG_TEKS_SURVEI)
    expect(teksSurvei(pas)).toBe(pas)
    const lebih = teksSurvei(`${'a'.repeat(PANJANG_TEKS_SURVEI - 1)}🙂🙂`)!
    expect(Array.from(lebih)).toHaveLength(PANJANG_TEKS_SURVEI + 1)
    expect(lebih.endsWith('🙂…')).toBe(true)
  })

  it('tulisan survei tetap teks apa adanya (tag tidak ditafsirkan)', () => {
    expect(keBatalPro(BARIS_LAIN).teks).toContain('<b>dulu</b>')
  })
})

describe('adapter: rekap', () => {
  it('angka teks terbaca, nol dibuang dari per alasan, terbanyak dulu, per jenis selalu tiga', () => {
    expect(keRekapLangganan(DAFTAR.rekap)).toEqual({
      total: 3,
      perJenis: [{ jenis: 'pengguna', jumlah: 2 }, { jenis: 'sistem', jumlah: 1 }, { jenis: 'developer', jumlah: 0 }],
      perAlasan: [{ alasan: 'OTHERS', jumlah: 1 }, { alasan: 'tanpa_survei', jumlah: 1 }],
      olehPengguna: 2,
      masihBerhak: 1,
      dipulihkan: 0,
    })
  })

  it('kode yang belum dikenal digabung ke kode_baru; jumlahnya tetap sama dengan pembatalan oleh pengguna', () => {
    const r = keRekapLangganan({
      total: 9, per_jenis: { pengguna: 7, sistem: 2 }, masih_berhak: 0, dipulihkan: 0,
      per_alasan: { CANCEL_SURVEY_REASON_A_BARU: 2, CANCEL_SURVEY_REASON_B_BARU: '1', CANCEL_SURVEY_REASON_COST_RELATED: 3, aneh: 1 },
    })!
    expect(r.perAlasan).toEqual([{ alasan: 'kode_baru', jumlah: 4 }, { alasan: 'COST_RELATED', jumlah: 3 }])
    expect(r.perAlasan.reduce((n, a) => n + a.jumlah, 0)).toBe(r.olehPengguna)
    expect(r.perJenis.map(j => j.jumlah)).toEqual([7, 2, 0])
  })

  it('angka rusak jadi 0, bukan NaN; rekap tidak ada jadi null', () => {
    const r = keRekapLangganan({ total: 'banyak', per_jenis: null, per_alasan: null, masih_berhak: -2, dipulihkan: 1.5 })!
    expect([r.total, r.masihBerhak, r.dipulihkan, r.perAlasan, r.olehPengguna]).toEqual([0, 0, 0, [], 0])
    expect(keRekapLangganan(null)).toBeNull()
    expect(keRekapLangganan([1, 2])).toBeNull()
  })

  it('persen dari total; total nol tanpa persen', () => {
    expect(persenDari(1, 3)).toBe(33)
    expect(persenDari(0, 0)).toBeNull()
  })

  it('persen alasan dihitung dari pembatalan oleh pengguna, persen jenis dari total', () => {
    const ringkas = baca('components/cashflow/CashflowLanggananRingkas.vue')
    expect(ringkas).toMatch(/persen: persenDari\(a\.jumlah, props\.rekap\.olehPengguna\)/)
    expect(ringkas).toMatch(/persen: persenDari\(j\.jumlah, props\.rekap\.total\)/)
  })
})

describe('adapter: halaman berikutnya', () => {
  it('jawaban daftar: elemen bukan objek dibuang, rekap dan kursor terbaca apa adanya', () => {
    const h = halamanLangganan({ ...DAFTAR, baris: [BARIS_LAIN, null, 'x', BARIS_SISTEM] })
    expect(h.baris.map(b => b.samaran)).toEqual(['U-0A1B2C', 'U-F9E8D7'])
    expect(h.rekap?.total).toBe(3)
    // Presisi mikrodetik kursor tidak hilang.
    expect(halamanLangganan({ ...DAFTAR, lanjut: W_LIHAT }).lanjut).toBe(W_LIHAT)
    expect(barisLangganan(null)).toEqual([])
    expect(halamanLangganan('rusak')).toEqual({ rekap: null, baris: [], lanjut: null })
  })

  it('gabung tanpa ganda, urutan server dipertahankan', () => {
    const a = keBatalPro(BARIS_LAIN)
    const b = keBatalPro(BARIS_SISTEM)
    const c = keBatalPro({ ...BARIS_SISTEM, terlihat_pada: '2026-01-05T00:00:00+00:00' })
    expect(gabungLangganan([a, b], [b, c, c]).map(x => x.terlihatIso)).toEqual([W_LIHAT, W_LAMA, '2026-01-05T00:00:00+00:00'])
    // Pengguna yang sama dengan dua pembatalan berbeda tetap dua baris.
    expect(new Set([a, keBatalPro({ ...BARIS_LAIN, terlihat_pada: W_LAMA })].map(x => x.kunci)).size).toBe(2)
  })

  it('kursor: lanjut dipakai bila ada baris baru dan kursornya bergerak', () => {
    const baris = [keBatalPro(BARIS_LAIN)]
    expect(kursorLangganan(null, { baris, lanjut: W_LAMA })).toBe(W_LAMA)
    expect(kursorLangganan(W_LAMA, { baris, lanjut: W_LAMA })).toBeNull()
    expect(kursorLangganan(null, { baris: [], lanjut: W_LAMA })).toBeNull()
    expect(kursorLangganan(null, { baris, lanjut: null })).toBeNull()
  })

  it('masih berhak hanya untuk status batal yang masa bayarnya belum lewat', () => {
    const kini = Date.parse('2026-03-11T13:00:00Z')
    expect(masihBerhak({ status: 'batal', berakhirIso: W_AKHIR }, kini)).toBe(true)
    expect(masihBerhak({ status: 'batal', berakhirIso: W_LAMA }, kini)).toBe(false)
    expect(masihBerhak({ status: 'aktif', berakhirIso: W_AKHIR }, kini)).toBe(false)
    expect(masihBerhak({ status: 'batal', berakhirIso: null }, kini)).toBe(false)
    expect(masihBerhak({ status: 'batal', berakhirIso: W_AKHIR }, Number.NaN)).toBe(false)
  })

  it('lencana status: aktif hijau, tenggang dan tertahan emas, batal merah, sisanya redup', () => {
    expect(pillStatusToken('aktif')).toBe('ca-pill-emerald')
    expect(pillStatusToken('tenggang')).toBe('ca-pill-gold')
    expect(pillStatusToken('batal')).toBe('ca-pill-danger')
    expect(pillStatusToken('habis')).toBe('ca-pill-muted')
    expect(pillStatusToken(null)).toBe('ca-pill-muted')
  })
})

describe('kontrak terkunci: contoh jawaban dan Supabase tiruan', () => {
  it('contoh jawaban memuat persis kunci kontrak (per_alasan dinamis tidak dibandingkan)', () => {
    const contoh = urutPohon(pohonContoh(DAFTAR))!
    const harap = urutPohon(KONTRAK)!
    const tanpaDinamis = (p: PohonKunci) => ({ ...p, rekap: { ...(p.rekap as PohonKunci), per_alasan: null } })
    expect(tanpaDinamis(contoh)).toEqual(tanpaDinamis(harap))
  })

  it('tanpa argumen: bawaan sama dengan RPC (90, 50, null)', async () => {
    jawaban = { data: DAFTAR, error: null }
    await useCashflowAdmin().proBatalDaftar()
    expect(panggilan).toEqual([{ nama: RPC, a: { p_hari: 90, p_batas: 50, p_sebelum: null } }])
  })

  it('halaman pertama: p_hari dari rentang, p_batas, p_sebelum null', async () => {
    jawaban = { data: DAFTAR, error: null }
    const h = halamanLangganan(await useCashflowAdmin().proBatalDaftar(90, BATAS_DAFTAR_LANGGANAN, null))
    expect(h.baris).toHaveLength(2)
    expect(panggilan).toEqual([{ nama: RPC, a: { p_hari: 90, p_batas: BATAS_DAFTAR_LANGGANAN, p_sebelum: null } }])
  })

  it('muat lebih banyak: p_sebelum = lanjut jawaban sebelumnya, rentang ikut', async () => {
    jawaban = { data: { ...DAFTAR, baris: [], lanjut: null }, error: null }
    await useCashflowAdmin().proBatalDaftar(365, BATAS_DAFTAR_LANGGANAN, W_LIHAT)
    expect(panggilan.at(-1)).toEqual({ nama: RPC, a: { p_hari: 365, p_batas: BATAS_DAFTAR_LANGGANAN, p_sebelum: W_LIHAT } })
  })

  it('batas halaman dan rentang di dalam jepit server (1..200 dan 1..365), bawaan 90 seperti RPC', () => {
    expect(BATAS_DAFTAR_LANGGANAN).toBeGreaterThanOrEqual(1)
    expect(BATAS_DAFTAR_LANGGANAN).toBeLessThanOrEqual(200)
    for (const h of PERIODE_LANGGANAN) expect(Number(h)).toBeGreaterThanOrEqual(1)
    for (const h of PERIODE_LANGGANAN) expect(Number(h)).toBeLessThanOrEqual(365)
    expect(baca('pages/console/cashflow/langganan.vue')).toMatch(/bawaan: '90'/)
  })

  it('izin: 42501 izin-kurang (tanpa view atau tanpa pii) = izin, tanpa hint = bukan admin', async () => {
    jawaban = { data: null, error: { code: '42501', message: 'Butuh izin cashflow:pii.', hint: 'izin-kurang' } }
    expect(await useCashflowAdmin().proBatalDaftar(90, BATAS_DAFTAR_LANGGANAN, null).catch((e: unknown) => e)).toMatchObject({ jenis: 'izin' })
    jawaban = { data: null, error: { code: '42501', message: 'Bukan admin platform.' } }
    expect(await useCashflowAdmin().proBatalDaftar(90, BATAS_DAFTAR_LANGGANAN, null).catch((e: unknown) => e)).toMatchObject({ jenis: 'bukan-admin' })
  })

  it('RPC belum ada (PGRST202, atau 42883 yang menyebut RPC itu sendiri) = belum aktif', async () => {
    jawaban = { data: null, error: { code: 'PGRST202', hint: null, message: `Could not find the function public.${RPC}(p_batas, p_hari, p_sebelum) in the schema cache` } }
    await expect(useCashflowAdmin().proBatalDaftar(90, BATAS_DAFTAR_LANGGANAN, null)).rejects.toMatchObject({ jenis: 'belum-aktif' })
    jawaban = { data: null, error: { code: '42883', hint: null, message: `function public.${RPC}(p_hari => integer) does not exist` } }
    await expect(useCashflowAdmin().proBatalDaftar(90, BATAS_DAFTAR_LANGGANAN, null)).rejects.toMatchObject({ jenis: 'belum-aktif' })
    expect(petakanGalat({ code: '42883', message: 'function public.admin_catat_baca() does not exist' }, RPC).jenis).toBe('lain')
  })
})

// ── Kamus, penjaga halaman, dan kebersihan teks ──────────────────────────
const ambil = (bahasa: 'id' | 'en', jalur: string): unknown =>
  jalur.split('.').reduce<unknown>((a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined), KAMUS_CASHFLOW[bahasa])
function semuaTeks(v: unknown): string[] {
  if (typeof v === 'string') return [v]
  if (typeof v === 'function') return [String((v as (...a: unknown[]) => unknown)(3, 'x', 'y'))]
  if (v && typeof v === 'object') return Object.values(v).flatMap(semuaTeks)
  return []
}
const HAL = 'pages/console/cashflow/langganan.vue'
const KOMPONEN = ['components/cashflow/CashflowLanggananRingkas.vue', 'components/cashflow/CashflowLanggananTabel.vue']
const BERKAS_BARU = [HAL, ...KOMPONEN, 'adapters/cashflowLangganan.ts', 'tests/cashflow/langganan.test.ts', 'scripts/uji-console-langganan-headless.mjs']

describe('kamus Langganan', () => {
  it('kunci dinamis halaman ada di ID dan EN', () => {
    const jalur = [
      'nav.langganan',
      ...ALASAN_TAMPIL.map(a => `langganan.alasan.${a}`),
      ...['tanpa_survei', 'kode_baru'].map(a => `langganan.alasanKet.${a}`),
      ...JENIS_BATAL.map(j => `langganan.jenis.${j}`),
      ...JENIS_BATAL.map(j => `langganan.jenisKet.${j}`),
      ...JENIS_REKAP.map(j => `langganan.jenis.${j}`),
      ...STATUS_TOKEN.map(s => `langganan.status.${s}`),
      ...PAKET_PRO.map(p => `langganan.paket.${p}`),
      ...['nyala', 'mati'].map(p => `langganan.perpanjangan.${p}`),
      'langganan.belumAktif', 'langganan.izinKurang', 'langganan.kosong', 'langganan.catatan', 'langganan.bukanSurvei',
      'langganan.kosongRekap',
    ]
    const hilang = jalur.flatMap(j => (['id', 'en'] as const).filter(b => typeof ambil(b, j) !== 'string').map(b => `${b}:${j}`))
    expect(hilang).toEqual([])
  })

  it('teks tanpa em-dash, titik koma, atau emoji', () => {
    for (const b of ['id', 'en'] as const) {
      const teks = [...semuaTeks(ambil(b, 'langganan')), String(ambil(b, 'nav.langganan'))]
      expect(teks.length).toBeGreaterThan(40)
      expect(teks.filter(t => /[—–;]|\p{Extended_Pictographic}/u.test(t)), b).toEqual([])
    }
  })

  it('kalimat berfungsi menyebut angkanya, jamak Inggris benar', () => {
    const f = (b: 'id' | 'en', k: string) => ambil(b, k) as (...a: unknown[]) => string
    expect(f('id', 'langganan.ditampilkan')(2)).toBe('2 pembatalan ditampilkan')
    expect(f('en', 'langganan.ditampilkan')(1)).toBe('1 cancellation shown')
    expect(f('en', 'langganan.ditampilkan')(4)).toBe('4 cancellations shown')
    expect(f('id', 'langganan.ubin.totalKet')('90')).toBe('Dalam 90 hari terakhir')
  })

  it('catatan rekap menyebut bahwa pembelian uji dan pergantian paket tidak dihitung', () => {
    expect(String(ambil('id', 'langganan.catatan'))).toMatch(/uji dan pergantian paket tidak ikut dihitung/)
    expect(String(ambil('en', 'langganan.catatan'))).toMatch(/Test purchases and plan changes are not counted/)
  })
})

describe('penjaga halaman Langganan', () => {
  it('berkas ada; penjaga console + admin CashFlow; tertaut dari navigasi sesudah Gerai', () => {
    for (const f of [HAL, ...KOMPONEN, 'adapters/cashflowLangganan.ts']) expect(existsSync(join(AKAR, f)), f).toBe(true)
    expect(baca(HAL)).toMatch(/definePageMeta\(\{ layout: 'console', middleware: \['console', 'cashflow-admin'\] \}\)/)
    expect(baca('utils/cashflow/navigasi.ts')).toMatch(/'lucide:store' \},\n\s+\{ kunci: 'langganan', jalur: '\/console\/cashflow\/langganan'/)
  })

  it('server hanya dipanggil halaman lewat useCashflowAdmin; komponen tidak mengambil data', () => {
    const hal = baca(HAL)
    expect(hal).toMatch(/useCashflowAdmin\(\)/)
    expect(hal).not.toMatch(/\.rpc\(|\$fetch|useFetch|supabase/i)
    for (const k of KOMPONEN) expect(baca(k), k).not.toMatch(/useCashflowAdmin|\.rpc\(|\$fetch|useFetch/)
  })

  it('tanpa muat berkala: setiap panggilan menulis audit di server', () => {
    for (const f of [HAL, ...KOMPONEN]) expect(baca(f), f).not.toMatch(/setInterval|setTimeout|useIntervalFn|useTimeoutPoll/)
  })

  it('satu panggilan per bukaan: hanya onMounted yang memuat, watch rentang tanpa immediate', () => {
    const hal = baca(HAL)
    expect(hal.match(/onMounted\(/g)).toHaveLength(1)
    expect(hal).toMatch(/onMounted\(\(\) => \{ void muatAwal\(\) \}\)/)
    expect(hal).toMatch(/watch\(\(\) => q\.value\.hari, \(\) => \{ void muatAwal\(\) \}\)\n/)
    expect(hal).not.toMatch(/immediate|watchEffect|useAsyncData|useLazyAsyncData|onBeforeMount|onActivated/)
  })

  it('belum aktif, izin, galat dengan Coba lagi, kosong, dan muat lebih banyak memakai lanjut', () => {
    const hal = baca(HAL)
    expect(hal).toMatch(/galat\.value\?\.jenis === 'belum-aktif'/)
    expect(hal).toMatch(/jenis="belum-aktif"[^>]*:pesan="tcf\('langganan\.belumAktif'\)"/)
    expect(hal).toMatch(/<CashflowIzinKurang v-else-if="galat\?\.jenis === 'izin'"[^>]*baca \/>/)
    expect(hal).toMatch(/<CashflowKeadaan\s+v-else-if="pesanGalat" jenis="galat"[^>]*:pesan="pesanGalat"\s+:label-ulang="tcf\('langganan\.cobaLagi'\)"[^>]*@ulang="muatAwal"/)
    expect(hal).toMatch(/tcf\('langganan\.kosong'\)/)
    expect(hal).toMatch(/api\.proBatalDaftar\(Number\(q\.value\.hari\), BATAS_DAFTAR_LANGGANAN, null\)/)
    expect(hal).toMatch(/api\.proBatalDaftar\(Number\(hari\), BATAS_DAFTAR_LANGGANAN, sebelum\)/)
    expect(hal).toMatch(/lanjut\.value = kursorLangganan\(sebelum, h\)/)
    expect(hal).toMatch(/<CashflowLanggananRingkas v-if="rekap" :rekap="rekap" :hari="q\.hari" \/>/)
  })

  it('tulisan survei teks polos: tanpa v-html, interpolasi biasa', () => {
    for (const f of [HAL, ...KOMPONEN]) expect(baca(f), f).not.toMatch(/v-html|innerHTML/)
    expect(baca(KOMPONEN[1]!)).toMatch(/>\{\{ b\.teks \}\}<\/blockquote>/)
  })

  /* break-words tidak mengecilkan lebar minimum sel di tabel ber-layout auto, jadi tautan panjang
     tanpa spasi melebarkan kolom Alasan dan mendorong kolom Status keluar layar. */
  it('tulisan survei tanpa spasi dipatahkan di mana saja, di tabel maupun kartu ponsel', () => {
    const kutip = baca(KOMPONEN[1]!).match(/<blockquote[^>]*>/g) ?? []
    expect(kutip).toHaveLength(2)
    for (const b of kutip) {
      expect(b).toMatch(/\[overflow-wrap:anywhere\]/)
      expect(b).not.toMatch(/break-words/)
    }
  })

  it('label alasan lewat kamus, kode Google tidak pernah tampil mentah', () => {
    const tabel = baca(KOMPONEN[1]!)
    expect(tabel).not.toMatch(/\{\{\s*b\.alasan\s*\}\}/)
    expect(tabel).toMatch(/tcf\(`langganan\.alasan\.\$\{b\.alasan\}`\)/)
    // Tanpa kode: pengguna yang melewati survei dibedakan dari pembatalan yang memang tanpa survei.
    expect(tabel).toMatch(/b\.jenis === 'pengguna' \? tcf\('langganan\.alasan\.tanpa_survei'\) : tcf\('langganan\.bukanSurvei'\)/)
    expect(baca(KOMPONEN[0]!)).toMatch(/tcf\(`langganan\.alasan\.\$\{a\.alasan\}`\)/)
  })

  it('terang dan gelap: tanpa warna mentah, hanya token', () => {
    for (const f of [HAL, ...KOMPONEN]) {
      expect(baca(f), f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|bg-white|text-black|bg-black|text-white|(?:bg|text|border)-(?:gray|slate|zinc|red|green|blue|amber|emerald|sky|rose)-\d/)
    }
  })

  it('repo publik: berkas baru tanpa jalur lokal, email nyata, atau uid nyata', () => {
    for (const f of BERKAS_BARU) {
      const isi = baca(f)
      expect(isi, f).not.toMatch(/\/Users\/|@gmail\.|@coreasia\.id/)
      for (const email of isi.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? []) expect(email, f).toMatch(/@contoh\.(?:id|invalid)$/)
      for (const uid of isi.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? []) expect(uid, f).toMatch(/-0000-4000-8000-0000000000\d\d$/)
    }
  })

  /* Waktu tertulis di data uji mudah tersalin dari kejadian sungguhan. Karena itu semua tanggal
     tertulis di berkas baru jatuh sebelum langganan Pro dijual, jadi pasti karangan. Waktu yang
     dihitung dari jam mesin di uji headless tidak tertulis, jadi tidak terkena. */
  it('repo publik: tanggal tertulis di berkas baru karangan, sebelum langganan Pro dijual', () => {
    const batas = new Date(Date.UTC(2026, 6, 1)).toISOString().slice(0, 10)
    const lewat = BERKAS_BARU.flatMap(f => [...baca(f).matchAll(/\b20\d{2}-[01]\d-[0-3]\d/g)].map(m => m[0]).filter(t => t >= batas).map(t => `${f}: ${t}`))
    expect(lewat).toEqual([])
  })
})

// ── Kontrak terhadap migrasi CashFlow ────────────────────────────────────
const adaRpc = adaMigrasi && (() => { try { fungsiTerakhir(RPC); return true } catch { return false } })()
const semuaObjek = (p: PohonKunci): PohonKunci[] => [p, ...Object.values(p).flatMap(v => (v ? semuaObjek(v) : []))]
/** Kunci objek PERTAMA (termasuk yang bersarang) yang memuat semua penanda, urut abjad, atau null. */
const kunciObjek = (badan: string, ...penanda: string[]): string[] | null => {
  const o = semuaPohonJsonb(badan).flatMap(semuaObjek).find(t => penanda.every(k => k in t))
  return o ? Object.keys(o).sort() : null
}
const kunci = (p: PohonKunci | null): string[] => Object.keys(p ?? {}).sort()
const sqlSemua = () => readdirSync(DIR_MIGRASI).filter(n => n.endsWith('.sql')).sort()
  .map(n => readFileSync(join(DIR_MIGRASI, n), 'utf8').replace(/--[^\n]*/g, '')).join('\n')

describe.skipIf(!adaRpc)(`kontrak migrasi Langganan (${DIR_MIGRASI})`, () => {
  it('parameter = yang dikirim useCashflowAdmin, semuanya punya bawaan; returns jsonb', () => {
    expect(parameterFungsi(RPC)).toEqual([
      { nama: 'p_hari', bawaan: true }, { nama: 'p_batas', bawaan: true }, { nama: 'p_sebelum', bawaan: true },
    ])
    expect(fungsiTerakhir(RPC).kepala).toMatch(/returns\s+jsonb/i)
  })

  it('bentuk jawaban = kontrak terkunci (atas, rekap, baris)', () => {
    const badan = fungsiTerakhir(RPC).badan
    expect(kunciObjek(badan, 'rekap', 'baris', 'lanjut')).toEqual(kunci(KONTRAK))
    // Penanda per_alasan: badan boleh menyusun rekap lewat objek antara (mis. hitungan tanpa_survei
    // di samping total) sebelum membentuk rekap akhir yang dikirim.
    expect(kunciObjek(badan, 'per_alasan', 'per_jenis', 'masih_berhak')).toEqual(kunci(KONTRAK.rekap!))
    expect(kunciObjek(badan, 'samaran', 'alasan_teks')).toEqual(kunci(KONTRAK.baris!))
    for (const j of JENIS_REKAP) expect(badan, j).toContain(`'${j}'`)
    expect(badan).toContain("'tanpa_survei'")
  })

  it('penjaga admin, izin view dan pii dengan hint izin-kurang, jepit 365 dan 200', () => {
    const badan = fungsiTerakhir(RPC).badan
    expect(badan).toMatch(/is_platform_admin\(\)/)
    expect(badan).toMatch(/cashflow:view/)
    expect(badan).toMatch(/cashflow:pii/)
    expect(badan).toMatch(/izin-kurang/)
    expect(badan).toMatch(/\b365\b/)
    expect(badan).toMatch(/\b200\b/)
  })

  it('setiap panggilan dicatat di audit; definer dengan search_path kosong', () => {
    const { kepala, badan } = fungsiTerakhir(RPC)
    expect(badan).toMatch(/admin_catat_baca|admin_audit/)
    expect(kepala).toMatch(/security\s+definer/i)
    expect(kepala).toMatch(/set\s+search_path\s*=\s*''/i)
  })

  it('bisa dipanggil sesi console (grant execute ke authenticated)', () => {
    const pola = new RegExp(`(grant|revoke)\\s+[a-z ,]+\\s+on\\s+function\\s+public\\.${RPC}\\s*\\([^)]*\\)\\s+(to|from)\\s+([^;]+);`, 'gi')
    let terakhir: string | null = null
    for (const m of sqlSemua().matchAll(pola)) if (/\bauthenticated\b/.test(m[3]!)) terakhir = m[1]!.toLowerCase()
    expect(terakhir).toBe('grant')
  })
})

it.skipIf(adaRpc || !adaMigrasi)(`migrasi ${RPC} belum ada di folder CashFlow: kontrak migrasi dilewati`, () => {
  expect(existsSync(DIR_MIGRASI)).toBe(true)
})
