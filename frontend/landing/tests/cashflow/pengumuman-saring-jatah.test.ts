/**
 * Kunci saring Pro, jatah catatan, dan Gerai (CashFlow 20261212090000) di
 * console pengumuman.
 *
 * Masalah yang dijaga: kartu rutin yang sudah terbit membawa bawaan saring
 * per topik dari server (pro, jatah_habis, gerai bernilai false). Dulu console
 * tidak mengenal kunci itu, jadi menyunting kartu lalu menyimpannya membuang
 * kunci itu dan kartu kembali sampai ke pelanggan Pro dan akun yang jatahnya
 * habis. Di sini:
 *
 * - adapter pulang-pergi: server ke domain ke isian form ke server, kunci
 *   bertahan, nilai bukan boolean tidak pernah dikirim;
 * - jalur sunting: pengumuman aturan, pengumuman yang kembali ke mode lain,
 *   dan templat rutin (termasuk kunci yang tidak punya isian di form);
 * - bawaan per topik yang ditulis console = bawaan di migrasi;
 * - form: panel saringan dan form templat rutin dirender lewat
 *   vue/server-renderer, terang dan gelap tidak berlaku di sini (itu uji
 *   headless), yang diuji isi dan pilihan terpilih;
 * - repo publik: berkas yang disentuh cabang ini bersih dari jalur lokal,
 *   email nyata, dan uid nyata, tanggal tertulis di berkas baru karangan.
 *
 * Kontrak migrasi DILEWATI dan terlihat "skipped" selama migrasi
 * pengumuman_saring_jatah belum ada di CASHFLOW_MIGRASI.
 *
 * Semua uuid di sini karangan.
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { computed, createSSRApp, h, reactive, ref, useId, watch, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ISIAN_SARING_KOSONG, KUNCI_SARING, KUNCI_SARING_JATAH, SARING_KOSONG,
  aturanKeDto, isianDariSaring, kalimatAturan, keAturan, keSaring, periksaIsianSaring, saringKeDto,
  type IsianSaring, type KamusRingkas, type Saring,
} from '../../adapters/cashflowPengumumanAturan'
import { penerimaDari, penerimaKirim, KECUALI_KOSONG } from '../../adapters/cashflowPengumumanForm'
import {
  SARING_BAWAAN_RUTIN, TOPIK_RUTIN, bawaanRutinBerlaku, isianDariTemplat, isianRutinBaru, keDaftarRutin, kelompokBawaanRutin,
  periksaIsianRutin, type IsianRutin,
} from '../../adapters/cashflowPengumumanRutin'
import { KAMUS_CASHFLOW } from '../../composables/cashflow/useCashflowI18n'
import { adaMigrasi, adaMigrasiBernama, fungsiTerakhir } from './migrasi'

const AKAR = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..')
const baca = (rel: string) => readFileSync(join(AKAR, rel), 'utf8')
const ID = KAMUS_CASHFLOW.id.pengumuman.ringkas as unknown as KamusRingkas
const EN = KAMUS_CASHFLOW.en.pengumuman.ringkas as unknown as KamusRingkas

const U1 = '11111111-1111-4111-8111-111111111111'
const U2 = '22222222-2222-4222-8222-222222222222'
const G1 = '33333333-3333-4333-8333-333333333333'
const T1 = '44444444-4444-4444-8444-444444444444'

/** Saring kartu dukung sesudah terbit: aturan terbit + bawaan topik dukung. */
const SARING_KARTU_DUKUNG = {
  daftar_lebih_dari_hari: 3, versi_min: 26111903, versi_tak_diketahui: 'tidak', pro: false, jatah_habis: false, gerai: false,
}
const ATURAN_KARTU_DUKUNG = {
  v: 1, segmen_id: null, saring: SARING_KARTU_DUKUNG, kecuali_internal: true, kecuali_pengguna: [U2], kecuali_kelompok: [],
}
/** Saring kartu domi atau lain sesudah terbit. */
const SARING_KARTU_DOMI = { domi_pakai: false, daftar_lebih_dari_hari: 3, versi_min: 26111903, versi_tak_diketahui: 'tidak', jatah_habis: false }

/** Jalur form: domain ke isian panel saringan, lalu kembali seperti saat Simpan ditekan. */
const lewatForm = (s: Saring): Saring | null => periksaIsianSaring(isianDariSaring(s)).saring

// ── Adapter pulang-pergi ─────────────────────────────────────────────────
describe('adapter: kunci pro, jatah_habis, gerai', () => {
  it('kunci baru dikenal console, urutan kunci lama tetap', () => {
    expect([...KUNCI_SARING_JATAH]).toEqual(['pro', 'jatah_habis', 'gerai'])
    for (const k of KUNCI_SARING_JATAH) expect(KUNCI_SARING).toContain(k)
    expect(KUNCI_SARING.slice(0, 14)).toEqual([
      'versi_min', 'versi_di_bawah', 'versi_tak_diketahui', 'daftar_sejak', 'daftar_sampai', 'aktif_dalam_hari', 'ruang',
      'domi_pakai', 'domi_beli', 'kredit_habis', 'nomor_wa', 'daftar_lebih_dari_hari', 'pengguna', 'kelompok',
    ])
    expect(SARING_KOSONG).toMatchObject({ pro: null, jatahHabis: null, gerai: null })
    expect(ISIAN_SARING_KOSONG).toMatchObject({ pro: '', jatahHabis: '', gerai: '' })
  })

  it('kartu dukung yang sudah terbit: terbaca utuh tanpa asing, kembali sama persis', () => {
    const { saring, asing } = keSaring(SARING_KARTU_DUKUNG)
    expect(asing).toEqual([])
    expect(saring).toMatchObject({ pro: false, jatahHabis: false, gerai: false, umurMinHari: 3, versiMin: 26111903, versiTakDiketahui: 'tidak' })
    expect(saringKeDto(saring)).toEqual(SARING_KARTU_DUKUNG)
    expect(saringKeDto(lewatForm(saring)!)).toEqual(SARING_KARTU_DUKUNG)
  })

  it('kartu domi yang sudah terbit: hanya jatah_habis, kembali sama persis lewat form', () => {
    const { saring, asing } = keSaring(SARING_KARTU_DOMI)
    expect(asing).toEqual([])
    expect(saring).toMatchObject({ pro: null, jatahHabis: false, gerai: null })
    expect(saringKeDto(lewatForm(saring)!)).toEqual(SARING_KARTU_DOMI)
  })

  it('setiap gabungan true, false, dan kosong bertahan lewat form', () => {
    const nilai = [true, false, undefined] as const
    let n = 0
    for (const pro of nilai) for (const jatah_habis of nilai) for (const gerai of nilai) {
      const dto = Object.fromEntries(Object.entries({ aktif_dalam_hari: 30, pro, jatah_habis, gerai }).filter(([, v]) => v !== undefined))
      const { saring, asing } = keSaring(dto)
      expect(asing, JSON.stringify(dto)).toEqual([])
      expect(saringKeDto(lewatForm(saring)!), JSON.stringify(dto)).toEqual(dto)
      n++
    }
    expect(n).toBe(27)
  })

  it('nilai bukan boolean dari server dibuang ke asing dan tidak pernah dikirim', () => {
    const { saring, asing } = keSaring({ pro: 'false', jatah_habis: 0, gerai: null, aktif_dalam_hari: 7 })
    expect(asing.sort()).toEqual(['gerai', 'jatah_habis', 'pro'])
    expect(saring).toMatchObject({ pro: null, jatahHabis: null, gerai: null, aktifHari: 7 })
    expect(saringKeDto(saring)).toEqual({ aktif_dalam_hari: 7 })
    expect(keSaring({ pro: 1 }).asing).toEqual(['pro'])
    expect(keSaring({ jatah_habis: 'true' }).asing).toEqual(['jatah_habis'])
    expect(keSaring({ gerai: [] }).asing).toEqual(['gerai'])
  })

  it('saringKeDto hanya menulis boolean walau objeknya tidak lewat keSaring', () => {
    const rusak = { ...SARING_KOSONG, pro: 'ya', jatahHabis: 0, gerai: 'false' } as unknown as Saring
    expect(saringKeDto(rusak)).toEqual({})
    expect(saringKeDto({ ...SARING_KOSONG, pro: true, jatahHabis: false, gerai: false })).toEqual({ pro: true, jatah_habis: false, gerai: false })
  })

  it('isian: ya dan tidak menjadi boolean, kosong, hilang, atau nilai lain tanpa saringan', () => {
    const isi = (x: Partial<Record<'pro' | 'jatahHabis' | 'gerai', string | undefined>>) =>
      periksaIsianSaring({ ...ISIAN_SARING_KOSONG, ...x } as IsianSaring).saring!
    expect(isi({ pro: 'ya', jatahHabis: 'tidak', gerai: '' })).toMatchObject({ pro: true, jatahHabis: false, gerai: null })
    expect(isi({ pro: 'x', jatahHabis: 'semua', gerai: 'false' })).toMatchObject({ pro: null, jatahHabis: null, gerai: null })
    // Isian lama tanpa ketiga kunci (mis. disimpan sebelum console ini) tidak boleh menjadi false.
    const lama = { ...ISIAN_SARING_KOSONG } as Partial<IsianSaring>
    delete lama.pro; delete lama.jatahHabis; delete lama.gerai
    const s = periksaIsianSaring(lama as IsianSaring).saring!
    expect(s).toMatchObject({ pro: null, jatahHabis: null, gerai: null })
    expect(saringKeDto(s)).toEqual({})
    expect(isianDariSaring({ ...SARING_KOSONG, pro: true, jatahHabis: false })).toMatchObject({ pro: 'ya', jatahHabis: 'tidak', gerai: '' })
  })
})

// ── Jalur sunting ────────────────────────────────────────────────────────
describe('menyunting pengumuman yang sudah terbit tidak membuang kunci', () => {
  it('aturan kartu dukung: keAturan lalu aturanKeDto sama persis, tanpa tanda saringan lain', () => {
    const a = keAturan(ATURAN_KARTU_DUKUNG)!
    expect(a.asing).toEqual([])
    expect(aturanKeDto(a)).toEqual(ATURAN_KARTU_DUKUNG)
    // Editor aturan: isian panel saringan dibaca ulang lalu dikirim (CashflowPengumumanAturan.vue).
    const saring = lewatForm(a.saring!)!
    expect(aturanKeDto({ ...a, saring: { ...saring, pengguna: a.saring!.pengguna, kelompok: a.saring!.kelompok } })).toEqual(ATURAN_KARTU_DUKUNG)
  })

  it('kalimat ringkas menyebut ketiganya, bukan "saringan lain"', () => {
    expect(kalimatAturan(keAturan(ATURAN_KARTU_DUKUNG), ID, { bahasa: 'id' })).toBe(
      'Semua pengguna, versi 1.4.4 ke atas, tanpa yang versinya tak diketahui, akun berumur 3 hari ke atas, '
      + 'bukan pelanggan Pro, jatah catatnya belum habis, bukan pemilik atau anggota Gerai, kecuali akun internal dan 1 pengguna',
    )
    expect(kalimatAturan(keAturan(ATURAN_KARTU_DUKUNG), EN, { bahasa: 'en' })).toBe(
      'All users, version 1.4.4 and up, without unknown versions, account 3 days old or more, '
      + 'not a Pro subscriber, still has free notes, not a Gerai owner or member, except internal accounts and 1 user',
    )
    expect(kalimatAturan(keAturan({ ...ATURAN_KARTU_DUKUNG, saring: { pro: true, jatah_habis: true, gerai: true } }), ID, { bahasa: 'id' }))
      .toBe('Semua pengguna, pelanggan Pro, jatah catatnya habis, pemilik atau anggota Gerai, kecuali akun internal dan 1 pengguna')
  })

  it('aturan berisi daftar orang plus kunci baru tetap mode aturan, daftar orang saja kembali ke modenya', () => {
    const balik = (saring: object) => penerimaDari({
      penerima: 'aturan', pengguna: [], kelompok: [],
      aturan: keAturan({ v: 1, segmen_id: null, saring, kecuali_internal: true, kecuali_pengguna: [], kecuali_kelompok: [] }),
    })
    for (const k of KUNCI_SARING_JATAH) {
      const p = balik({ pengguna: [U1, U2], [k]: false })
      expect(p.jenis, k).toBe('aturan')
      expect(saringKeDto(p.aturanAwal!.saring!), k).toEqual({ pengguna: [U1, U2], [k]: false })
    }
    expect(balik({ pengguna: [U1, U2] }).jenis).toBe('users')
    expect(balik({ kelompok: [G1], gerai: true }).jenis).toBe('aturan')
    // Mode lain yang dikirim ulang tidak pernah menambah kunci baru.
    const kirim = penerimaKirim({ jenis: 'users', pengguna: [U1], kelompok: [], aturan: null, kecuali: { ...KECUALI_KOSONG, internal: true, pengguna: [], kelompok: [] } })!
    expect(Object.keys(kirim.aturan!.saring!)).toEqual(['pengguna'])
  })
})

describe('templat rutin: menyunting tidak membuang kunci', () => {
  const templat = (saring: object, ubah: object = {}) => keDaftarRutin({
    sakelar: true, versi_min: 26111903, umur_min_hari: 3, gaya_ada: true,
    templat: [{
      id: T1, topik: 'dukung', judul: 'Suka mencatat?', isi: 'Isi', tombol: null, url: null,
      aturan: { v: 1, segmen_id: null, saring, kecuali_internal: true, kecuali_pengguna: [], kecuali_kelompok: [] },
      jeda_hari: 3, jam_mulai: 9, jam_akhir: 20, bobot: 1, aktif: true, dibuat: '2026-01-02T00:00:00Z', versi: '2026-01-02T00:00:00Z',
      terbit: 0, terakhir_terbit: null, ...ubah,
    }],
    terakhir: null, rencana: null,
  }).templat[0]!
  const simpanUlang = (isi: IsianRutin) => periksaIsianRutin({ ...isi, alasan: 'Uji simpan ulang templat' })

  it('kunci baru di templat kembali sama persis', () => {
    const saring = { aktif_dalam_hari: 14, pro: true, jatah_habis: false }
    const h = simpanUlang(isianDariTemplat(templat(saring)))
    expect(h.galat).toEqual({})
    expect(h.muatan!.aturan.saring).toEqual(saring)
  })

  it('daftar orang dan kelompok tanpa isian di form rutin tetap terbawa', () => {
    const saring = { pengguna: [U2, U1], kelompok: [G1], jatah_habis: false }
    const isi = isianDariTemplat(templat(saring))
    expect(isi.saringTetap).toEqual({ pengguna: [U2, U1], kelompok: [G1] })
    expect(simpanUlang(isi).muatan!.aturan.saring).toEqual(saring)
    // Isian lama tanpa saringTetap tetap bisa disimpan, tanpa daftar.
    const tanpa = { ...isianRutinBaru(), judul: 'a', isi: 'b' } as Partial<IsianRutin>
    delete tanpa.saringTetap
    expect(simpanUlang(tanpa as IsianRutin).muatan!.aturan.saring).toEqual({})
    // Isi saringTetap yang bukan uuid tidak dikirim.
    expect(simpanUlang({ ...isianRutinBaru(), judul: 'a', isi: 'b', saringTetap: { pengguna: ['bukan-uuid'], kelompok: [] } }).muatan!.aturan.saring).toEqual({})
  })

  it('kunci yang tidak dikenal console dicatat supaya form memperingatkan', () => {
    expect(isianDariTemplat(templat({ nanti: true })).asing).toEqual(['saring.nanti'])
    expect(isianDariTemplat(templat({ pro: 'tidak' })).asing).toEqual(['saring.pro'])
    expect(isianDariTemplat(templat({ pro: false })).asing).toEqual([])
    expect(isianRutinBaru().asing).toEqual([])
  })

  it('bawaan per topik: dukung tiga kunci, domi dan lain hanya jatah, pilihan templat menang', () => {
    expect(SARING_BAWAAN_RUTIN).toEqual({
      dukung: { pro: false, jatah_habis: false, gerai: false }, domi: { jatah_habis: false }, lain: { jatah_habis: false },
    })
    expect(Object.keys(SARING_BAWAAN_RUTIN)).toEqual([...TOPIK_RUTIN])
    const kosong = { ...ISIAN_SARING_KOSONG }
    expect(bawaanRutinBerlaku('dukung', kosong)).toEqual(['pro', 'jatah_habis', 'gerai'])
    expect(bawaanRutinBerlaku('dukung', { ...kosong, jatahHabis: 'ya' })).toEqual(['pro', 'gerai'])
    expect(bawaanRutinBerlaku('dukung', { ...kosong, pro: 'tidak', jatahHabis: 'tidak', gerai: 'ya' })).toEqual([])
    expect(bawaanRutinBerlaku('domi', kosong)).toEqual(['jatah_habis'])
    expect(bawaanRutinBerlaku('lain', { ...kosong, pro: 'ya' })).toEqual(['jatah_habis'])
    expect(bawaanRutinBerlaku('lain', { ...kosong, jatahHabis: 'tidak' })).toEqual([])
    expect(kelompokBawaanRutin()).toEqual([
      { topik: ['dukung'], kunci: ['pro', 'jatah_habis', 'gerai'] },
      { topik: ['domi', 'lain'], kunci: ['jatah_habis'] },
    ])
  })
})

// ── Kontrak terhadap migrasi ─────────────────────────────────────────────
const adaJatah = adaMigrasi && adaMigrasiBernama('pengumuman_saring_jatah')
describe.skipIf(!adaJatah)('kontrak migrasi pengumuman_saring_jatah', () => {
  it('kunci saring console = daftar kunci yang diterima server, persis', () => {
    const { badan } = fungsiTerakhir('pengumuman_saring_sah_inti')
    const daftar = /where\s+k\s+not\s+in\s*\(([^)]*)\)/i.exec(badan)?.[1] ?? ''
    expect([...daftar.matchAll(/'([a-z_]+)'/g)].map(m => m[1]).sort()).toEqual([...KUNCI_SARING].sort())
  })

  it('server menolak nilai bukan boolean untuk ketiga kunci (22023 saring)', () => {
    const { badan } = fungsiTerakhir('pengumuman_saring_sah_inti')
    for (const k of KUNCI_SARING_JATAH) {
      expect(badan, k).toMatch(new RegExp(`v\\s*\\?\\s*'${k}'\\s+and\\s+jsonb_typeof\\(v\\s*->\\s*'${k}'\\)\\s*<>\\s*'boolean'`))
    }
    expect(badan).toMatch(/errcode\s*=\s*'22023',\s*hint\s*=\s*'saring'/)
  })

  it('pencocok membaca ketiganya sebagai boolean', () => {
    const { badan } = fungsiTerakhir('pengumuman_cocok_saring_inti')
    for (const k of KUNCI_SARING_JATAH) expect(badan, k).toMatch(new RegExp(`\\(p_saring\\s*->\\s*'${k}'\\)::boolean`))
  })

  it('bawaan kartu rutin per topik = SARING_BAWAAN_RUTIN, kunci templat menang', () => {
    const { badan } = fungsiTerakhir('pengumuman_rutin_saring_bawaan_inti')
    const per = Object.fromEntries([...badan.matchAll(/when\s+'([a-z]+)'\s+then\s+'([^']+)'::jsonb/gi)].map(m => [m[1], JSON.parse(m[2]!)]))
    const lain = JSON.parse(/else\s+'([^']+)'::jsonb/i.exec(badan)?.[1] ?? 'null')
    for (const t of TOPIK_RUTIN) expect(per[t] ?? lain, t).toEqual(SARING_BAWAAN_RUTIN[t])
    const terbit = fungsiTerakhir('pengumuman_rutin_terbitkan_inti').badan
    expect(terbit).toMatch(/pengumuman_rutin_saring_bawaan_inti\(v_t\.topik\)\s*\|\|\s*\(v_aturan\s*->\s*'saring'\)/)
  })
})

// ── Form ─────────────────────────────────────────────────────────────────
let bahasa: 'id' | 'en' = 'id'
const tcf = (jalur: string) => jalur.split('.').reduce<unknown>(
  (a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined), KAMUS_CASHFLOW[bahasa],
) ?? jalur
vi.stubGlobal('useCashflowI18n', () => ({
  tcf, kamus: computed(() => KAMUS_CASHFLOW[bahasa]), bahasa: computed(() => bahasa),
  formatTanggal: (x: string) => x, formatJam: (x: string) => x,
}))
vi.stubGlobal('useCashflowAdmin', () => ({}))
vi.stubGlobal('useCashflowSesi', () => ({ boleh: () => true }))
vi.stubGlobal('useCashflowMuat', () => ({ aksi: async () => true }))
for (const [nama, f] of Object.entries({ computed, reactive, ref, useId, watch })) vi.stubGlobal(nama, f)
const { default: Saringan } = await import('../../components/cashflow/CashflowPengumumanSaringan.vue')
const { default: RutinForm } = await import('../../components/cashflow/CashflowPengumumanRutinForm.vue')
const { default: Rutin } = await import('../../components/cashflow/CashflowPengumumanRutin.vue')

const render = (komponen: Component, props: Record<string, unknown>) => {
  const app = createSSRApp({ render: () => h(komponen, props) })
  app.component('CashflowPengumumanSaringan', Saringan)
  app.component('ConsoleModal', { render(this: { $slots: Record<string, () => unknown> }) { return h('div', { role: 'dialog' }, this.$slots.default?.() as never) } })
  for (const nama of ['Icon', 'CashflowPengumumanKecuali', 'CashflowPengumumanPratinjau', 'CashflowKeadaanKosong']) app.component(nama, { render: () => h('i') })
  return renderToString(app)
}
/** Nilai select ber-data-uji. Render server menulis :value sebagai atribut value di tag select. */
const terpilih = (html: string, uji: string): string | null => {
  const tag = new RegExp(`<select[^>]*data-uji="${uji}"[^>]*>`).exec(html)?.[0]
  return tag ? / value="([^"]*)"/.exec(tag)?.[1] ?? null : null
}
const teks = (html: string) => html.replace(/<!--[^>]*-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ')
beforeEach(() => { bahasa = 'id' })

describe('form: panel saringan', () => {
  it('tiga pilihan tampil dengan bahasa awam dan pilihan terpilih sesuai isian', async () => {
    bahasa = 'id'
    const html = await render(Saringan, { modelValue: { ...ISIAN_SARING_KOSONG, pro: 'tidak', jatahHabis: 'ya', gerai: '' } })
    expect(html).toContain('data-uji="saring-jatah"')
    expect(terpilih(html, 'saring-pro')).toBe('tidak')
    expect(terpilih(html, 'saring-jatahHabis')).toBe('ya')
    expect(terpilih(html, 'saring-gerai')).toBe('semua')
    const t = teks(html)
    for (const kalimat of [
      'Langganan dan Gerai', 'Pelanggan Pro', 'Bukan pelanggan Pro', 'Hanya pelanggan Pro',
      'Jatah catatan gratis', 'Bukan yang jatah catatnya habis', 'Hanya yang jatah catatnya habis',
      'Bukan pengguna Gerai', 'Hanya pengguna Gerai', 'Pemilik atau anggota ruang yang Gerai-nya masih berlaku.',
    ]) expect(t, kalimat).toContain(kalimat)
    expect(t).not.toMatch(/pengumuman\.saring\.|undefined/)
  })

  it('isian lama tanpa ketiga kunci tampil sebagai Semua, EN tanpa jalur kamus mentah', async () => {
    bahasa = 'en'
    const lama = { ...ISIAN_SARING_KOSONG } as Partial<IsianSaring>
    delete lama.pro; delete lama.jatahHabis; delete lama.gerai
    const html = await render(Saringan, { modelValue: lama })
    for (const k of ['pro', 'jatahHabis', 'gerai']) expect(terpilih(html, `saring-${k}`), k).toBe('semua')
    const t = teks(html)
    expect(t).toContain('Skip Pro subscribers')
    expect(t).toContain('Subscription and Gerai')
    expect(t).not.toMatch(/pengumuman\.saring\.|undefined/)
    bahasa = 'id'
  })

  it('setiap select punya label dan keterangan yang terhubung', async () => {
    const html = await render(Saringan, { modelValue: { ...ISIAN_SARING_KOSONG } })
    for (const k of ['pro', 'jatahHabis', 'gerai']) {
      const sel = new RegExp(`<select id="([^"]+)"[^>]*aria-describedby="([^"]+)"[^>]*data-uji="saring-${k}"`).exec(html)
      expect(sel, k).not.toBeNull()
      expect(html).toContain(`<label for="${sel![1]}"`)
      expect(html).toContain(`id="${sel![2]}"`)
    }
  })
})

describe('form: templat rutin', () => {
  const PROPS = { show: true, mode: 'ubah', galatServer: {}, sibuk: false, basi: false, versiMin: 26111903, umurMinHari: 3 }
  const isi = (ubah: Partial<IsianRutin> = {}): IsianRutin => ({ ...isianRutinBaru('dukung'), judul: 'Judul', isi: 'Isi', ...ubah })

  it('bawaan topik dukung ditulis lengkap dan terpilih sesuai templat', async () => {
    const html = await render(RutinForm, { ...PROPS, isianAwal: isi({ saring: { ...ISIAN_SARING_KOSONG, gerai: 'ya' } }) })
    const t = teks(html)
    expect(t).toContain('Bawaan topik ini: tidak dikirim ke pelanggan Pro dan akun yang jatah catatnya habis.')
    expect(terpilih(html, 'saring-gerai')).toBe('ya')
    expect(html).not.toContain('data-uji="rutin-asing"')
  })

  it('topik domi hanya jatah, bawaan yang diganti semua ditulis begitu', async () => {
    expect(teks(await render(RutinForm, { ...PROPS, isianAwal: isi({ topik: 'domi' }) })))
      .toContain('Bawaan topik ini: tidak dikirim ke akun yang jatah catatnya habis.')
    expect(teks(await render(RutinForm, { ...PROPS, isianAwal: isi({ topik: 'lain', saring: { ...ISIAN_SARING_KOSONG, jatahHabis: 'tidak' } }) })))
      .toContain('Bawaan topik ini sudah diganti pilihanmu di Saring penerima.')
  })

  it('templat berisi daftar orang atau kelompok menulisnya terang dan memberi tombol untuk melepasnya', async () => {
    const dua = await render(RutinForm, { ...PROPS, isianAwal: isi({ saringTetap: { pengguna: [U1, U2], kelompok: null } }) })
    expect(dua).toContain('data-uji="rutin-tetap"')
    expect(teks(dua)).toContain('Templat ini hanya dikirim ke 2 pengguna terpilih.')
    expect(dua).toMatch(/<button[^>]*type="button"[^>]*data-uji="rutin-tetap-lepas"[^>]*>\s*Lepas daftar ini\s*</)
    expect(teks(await render(RutinForm, { ...PROPS, isianAwal: isi({ saringTetap: { pengguna: null, kelompok: [G1] } }) })))
      .toContain('Templat ini hanya dikirim ke anggota 1 kelompok.')
    expect(teks(await render(RutinForm, { ...PROPS, isianAwal: isi({ saringTetap: { pengguna: [U1, U2], kelompok: [G1] } }) })))
      .toContain('Templat ini hanya dikirim ke 2 pengguna terpilih yang juga anggota 1 kelompok.')
    bahasa = 'en'
    const en = teks(await render(RutinForm, { ...PROPS, isianAwal: isi({ saringTetap: { pengguna: [U1], kelompok: [G1, T1] } }) }))
    expect(en).toContain('This template only goes to 1 chosen user who is also in 2 groups.')
    expect(en).toContain('Remove this list')
    expect(en).not.toMatch(/pengumuman\.rutin\.|undefined/)
    bahasa = 'id'
    // Templat tanpa daftar tidak menulis apa pun.
    for (const saringTetap of [{ pengguna: null, kelompok: null }, { pengguna: [], kelompok: [] }]) {
      expect(await render(RutinForm, { ...PROPS, isianAwal: isi({ saringTetap }) })).not.toContain('data-uji="rutin-tetap"')
    }
  })

  it('templat dengan saringan asing memperingatkan bahwa saringan itu terbuang', async () => {
    const html = await render(RutinForm, { ...PROPS, isianAwal: isi({ asing: ['saring.nanti'] }) })
    expect(html).toContain('data-uji="rutin-asing"')
    expect(teks(html)).toContain('Templat ini memuat saringan yang belum dikenal console.')
  })

  it('bagian rutin menulis bawaan per topik dalam satu kalimat per kelompok', async () => {
    const daftar = keDaftarRutin({ sakelar: true, versi_min: 26111903, umur_min_hari: 3, gaya_ada: true, templat: [], terakhir: null, rencana: null })
    bahasa = 'id'
    expect(teks(await render(Rutin, { daftar }))).toContain(
      'Kartu Dukung CashFlow tidak sampai ke pelanggan Pro, akun yang jatah catatnya habis, dan pemilik atau anggota Gerai. '
      + 'Kartu Domi dan Lain tidak sampai ke akun yang jatah catatnya habis. Pilihan yang ditulis di saringan templat menang atas bawaan ini.',
    )
    bahasa = 'en'
    expect(teks(await render(Rutin, { daftar }))).toContain(
      'Support CashFlow cards do not reach Pro subscribers, accounts with no free notes left, and Gerai owners or members. '
      + 'Domi and Other cards do not reach accounts with no free notes left.',
    )
    bahasa = 'id'
  })
})

// ── Kamus ────────────────────────────────────────────────────────────────
describe('kamus ID dan EN', () => {
  const ambil = (b: 'id' | 'en', jalur: string): unknown =>
    jalur.split('.').reduce<unknown>((a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined), KAMUS_CASHFLOW[b])
  it('setiap label baru ada di kedua bahasa, tanpa em-dash, titik koma, atau emoji', () => {
    const jalur = [
      'pengumuman.saring.jatahJudul',
      ...['pro', 'jatahHabis', 'gerai'].flatMap(k => [
        `pengumuman.saring.${k}`, `pengumuman.saring.${k}Ket`, ...['semua', 'ya', 'tidak'].map(o => `pengumuman.saring.${k}Opsi.${o}`),
        ...['ya', 'tidak'].map(o => `pengumuman.ringkas.${k}.${o}`),
      ]),
      ...KUNCI_SARING_JATAH.map(k => `pengumuman.rutin.bawaanNama.${k}`),
      'pengumuman.rutin.aturanBawaan', 'pengumuman.rutin.aturanBawaanMenang', 'pengumuman.rutin.asing',
      'pengumuman.rutin.otomatisBawaan', 'pengumuman.rutin.otomatisBawaanDiganti',
      ...['Pengguna', 'Kelompok', 'Keduanya', 'Ket', 'Lepas', 'Kembalikan', 'Dilepas'].map(k => `pengumuman.rutin.tetap${k}`),
    ]
    const hilang = jalur.flatMap(j => (['id', 'en'] as const).filter(b => ambil(b, j) === undefined).map(b => `${b}:${j}`))
    expect(hilang).toEqual([])
    const semua = jalur.flatMap(j => (['id', 'en'] as const).map(b => ambil(b, j)))
      .map(x => (typeof x === 'function' ? String((x as (...a: unknown[]) => string)('A', 'B')) : String(x)))
    expect(semua.filter(t => /[—;]|\p{Extended_Pictographic}/u.test(t))).toEqual([])
  })
})

// ── Repo publik ──────────────────────────────────────────────────────────
/** Berkas yang disentuh cabang ini. Repo console publik. */
const BERKAS_CABANG = [
  'adapters/cashflowPengumumanAturan.ts', 'adapters/cashflowPengumumanForm.ts', 'adapters/cashflowPengumumanRutin.ts',
  'components/cashflow/CashflowPengumumanSaringan.vue', 'components/cashflow/CashflowPengumumanRutinForm.vue',
  'components/cashflow/CashflowPengumumanRutin.vue',
  'tests/cashflow/pengumuman-saring-jatah.test.ts', 'tests/cashflow/pengumuman-aturan.test.ts', 'tests/cashflow/pengumuman-rutin.test.ts',
  'tests/cashflow/rpc-console.test.ts', 'scripts/uji-console-pengumuman-saring-headless.mjs',
]
describe('repo publik', () => {
  it('berkas cabang ini tanpa jalur lokal atau email nyata', () => {
    for (const f of BERKAS_CABANG) {
      const isi = baca(f)
      expect(isi, f).not.toMatch(/\/Users\/|\/private\/|\/home\/|@gmail\.|@coreasia\.id|credential\//)
      for (const email of isi.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? []) expect(email, f).toMatch(/@contoh\.(?:id|invalid)$/)
    }
  })
  /* Tanggal tertulis di data uji mudah tersalin dari kejadian sungguhan. Di berkas baru cabang ini
     semuanya jatuh sebelum langganan Pro dijual, jadi pasti karangan. */
  it('tanggal tertulis di berkas baru karangan', () => {
    const PRO_DIJUAL = new Date(Date.UTC(2026, 6, 1)).toISOString().slice(0, 10)
    const lewat = ['tests/cashflow/pengumuman-saring-jatah.test.ts', 'scripts/uji-console-pengumuman-saring-headless.mjs']
      .flatMap(f => [...baca(f).matchAll(/\b20\d{2}-[01]\d-[0-3]\d/g)].map(m => m[0]).filter(t => t >= PRO_DIJUAL).map(t => `${f}: ${t}`))
    expect(lewat).toEqual([])
  })
  it('uuid di uji dan skrip headless cabang ini karangan', () => {
    for (const f of ['tests/cashflow/pengumuman-saring-jatah.test.ts', 'scripts/uji-console-pengumuman-saring-headless.mjs']) {
      for (const u of baca(f).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? []) {
        expect(u, f).toMatch(/^(\d)\1{7}-\1{4}-4\1{3}-8\1{3}-\1{12}$|^0{8}-0000-4000-8000-\d{12}$/)
      }
    }
  })
  it('komponen yang diubah hanya memakai token warna console', () => {
    for (const f of BERKAS_CABANG.filter(x => x.endsWith('.vue'))) {
      expect(baca(f), f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|bg-white|text-black|(?:bg|text|border)-(?:gray|slate|zinc|red|green|blue|amber|emerald|sky|rose)-\d/)
    }
  })
})
