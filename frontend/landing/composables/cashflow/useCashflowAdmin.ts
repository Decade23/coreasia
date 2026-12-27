import type { AkunPenerima, AkunPenerimaV2DTO, HalamanPenerima, KelompokPengumuman } from '~/adapters/cashflowPengumuman'
/**
 * Pembungkus RPC admin CashFlow — satu tempat untuk semua panggilan ke Supabase.
 *
 * Jenis kegagalan dibedakan supaya halaman bisa menjawab dengan benar. Hint
 * server dipetakan LEBIH DULU daripada aturan "42501 lainnya → bukan-admin":
 *   'sesi'        tidak ada sesi Supabase di tab ini, atau 42501 hint
 *                 sesi-konsol/mfa-wajib (sesi tidak dikenal server) → sambung
 *                 ulang lewat /masuk
 *   'totp'        (lama) diperlakukan sama dengan 'sesi'
 *   'versi-lama'  42501 pakai-versi-baru: RPC lama yang ditutup untuk sesi
 *                 console (0088; lima RPC 0b sejak 0089 untuk sesi ber-izin).
 *                 Halaman ini tidak memanggilnya lagi; yang melihat galat ini
 *                 memegang bundel lama → muat ulang
 *   'kasus'       42501 kasus-kedaluwarsa / kasus-tidak-dikenal: kasus habis,
 *                 ditutup, dicabut, atau bukan milik pelaku ini → data ranah
 *                 dibuang lalu kasus dibuka lagi otomatis (useCashflowKasus)
 *   'ranah'       42501 kasus-ranah: ranah itu tidak ada di kasus → "di luar
 *                 kasus: tambah ranah"
 *   'lingkup'     42501 kasus-lingkup: ruang/id di luar lingkup kasus
 *   'izin'        42501 izin-kurang: sesi tanpa cashflow:pii/investigasi →
 *                 "butuh login console ber-TOTP" (/console/keamanan)
 *   'batas'       42501 batas-investigasi (batas-akses TIDAK dilempar server:
 *                 admin_kasus_buka memulangkannya sebagai jsonb 200)
 *   'bukan-admin' 42501 lainnya → identitas sesi ini bukan admin CashFlow
 *   'alasan'      alasan kurang dari 8 aksara — diperiksa DI SINI sebelum
 *                 dikirim
 *   'argumen'     22023 dari server (argumen apa pun yang ditolak:
 *                 batas-2jam, kursor, saringan, kueri-tidak-didukung…) —
 *                 kalimatnya dari server, useCashflowMuat melokalkan hint yang
 *                 dikenal
 *   'tidak-ada'   P0002 — pengguna/transaksi/dompet tidak ada
 *   'belum-aktif' RPC-nya belum ada di server (console boleh tayang lebih
 *                 dulu dari migrasinya, mis. hapus akun bertahap sebelum
 *                 0114): halaman menulis "fitur belum aktif". PostgREST
 *                 menjawab PGRST202; 42883 hanya bila kalimatnya menyebut RPC
 *                 yang dipanggil itu sendiri (hilang sesudah cache skema
 *                 dimuat). 42883 untuk fungsi LAIN berarti RPC-nya ada tapi
 *                 rusak di dalam → 'lain', kalimat Postgres-nya dibiarkan
 *                 terbaca
 *   'lain'        sisanya
 *
 * Halaman tidak menulis blok catch sendiri: useCashflowMuat yang mengubah
 * jenis ini menjadi kalimat dan mengarahkan ke /masuk bila sesi hilang.
 *
 * SESI HILANG DI TENGAH HALAMAN. sessionStorage bisa kosong (tab dipulihkan,
 * refresh token ditolak). rpc() memeriksa sesi dulu; kalau tidak ada, minta
 * server mencetak lagi SEKALI lalu lanjut — pengguna tidak melihat apa-apa.
 *
 * DAFTAR RPC. Fase 1: data pengguna hanya lewat KASUS (0089/0090). Lima RPC
 * yang dicabut 0091 (admin_detail_pengguna_v2, admin_aktivitas_pengguna,
 * admin_baca_transaksi_v2, admin_baca_catatan_transaksi,
 * admin_daftar_audit_v2) tidak dipanggil lagi — sesi ber-izin sudah ditolak
 * kelimanya sejak 0089. Setiap nama RPC di berkas ini WAJIB juga ada di
 * cashflow/toko/uji-console-rpc.sql, yang memanggil semuanya dengan sesi
 * console Fase 1 di atas 0088→0091 — tests/cashflow/rpc-console.test.ts
 * membandingkan kedua daftar itu.
 *
 * PELAKU & ALASAN. Sesi Supabase-nya milik identitas konsol bersama (lihat
 * server/api/cashflow/sesi.post.ts), jadi admin_id di admin_audit selalu
 * identitas itu; manusianya dicatat SERVER (admin_audit.pelaku, admin_kasus.
 * pelaku dari admin_konsol_sesi). Untuk RPC 0b beralasan (daftar pengguna
 * terbuka, config, pengumuman, entitlement) rpc() masih menambahkan awalan
 * "[email] " pada p_alasan sebagai keterangan yang enak dibaca. Alasan KASUS
 * dikirim apa adanya (`tanpaPelaku`): pelakunya sudah kolom sendiri, dan
 * potongan 10 aksara alasan yang tampil di T0 (potong_alasan) harus berisi
 * nomor tiket, bukan email admin.
 *
 * NAMA ARGUMEN. PostgREST memilih fungsi menurut nama argumen, bukan urutan:
 * kunci p_* yang salah ketik baru gagal di produksi (PGRST202). Kunci setiap
 * objek argumen di bawah dibandingkan dengan parameter fungsi di migrasi oleh
 * tests/cashflow/rpc-console.test.ts — jadi argumen WAJIB objek literal.
 */
import type {
  StatsDTO, PenggunaDTO, DaftarPenggunaDTO, CorongDTO, KeberhasilanDTO, RetensiDTO,
  RuangDTO, PengumumanDTO, KesehatanDTO, ConfigDTO, NilaiJson, JenisRuang,
} from '~/adapters/cashflow'
import type {
  KasusDTO, KasusAktifDTO, KasusBukaDTO, DaftarKasusDTO, RiwayatAksesDTO, AuditV3DTO,
  PresetKasus, PresetInvestigasi, KursorAkses,
} from '~/adapters/cashflowKasus'
import { MIN_ALASAN } from '~/adapters/cashflowKasus'
import type {
  KepalaPenggunaDTO, Pengguna360DTO, TransaksiCariDTO, TransaksiRinciDTO, TeksDTO, CariDTO,
  KursorTransaksi, SaringTransaksi, JenisTeks,
} from '~/adapters/cashflowBuku'
import type { KursorPerjalanan, PerjalananDTO, SaringPerjalanan } from '~/adapters/cashflowPerjalanan'
import type { BukaKasusCorongWa, CorongAlurDTO, SaringCorongWa } from '~/adapters/cashflowCorongAlur'
import type { JejakDTO, KursorJejak, SaringJejak } from '~/adapters/cashflowJejak'
import type {
  KepalaRuangDTO, Ruang360DTO, DompetRuangDTO, MutasiDompetDTO, PeriksaRuangDTO, SampahRuangDTO, KursorSampah,
  AktivitasV2DTO, KasusPeristiwaDTO,
} from '~/adapters/cashflowRuang'
import { RANAH_RUANG, SKENARIO_SELIDIKI } from '~/adapters/cashflowRuang'
import type {
  KatalogDTO, JadwalRuangDTO, JadwalRinciDTO, UsahaRuangDTO, StokRuangDTO, KursorStok, StrukRuangDTO, KursorStruk,
  SaringStruk, PatunganRuangDTO, PatunganRiwayatDTO, KursorBagi, KursorLunas, JenisRiwayatPatungan,
} from '~/adapters/cashflowRanahBuku'
import { kindDariArah } from '~/adapters/cashflowRanahBuku'
import type { PerangkatPenggunaDTO, KabarPenggunaDTO, KursorKabar, SaringKabar } from '~/adapters/cashflowPerangkat'
import type { VersiAplikasiDTO, AjakanPembaruanDTO, LangkahUsahaDTO } from '~/adapters/cashflowVersi'
import type { HapusAkunDaftarDTO, HasilHapusDTO, StatusHapus } from '~/adapters/cashflowHapusAkun'
import { alasanHapusOtomatis, alasanBatalOtomatis, batasDaftarHapus } from '~/adapters/cashflowHapusAkun'
import type { JenisLampiran, LampiranDTO, RanahAnak } from '~/adapters/cashflowLampiran'
import type { GambarDaftarDomiDTO, KursorPercakapan, PercakapanDaftarDTO, PesanDaftarDTO } from '~/adapters/cashflowDomi'
import type { WaStatusDTO } from '~/adapters/cashflowWa'
import { LIMIT_DAFTAR_DOMI, LIMIT_PESAN_DOMI } from '~/adapters/cashflowDomi'
import { urlBerkasSah } from '~/adapters/cashflowLampiran'
import type { RingkasDukunganDTO, DaftarDukunganDTO, SumberDukungan, StatusDukungan } from '~/adapters/cashflowDukungan'
import { BATAS_DAFTAR_DUKUNGAN } from '~/adapters/cashflowDukungan'
import type { AsalDTO, DukungDTO, HarianDTO, JamRamaiDTO, ModeSaldo, SaldoDTO, UrutSaldo } from '~/adapters/cashflowLaporan'
import { ALASAN_LAPORAN_SALDO, PER_SALDO } from '~/adapters/cashflowLaporan'
import type { DaftarKebiasaanDTO, KebiasaanDTO } from '~/adapters/cashflowLaporanKebiasaan'
import { ALASAN_LAPORAN_KEBIASAAN } from '~/adapters/cashflowLaporanKebiasaan'
import type { MinatPasarDTO } from '~/adapters/cashflowLaporanPasar'
import type { LaporanWaDTO } from '~/adapters/cashflowWaLaporan'
import type { SimpanPengumuman } from '~/adapters/cashflowPengumuman'
import type {
  AturanDTO, SaringDTO, PratinjauPenerimaDTO, SegmenDTO, AkunInternalDTO, JenisAkunInternal,
} from '~/adapters/cashflowPengumumanAturan'
import type { DaftarPaketDTO, MuatanPaket, MuatanSebagian } from '~/adapters/cashflowPaket'
import type { DaftarRuangV3DTO } from '~/adapters/cashflowSamaran'
import type { DaftarRutinDTO, MuatanRutin } from '~/adapters/cashflowPengumumanRutin'
import type { DaftarPembelianDTO, JalurPembelian, StatusPembelian, StatusProsesPembelian } from '~/adapters/cashflowPembelian'
import { BATAS_DAFTAR_PEMBELIAN } from '~/adapters/cashflowPembelian'
import type { DaftarBatalProDTO } from '~/adapters/cashflowLangganan'
import { BATAS_DAFTAR_LANGGANAN } from '~/adapters/cashflowLangganan'
import type { AiCadanganDTO } from '~/adapters/cashflowAiCadangan'
import { tanpaKunci } from '~/adapters/cashflowAiCadangan'
import type { AnalitikMonetisasiDTO, LaporanPendapatanDTO, ProRingkasDTO } from '~/adapters/cashflowPendapatan'
import {
  keHasilUjiPushAdmin,
  type AdminNotifDaftarDTO,
  type HasilUjiPushAdmin,
  type HasilUjiPushAdminDTO,
} from '~/adapters/cashflowNotif'
import {
  parseSseChunk,
  type DomiAdminPesanDTO,
  type DomiAdminRiwayatDTO,
  type EventSseDomiAdmin,
  type HasilSelesaiDomiAdminDTO,
} from '~/adapters/cashflowDomiAdmin'

interface OpsiDaftarPengguna {
  limit: number; offset: number; cari: string; segmen: string; urut: string; arah: string
  filter: Record<string, string>; bahasa: string; alasan: string | null
}
interface OpsiDaftarRuang {
  limit: number; offset: number; cari: string; jenis: JenisRuang | null; urut: string; arah: string; alasan: string | null
}

/* DTO sakelar pindah ke adapter (bertipe, tanpa any); diekspor ulang
   supaya impor lama dari berkas ini tetap jalan. */
export type { ConfigDTO } from '~/adapters/cashflow'

export type JenisGalat =
  | 'sesi' | 'totp' | 'bukan-admin' | 'alasan' | 'argumen' | 'konfigurasi' | 'tidak-ada' | 'versi-lama'
  | 'kasus' | 'ranah' | 'lingkup' | 'izin' | 'batas' | 'belum-aktif' | 'lain'
export class GalatAdmin extends Error {
  constructor(public jenis: JenisGalat, pesan: string, public hint: string = '') { super(pesan) }
}

/** Bentuk galat PostgREST yang dibaca di sini (galat jaringan: hanya message). */
interface GalatMentah { code?: unknown; hint?: unknown; message?: unknown }
const teks = (v: unknown): string => (typeof v === 'string' ? v : '')

/** Hint 42501 → jenis. Dicek SEBELUM "42501 lainnya → bukan-admin". */
export const HINT_42501: Readonly<Record<string, JenisGalat>> = {
  'mfa-wajib': 'sesi',
  'sesi-konsol': 'sesi',
  'pakai-versi-baru': 'versi-lama',
  'kasus-kedaluwarsa': 'kasus',
  'kasus-tidak-dikenal': 'kasus',
  'kasus-ranah': 'ranah',
  'kasus-lingkup': 'lingkup',
  'izin-kurang': 'izin',
  'batas-investigasi': 'batas',
  'batas-akses': 'batas',
}

/**
 * Hint 22023 yang dikenal (jenisnya tetap 'argumen'; hint dipertahankan
 * supaya useCashflowMuat melokalkannya — kalimat server hanya berbahasa
 * Indonesia). Fase 1: batas-2jam, kueri-tidak-didukung, kursor; 0094:
 * ranah-ruang; 0095: bulan (p_bulan bukan YYYY-MM), hari (p_hari di luar
 * 1..90), saringan (nilai saringan di luar daftar, rentang terbalik).
 * Id jadwal/struk/produk/dompet/kategori yang tidak ada dijawab 0095 dengan
 * 42501 kasus-lingkup (bukan P0002) → 'lingkup'.
 */
export const HINT_22023 = [
  'batas-2jam', 'kueri-tidak-didukung', 'kursor', 'ranah-ruang', 'nilai-tersamar', 'nilai-pribadi-publik',
  'bulan', 'hari', 'saringan',
  // Sasaran pengumuman berbasis aturan (spek 13 Nov 2026).
  'saring', 'aturan', 'penerima', 'segmen', 'akun-internal', 'alasan-pendek',
  // Form pengumuman dan pengumuman rutin (spek console 19 Nov 2026).
  'gaya', 'gaya-belum-ada', 'rutin-topik', 'rutin-jeda', 'rutin-jam', 'rutin-bobot', 'rutin-aktif',
  'pengumuman-judul', 'pengumuman-isi', 'pengumuman-level', 'pengumuman-waktu', 'pengumuman-tautan',
  // Laporan kebiasaan pengguna aktif: kunci butir di luar daftar server.
  'kunci',
] as const

/** 42883 menyebut RPC `nama` sendiri ("function public.<nama>(p_a => text) does not exist")? */
const rpcItuYangHilang = (pesan: string, nama: string): boolean =>
  /^[a-z_][a-z0-9_]*$/.test(nama) && new RegExp(`^function (?:public\\.)?${nama}\\(`).test(pesan)

/** Galat PostgREST/jaringan → GalatAdmin. GalatAdmin yang sudah jadi dipulangkan apa adanya.
 *  `rpc`: nama RPC yang dipanggil, untuk membedakan 42883 RPC itu dari 42883 fungsi di dalamnya. */
export function petakanGalat(e: unknown, rpc?: string): GalatAdmin {
  if (e instanceof GalatAdmin) return e
  const g: GalatMentah = e && typeof e === 'object' ? (e as GalatMentah) : {}
  const kode = teks(g.code)
  const hint = teks(g.hint)
  const pesan = teks(g.message) || 'Gagal memanggil server.'
  if (kode === '42501') return new GalatAdmin(HINT_42501[hint] ?? 'bukan-admin', pesan, hint)
  if (kode === '22023') return new GalatAdmin('argumen', pesan, hint)
  if (kode === 'P0002') return new GalatAdmin('tidak-ada', pesan, hint)
  // Batas waktu pernyataan (57014): kalimat Postgres mentah tidak pernah tampil, lihat useCashflowMuat.
  if (kode === '57014' || /statement timeout|canceling statement/i.test(pesan)) return new GalatAdmin('lain', pesan, 'batas-waktu')
  // RPC belum ada: cache skema PostgREST (PGRST202), atau Postgres (42883) bila
  // RPC itu sendiri yang hilang. 42883 fungsi lain di dalamnya jatuh ke 'lain'.
  if (kode === 'PGRST202' || (kode === '42883' && !!rpc && rpcItuYangHilang(pesan, rpc))) {
    return new GalatAdmin('belum-aktif', pesan, hint)
  }
  return new GalatAdmin('lain', pesan, hint)
}

/**
 * Galat fungsi edge admin-lampiran (kontrak 0122 §5) → GalatAdmin, supaya
 * tombolnya memakai jalur galat yang sama dengan RPC (useCashflowMuat.aksi:
 * toast, atau ke /masuk bila sesi hilang). Badan galatnya {galat, hint?}.
 * `status` null = permintaan tidak sampai (jaringan, CORS).
 *   400 masukan-salah                   → argumen, hint lampiran-masukan
 *   401 (tanpa-sesi, atau gateway)      → sesi: cetak sesi ulang sekali
 *   403 asal                            → lain, hint lampiran-asal
 *   403 tanpa-hak + hint 42501 dikenal  → jenis yang sama dengan RPC (izin,
 *                                         sesi, kasus, ranah, lingkup)
 *   403 tanpa-hak tanpa hint            → bukan-admin
 *   404 tidak-ada (baris/tanpa-lampiran)→ tidak-ada, hint dipertahankan
 *   503 belum-terpasang                 → belum-aktif ("belum aktif di server")
 *   502 penyimpanan                     → lain, hint lampiran-penyimpanan
 *   lainnya (405, 500, …)               → lain, hint lampiran-server
 */
export function petakanGalatLampiran(status: number | null, badan: unknown): GalatAdmin {
  const b: { galat?: unknown; hint?: unknown } = badan && typeof badan === 'object' ? (badan as { galat?: unknown; hint?: unknown }) : {}
  const kode = teks(b.galat)
  const hint = teks(b.hint)
  if (status === null) return new GalatAdmin('lain', 'Server tidak terjangkau.', 'lampiran-jaringan')
  if (status === 400) return new GalatAdmin('argumen', 'Permintaan foto tidak sah.', 'lampiran-masukan')
  if (status === 401) return new GalatAdmin('sesi', 'Sesi tidak dikenali.', 'tanpa-sesi')
  if (status === 403 && kode === 'asal') return new GalatAdmin('lain', 'Asal permintaan ditolak.', 'lampiran-asal')
  if (status === 403) return new GalatAdmin(HINT_42501[hint] ?? 'bukan-admin', 'Akses foto ditolak.', hint)
  if (status === 404) return new GalatAdmin('tidak-ada', 'Foto tidak ditemukan.', hint === 'tanpa-lampiran' ? 'tanpa-lampiran' : 'baris')
  if (status === 503 && kode === 'belum-terpasang') return new GalatAdmin('belum-aktif', 'Fitur belum aktif di server.', 'belum-terpasang')
  if (status === 502) return new GalatAdmin('lain', 'Penyimpanan gagal.', 'lampiran-penyimpanan')
  return new GalatAdmin('lain', 'Server gagal menyiapkan foto.', 'lampiran-server')
}

/**
 * Ambil satu berkas foto dari tautan bertanda tangan (kontrak 0122 §6): hanya
 * asal Supabase CashFlow, tanpa cache peramban (Storage menjawab max-age=3600)
 * dan tanpa Referer. Dipanggil sekali per klik, tidak pernah lebih dulu.
 */
export async function ambilBerkas(url: string, supabaseUrl: string, ambil: typeof fetch = fetch): Promise<Blob> {
  if (!urlBerkasSah(url, supabaseUrl)) throw new GalatAdmin('lain', 'Tautan berkas di luar Supabase CashFlow.', 'lampiran-server')
  const r = await ambil(url, { cache: 'no-store', referrerPolicy: 'no-referrer', credentials: 'omit' })
  if (!r.ok) throw new GalatAdmin('lain', `Berkas gagal diambil (${r.status}).`, 'lampiran-penyimpanan')
  return r.blob()
}

/**
 * Simpan dan hapus paket kredit menolak sesi tanpa cashflow:pii dengan 42501
 * TANPA hint (pola admin_ai_setelan_simpan), yang di petakanGalat jatuh ke
 * 'bukan-admin' dan berbunyi "bukan admin". Sesi yang sama sudah lolos
 * penjaga admin saat membaca daftar, jadi 42501 di tulisan paket berarti izin
 * pii kurang: dipetakan ke 'izin' supaya halaman menawarkan CashflowIzinKurang.
 */
export function galatTulisPaket(e: unknown): never {
  const g = petakanGalat(e)
  throw g.jenis === 'bukan-admin' ? new GalatAdmin('izin', g.message, g.hint || 'izin-kurang') : g
}

/**
 * Tulisan penyedia cadangan Domi. Izinnya sama dengan paket kredit, jadi
 * 42501 tanpa hint dibaca sebagai izin kurang (galatTulisPaket). `rahasia` =
 * kunci API yang baru dikirim: pesan dan hint galat dibersihkan darinya (dan
 * dari apa pun yang rupanya kunci) sebelum sampai ke halaman, toast, atau log.
 */
export function galatTulisCadangan(e: unknown, rahasia: string | null = null): never {
  const g = petakanGalat(e)
  const jenis = g.jenis === 'bukan-admin' ? 'izin' : g.jenis
  throw new GalatAdmin(jenis, tanpaKunci(g.message, rahasia), tanpaKunci(g.hint, rahasia) || (jenis === 'izin' ? 'izin-kurang' : ''))
}

/** p_alasan RPC 0b yang dikirim: "[pelaku] alasan". Syarat 8 aksara diukur
 *  pada bagian yang ditulis orang, SEBELUM awalan pelaku ditambahkan. */
export function alasanBerpelaku(siapa: string, alasan: string): string {
  const asli = alasan.trim()
  if (asli.length < MIN_ALASAN) throw new GalatAdmin('alasan', 'Alasan minimal 8 aksara.')
  return `[${siapa}] ${asli}`
}

/** p_alasan kasus: apa adanya (dipangkas), minimal 8 aksara. */
export function alasanKasus(alasan: string): string {
  const asli = alasan.trim()
  if (asli.length < MIN_ALASAN) throw new GalatAdmin('alasan', 'Alasan minimal 8 aksara.')
  return asli
}

export interface FotoYatimDTO { bucket: string; jalur: string; ukuran: number; dibuat: string; sebab: string }
export interface OcrDTO { status: string; jumlah: number }
export interface TelemetriDTO { jenis: string; layar: string; jumlah: number; pengguna: number }

export const useCashflowAdmin = () => {
  const { user: adminConsole } = useAdminAuth()
  const sesiKonsol = useCashflowSesi()

  /** Klien + sesi siap; kalau sesi tidak ada, cetak sekali. */
  async function pastikanSesi() {
    const sb = await sesiKonsol.ambil()
    if (!sb) throw new GalatAdmin('konfigurasi', 'Modul CashFlow belum dikonfigurasi.')
    const { data } = await sb.auth.getSession()
    if (!data.session || sesiKonsol.perluSambung()) {
      const h = await sesiKonsol.sambung()
      if (!h.ok) throw new GalatAdmin('sesi', h.sebab)
    }
    return sb
  }

  /** `tanpaPelaku`: alasan kasus dikirim apa adanya (lihat PELAKU & ALASAN). */
  async function rpc<T>(nama: string, args?: Record<string, unknown>, opsi: { tanpaPelaku?: boolean } = {}): Promise<T> {
    const a: Record<string, unknown> = { ...(args ?? {}) }
    if (typeof a.p_alasan === 'string') {
      a.p_alasan = opsi.tanpaPelaku
        ? alasanKasus(a.p_alasan)
        : alasanBerpelaku(sesiKonsol.pelaku.value || adminConsole.value?.email || 'console', a.p_alasan)
    }
    const sb = await pastikanSesi()
    const { data, error } = await sb.rpc(nama, a)
    if (error) {
      const g = petakanGalat(error, nama)
      // Sesi ditolak server (dicabut, atau tab memegang sesi basi): cetak
      // ulang sekali dan coba lagi — kalau masih ditolak, biar halaman yang bicara.
      if (g.jenis === 'sesi') {
        await sb.auth.signOut({ scope: 'local' }).catch(() => {})
        const h = await sesiKonsol.sambung()
        if (h.ok) {
          const ulang = await sb.rpc(nama, a)
          if (!ulang.error) return ulang.data as T
          throw petakanGalat(ulang.error, nama)
        }
      }
      throw g
    }
    return data as T
  }

  /** Status + badan galat fungsi edge. FunctionsHttpError/RelayError membawa
   *  Response di `context`; FunctionsFetchError (jaringan) tidak. */
  async function galatFungsi(error: unknown): Promise<GalatAdmin> {
    const ctx = (error as { context?: unknown } | null)?.context as { status?: unknown; clone?: () => { json: () => Promise<unknown> } } | undefined
    if (!ctx || typeof ctx.status !== 'number' || typeof ctx.clone !== 'function') return petakanGalatLampiran(null, null)
    const badan = await ctx.clone().json().catch(() => null)
    return petakanGalatLampiran(ctx.status, badan)
  }

  /** Fungsi edge Supabase CashFlow dengan JWT sesi console (invoke mengirim
   *  Authorization dan apikey). Sesi ditolak = cetak ulang sekali, sama
   *  dengan rpc(). */
  async function fungsi<T>(nama: string, badan: Record<string, unknown>): Promise<T> {
    const sb = await pastikanSesi()
    const panggil = async (): Promise<{ data: T } | { galat: GalatAdmin }> => {
      const { data, error } = await sb.functions.invoke(nama, { body: badan })
      return error ? { galat: await galatFungsi(error) } : { data: data as T }
    }
    let h = await panggil()
    if ('galat' in h && h.galat.jenis === 'sesi') {
      await sb.auth.signOut({ scope: 'local' }).catch(() => {})
      const s = await sesiKonsol.sambung()
      if (s.ok) h = await panggil()
    }
    if ('galat' in h) throw h.galat
    return h.data
  }

  /** Panggil Edge Function langsung dengan fetch (mendukung SSE stream & AbortSignal). */
  async function fetchFungsiEdge(
    nama: string,
    badan: Record<string, unknown>,
    opsi: { terima?: string; signal?: AbortSignal } = {},
  ): Promise<Response> {
    const baseUrl = (sesiKonsol.supabaseUrl ?? '').replace(/\/+$/, '')
    const anonKey = sesiKonsol.supabaseAnonKey ?? ''
    if (!baseUrl || !anonKey) {
      throw new GalatAdmin('konfigurasi', 'Modul CashFlow belum dikonfigurasi.')
    }
    const kirim = async (): Promise<Response> => {
      const sb = await pastikanSesi()
      const { data } = await sb.auth.getSession()
      const token = data.session?.access_token ?? ''
      if (!token) throw new GalatAdmin('sesi', 'Sesi CashFlow tidak ditemukan.')
      return fetch(`${baseUrl}/functions/v1/${nama}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: anonKey,
          'content-type': 'application/json',
          ...(opsi.terima ? { accept: opsi.terima } : {}),
        },
        body: JSON.stringify(badan),
        signal: opsi.signal,
      })
    }

    let res = await kirim()
    if (res.status === 401 && !opsi.signal?.aborted) {
      const sb = await pastikanSesi()
      await sb.auth.signOut({ scope: 'local' }).catch(() => {})
      const s = await sesiKonsol.sambung()
      if (s.ok) res = await kirim()
    }
    return res
  }

  function petakanGalatEdge(status: number, badan: unknown, bawaan: string): GalatAdmin {
    const b = badan && typeof badan === 'object' ? (badan as { galat?: unknown; pesan?: unknown; hint?: unknown }) : {}
    const kode = teks(b.galat)
    const pesan = teks(b.pesan) || bawaan
    const hint = teks(b.hint)
    if (status === 401) return new GalatAdmin('sesi', 'Sesi tidak dikenali.', kode || 'tanpa-sesi')
    if (status === 403) {
      if (kode === 'sesi-konsol') return new GalatAdmin('sesi', 'Sesi console berakhir.', 'sesi-konsol')
      if (kode === 'tanpa-hak' || hint === 'izin-kurang') return new GalatAdmin('izin', pesan, hint || 'izin-kurang')
      return new GalatAdmin('bukan-admin', pesan, hint)
    }
    if (status === 404) return new GalatAdmin('belum-aktif', 'Fitur belum aktif di server.', kode || 'belum-aktif')
    if (status === 503 && kode === 'belum-terpasang') return new GalatAdmin('belum-aktif', pesan, kode)
    if (status === 400) return new GalatAdmin('argumen', pesan, kode)
    return new GalatAdmin('lain', pesan, kode)
  }

  return {
    // ── agregat, tanpa alasan ──────────────────────────────────────────
    stats: () => rpc<StatsDTO>('admin_stats'),
    kesehatan: () => rpc<KesehatanDTO>('admin_kesehatan'),
    corongAlur: (s: SaringCorongWa) => rpc<CorongAlurDTO>('admin_corong_alur', {
      p_alur: 'nomor_wa', p_dari: s.dari, p_sampai: s.sampai, p_batas_akhir: s.batasAkhir,
    }),
    corongBukaKasus: (s: BukaKasusCorongWa) => rpc<KasusBukaDTO>('admin_corong_buka_kasus', {
      p_alur: 'nomor_wa', p_dari: s.dari, p_sampai: s.sampai, p_cara: s.cara, p_versi: s.versi,
      p_langkah: s.langkah, p_posisi: s.posisi, p_alasan: s.alasan, p_batas_akhir: s.batasAkhir,
    }, { tanpaPelaku: true }),
    waStatus: () => rpc<WaStatusDTO>('admin_wa_status'),
    corong: (hari = 90) => rpc<CorongDTO[]>('admin_corong_aktivasi', { p_hari: hari }),
    /** v2: angka yang sama dengan v1, tanpa daftar email — hanya jumlah_pengecualian. */
    ukuranKeberhasilan: (jendela = 14, minTx = 10) =>
      rpc<KeberhasilanDTO[]>('admin_ukuran_keberhasilan_v2', { p_jendela_hari: jendela, p_min_tx: minTx }).then(r => r[0] ?? null),
    retensi: (bulan = 6) => rpc<RetensiDTO[]>('admin_retensi', { p_bulan: bulan }),
    /** v2 (0094): peristiwa.id, jenis, rentang nominal, tanggal — tanpa ruang,
     *  aktor, jam. v1 dicabut sesudah landing Fase 2 tayang. */
    aktivitasTerbaru: (limit = 100) => rpc<AktivitasV2DTO[]>('admin_aktivitas_terbaru_v2', { p_limit: limit }),
    ocr: () => rpc<OcrDTO[]>('admin_ocr_ringkas'),
    fotoYatim: (limit = 200) => rpc<FotoYatimDTO[]>('admin_foto_yatim', { p_limit: limit }),
    telemetri: (hari = 30) => rpc<TelemetriDTO[]>('admin_telemetri_ringkas', { p_hari: hari }),
    /** 0110: sebaran versi pengguna aktif (device_tokens + telemetri aplikasi.versi), tertinggi, konfig. T0, tanpa audit. */
    versiAplikasi: (hari = 30) => rpc<VersiAplikasiDTO>('admin_versi_aplikasi', { p_hari: hari }),
    /** 0110: lima langkah pembaruan.* per versi tujuan (baris, ringkas, sampai). T0, tanpa audit. */
    ajakanPembaruan: (hari = 30) => rpc<AjakanPembaruanDTO>('admin_ajakan_pembaruan', { p_hari: hari }),
    /** 0110: langkah ruang.*, ajakan_usaha.*, usaha.* per isi dan ruang usaha baru per minggu WIB. T0, tanpa audit. */
    langkahUsaha: (hari = 30) => rpc<LangkahUsahaDTO>('admin_langkah_usaha', { p_hari: hari }),

    // ── daftar tersamar (adapter yang menyamarkan) ─────────────────────
    /** Tersamar oleh server bila `alasan` null — tanpa baris audit, dan
     *  display_name dikirim kosong (0082). `alasan` (≥ 8 aksara) membuka email
     *  utuh dan menulis SATU baris audit untuk seluruh daftar (0081). */
    daftarPengguna: (limit = 50, offset = 0, cari = '', alasan: string | null = null) =>
      rpc<PenggunaDTO[]>('admin_daftar_pengguna_v2', { p_limit: limit, p_offset: offset, p_cari: cari || null, p_alasan: alasan }),
    /** v3: saring, urut, dan potong dilakukan server atas seluruh pengguna. */
    daftarPenggunaHalaman: (p: OpsiDaftarPengguna) =>
      rpc<DaftarPenggunaDTO>('admin_daftar_pengguna_v3', {
        p_limit: p.limit, p_offset: p.offset, p_cari: p.cari || null, p_segmen: p.segmen,
        p_urut: p.urut, p_arah: p.arah, p_filter: p.filter, p_bahasa: p.bahasa, p_alasan: p.alasan,
      }),
    /** v4: argumen sama dengan v3, ditambah pemakaian Domi, kredit, dan akun tim per baris
     *  (adapters/cashflowPenggunaDomi). Server lama tidak punya RPC ini (PGRST202 jadi
     *  'belum-aktif'): halaman jatuh ke v3 dan tidak menawarkan kolom Domi. */
    daftarPenggunaHalamanV4: (p: OpsiDaftarPengguna) =>
      rpc<DaftarPenggunaDTO>('admin_daftar_pengguna_v4', {
        p_limit: p.limit, p_offset: p.offset, p_cari: p.cari || null, p_segmen: p.segmen,
        p_urut: p.urut, p_arah: p.arah, p_filter: p.filter, p_bahasa: p.bahasa, p_alasan: p.alasan,
      }),
    /** v5 (20261119102000): argumen sama dengan v4, ditambah urutan setiap kolom dan kunci asal per
     *  baris (adapters/cashflowPenggunaKolom). Server lama: PGRST202 jadi 'belum-aktif', halaman jatuh ke v4. */
    daftarPenggunaHalamanV5: (p: OpsiDaftarPengguna) =>
      rpc<DaftarPenggunaDTO>('admin_daftar_pengguna_v5', {
        p_limit: p.limit, p_offset: p.offset, p_cari: p.cari || null, p_segmen: p.segmen,
        p_urut: p.urut, p_arah: p.arah, p_filter: p.filter, p_bahasa: p.bahasa, p_alasan: p.alasan,
      }),
    /** v2: nama & pemilik tersamar DI SERVER; `cari` hanya mencocokkan bentuk
     *  tersamar (atau id ruang persis), jadi aman dikirim tanpa alasan. */
    daftarRuang: (limit = 50, offset = 0, cari = '', jenis: JenisRuang | null = null) =>
      rpc<RuangDTO[]>('admin_daftar_ruang_v2', { p_limit: limit, p_offset: offset, p_cari: cari.trim() || null, p_jenis: jenis }),
    /** v3 (20261119100000): berurut per kolom di server, berhalaman. `alasan` (pii) membuka nama
     *  ruang dan pemilik utuh dan menulis satu audit daftar_ruang_terbuka per halaman. Server
     *  lama: 'belum-aktif', halaman jatuh ke v2 (adapters/cashflowSamaran). */
    daftarRuangV3: (p: OpsiDaftarRuang) =>
      rpc<DaftarRuangV3DTO>('admin_daftar_ruang_v3', {
        p_limit: p.limit, p_offset: p.offset, p_cari: p.cari.trim() || null, p_jenis: p.jenis,
        p_urut: p.urut, p_arah: p.arah, p_alasan: p.alasan,
      }),

    // ── kasus (0089): buka, pulihkan, tambah, perpanjang, tutup ─────────
    /** Kasus aktif milik pelaku atas subjek ini (+ anak investigasi aktif).
     *  T0, tanpa audit — cara memulihkan kasus sesudah refresh/tab baru. */
    kasusAktif: (subjek: string) => rpc<KasusAktifDTO>('admin_kasus_aktif', { p_subjek: subjek }),
    /** Butuh pii. Batas laju → {ditolak:true, hint:'batas-akses'} (jsonb 200).
     *  `tipe` 'workspace' (0094): subjek = ruang, `ruang` = [] atau [subjek],
     *  ranah hanya ranah buku ruang (akun/perangkat/kabar → 22023 ranah-ruang). */
    kasusBuka: (subjek: string, skenario: string | null, preset: PresetKasus, ranah: readonly string[], ruang: readonly string[], alasan: string,
      tipe: 'user' | 'workspace' = 'user') =>
      rpc<KasusBukaDTO>('admin_kasus_buka', {
        p_subjek_tipe: tipe, p_subjek: subjek, p_skenario: skenario, p_preset: preset,
        p_ranah: [...ranah], p_ruang: [...ruang], p_alasan: alasan,
      }, { tanpaPelaku: true }),
    /** 0094: kasus induk aktif MILIK pelaku yang lingkupnya memuat ruang ini
     *  (subjek ruang itu dulu, lalu yang memegang ranah tab ruang terbanyak).
     *  Butuh pii (tanpa pii → 42501 izin-kurang), tanpa audit. */
    kasusAktifRuang: (ws: string) => rpc<KasusAktifDTO>('admin_kasus_aktif_ruang', { p_ws: ws }),
    /** "Selidiki" di /aktivitas: server menentukan ruang dari peristiwa; kasus
     *  ruang baru (kasus lama atas ruang itu ditutup, lanjutan_dari). */
    kasusBukaDariPeristiwa: (peristiwa: number, alasan: string) =>
      rpc<KasusPeristiwaDTO>('admin_kasus_buka_dari_peristiwa', {
        p_peristiwa: peristiwa, p_preset: 'keluhan', p_ranah: [...RANAH_RUANG], p_alasan: alasan, p_skenario: SKENARIO_SELIDIKI,
      }, { tanpaPelaku: true }),
    /** Kasus anak T3 (10 menit), alasan BARU, butuh investigasi. Satu ranah
     *  per anak: 'teks' (catatan) atau 'foto' (0122, lampiran); tab Domi
     *  memakai satu anak gabungan ['teks', 'foto'] beralasan Domi. */
    kasusInvestigasi: (induk: string, preset: PresetInvestigasi, alasan: string, ranah: RanahAnak | readonly RanahAnak[] = 'teks') =>
      rpc<KasusDTO>('admin_kasus_investigasi', { p_induk: induk, p_ranah: typeof ranah === 'string' ? [ranah] : [...ranah], p_preset: preset, p_alasan: alasan }, { tanpaPelaku: true }),
    /** 0122: tautan sementara foto lampiran SATU baris, lewat fungsi edge
     *  admin-lampiran dengan kasus anak foto. Setiap panggilan = satu baris
     *  audit buka_foto; jangan dipanggil sebelum orangnya mengeklik. */
    lampiran: (kasusAnak: string, jenis: JenisLampiran, id: string) =>
      fungsi<LampiranDTO>('admin-lampiran', { kasus_anak: kasusAnak, jenis, id }),
    /** Berkas dari tautan admin-lampiran (lihat ambilBerkas). */
    ambilBerkas: (url: string) => ambilBerkas(url, sesiKonsol.supabaseUrl ?? ''),
    /** Percakapan Domi (T3, kasus anak {teks, foto}): daftar per halaman. Audit baca_teks. */
    aiPercakapanDaftar: (kasusAnak: string, user: string, kursor: KursorPercakapan | null, limit = LIMIT_DAFTAR_DOMI) =>
      rpc<PercakapanDaftarDTO>('admin_ai_percakapan_daftar', { p_kasus_anak: kasusAnak, p_user: user, p_kursor: kursor, p_limit: limit }),
    /** Pesan satu percakapan, halaman dari yang terbaru. Audit baca_teks. */
    aiPesanDaftar: (kasusAnak: string, percakapan: string, sebelum: number | null, limit = LIMIT_PESAN_DOMI) =>
      rpc<PesanDaftarDTO>('admin_ai_pesan_daftar', { p_kasus_anak: kasusAnak, p_percakapan: percakapan, p_sebelum: sebelum, p_limit: limit }),
    /** Tautan sementara foto satu halaman pesan (admin-lampiran jenis ai). Audit buka_foto. */
    aiGambar: (kasusAnak: string, percakapan: string, pesan: readonly number[]) =>
      fungsi<GambarDaftarDomiDTO>('admin-lampiran', { kasus_anak: kasusAnak, jenis: 'ai', id: percakapan, pesan: [...pesan] }),
    /** Tambah ranah T1/T2 dan/atau ruang; alasan diwarisi. */
    kasusTambah: (kasus: string, ranah: readonly string[], ruang: readonly string[]) =>
      rpc<KasusDTO>('admin_kasus_tambah', { p_kasus: kasus, p_ranah: [...ranah], p_ruang: [...ruang] }),
    kasusPerpanjang: (kasus: string) => rpc<KasusDTO>('admin_kasus_perpanjang', { p_kasus: kasus }),
    kasusTutup: (kasus: string) => rpc<KasusDTO>('admin_kasus_tutup', { p_kasus: kasus }),
    /** /kasus — subjek selalu tersamar; alasan utuh hanya pii / milik sendiri. */
    daftarKasus: (limit = 200, offset = 0, pelaku: string | null = null, subjek: string | null = null) =>
      rpc<DaftarKasusDTO[]>('admin_daftar_kasus', { p_limit: limit, p_offset: offset, p_pelaku: pelaku, p_subjek: subjek }),

    // ── Pengguna 360 (0090): kepala T0, lalu data lewat kasus ───────────
    /** T0: email tersamar, hitungan; ruang[] hanya untuk pii. Audit lihat_kepala. */
    kepalaPengguna: (user: string) => rpc<KepalaPenggunaDTO>('admin_pengguna_kepala', { p_user: user }),
    /** v2 (20261119101000): `alasan` (pii) membuka email, nama ruang, dan waktu utuh. Audit
     *  lihat_kepala beralasan. Server lama: 'belum-aktif', jatuh ke kepalaPengguna. */
    kepalaPenggunaV2: (user: string, alasan: string | null) =>
      rpc<KepalaPenggunaDTO>('admin_pengguna_kepala_v2', { p_user: user, p_alasan: alasan }),
    /** Ranah akun: akun, hitung{}, total bersih, ruang[]. Audit baca_akun. */
    pengguna360: (kasus: string, user: string) => rpc<Pengguna360DTO>('admin_pengguna_360', { p_kasus: kasus, p_user: user }),
    /** Ranah transaksi, keyset, TANPA note. Audit baca_transaksi per halaman.
     *  mode 'pengguna': yang DICATAT subjek (s.ruang = saringan ruang);
     *  mode 'ruang': semua transaksi di ruang `subjek` (Ruang 360). */
    transaksiCari: (kasus: string, mode: 'pengguna' | 'ruang', subjek: string, s: SaringTransaksi, kursor: KursorTransaksi | null, limit = 100) =>
      rpc<TransaksiCariDTO>('admin_transaksi_cari', {
        p_kasus: kasus, p_user: mode === 'pengguna' ? subjek : null, p_ws: mode === 'ruang' ? subjek : s.ruang, p_mode: mode,
        p_dompet: s.dompet, p_kategori: s.kategori, p_jenis: s.jenis,
        p_dari: s.dari, p_sampai: s.sampai, p_min: s.min, p_maks: s.maks,
        p_cek: s.cek, p_termasuk_sampah: s.sampah, p_kursor: kursor, p_limit: limit,
      }),
    /** Laci ?tx= — jatuh ke sampah bila id tidak hidup. Audit baca_transaksi_rinci. */
    transaksiRinci: (kasus: string, tx: string) => rpc<TransaksiRinciDTO>('admin_transaksi_rinci', { p_kasus: kasus, p_tx: tx }),
    /** Ranah jejak: peristiwa yang dilakukan `aktor` (Pengguna 360), atau
     *  aktor null = semua peristiwa di ruang s.ruang (Ruang 360). Audit baca_jejak. */
    jejak: (kasus: string, aktor: string | null, s: SaringJejak, kursor: KursorJejak | null, limit = 100) =>
      rpc<JejakDTO>('admin_jejak', {
        p_kasus: kasus, p_ws: s.ruang, p_aktor: aktor, p_jenis: s.jenis,
        p_dari: s.dari, p_sampai: s.sampai, p_kursor: kursor, p_limit: limit,
      }),
    perjalanan: (kasus: string, user: string, s: SaringPerjalanan, kursor: KursorPerjalanan | null, limit = 100) =>
      rpc<PerjalananDTO>('admin_perjalanan_pengguna', {
        p_kasus: kasus, p_user: user, p_dari: s.dari, p_sampai: s.sampai, p_kategori: s.kategori,
        p_hanya_galat: s.hanyaGalat, p_kursor: kursor, p_limit: limit,
      }),
    /** T3 (kasus ANAK): teks bebas untuk ≤ 100 id. Audit baca_teks {jenis, ids}. */
    teks: (kasusAnak: string, jenis: JenisTeks, ids: readonly string[]) =>
      rpc<TeksDTO>('admin_teks', { p_kasus_anak: kasusAnak, p_jenis: jenis, p_ids: [...ids] }),
    /** Palet (Enter): butuh pii; email lengkap / uuid / awalan ≥ 8 hex; ≤ 20.
     *  v2 (0094): + jenis ruang. Audit cari. v1 dicabut sesudah Fase 2 tayang. */
    cari: (q: string) => rpc<CariDTO>('admin_cari_v2', { p_q: q }),
    /** Siapa melihat data orang ini — T0, tanpa audit. */
    riwayatAkses: (target: string, kursor: KursorAkses | null, limit = 50) =>
      rpc<RiwayatAksesDTO>('admin_riwayat_akses', { p_target: target, p_kursor: kursor, p_limit: limit }),

    // ── Ruang 360 (0094): kepala T0, lalu data lewat kasus ──────────────
    /** T0: nama & pemilik tersamar; jumlah_* hanya pii. Audit lihat_kepala. */
    kepalaRuang: (ws: string) => rpc<KepalaRuangDTO>('admin_ruang_kepala', { p_ws: ws }),
    /** Ranah ruang: pengaturan, anggota, bekas, undangan, hitung{}. Audit baca_ruang. */
    ruang360: (kasus: string, ws: string) => rpc<Ruang360DTO>('admin_ruang_360', { p_kasus: kasus, p_ws: ws }),
    /** v2 (20261119101000): email pemilik, anggota, bekas, dan undangan utuh (kasus menuntut pii).
     *  Audit baca_ruang. Server lama: 'belum-aktif', jatuh ke ruang360. */
    ruang360V2: (kasus: string, ws: string) => rpc<Ruang360DTO>('admin_ruang_360_v2', { p_kasus: kasus, p_ws: ws }),
    /** Ranah dompet: dompet + saldo; `ws` null = semua ruang lingkup kasus. Audit baca_dompet. */
    dompetRuang: (kasus: string, ws: string | null) => rpc<DompetRuangDTO>('admin_dompet_ruang', { p_kasus: kasus, p_ws: ws }),
    /** Ranah dompet: mutasi satu dompet + saldo berjalan, keyset. Audit baca_dompet. */
    mutasiDompet: (kasus: string, wallet: string, kursor: KursorTransaksi | null, limit = 100) =>
      rpc<MutasiDompetDTO>('admin_mutasi_dompet', { p_kasus: kasus, p_wallet: wallet, p_kursor: kursor, p_limit: limit }),
    /** Ranah dompet: hitungan pemeriksaan integritas. Audit baca_dompet. */
    periksaRuang: (kasus: string, ws: string) => rpc<PeriksaRuangDTO>('admin_periksa_ruang', { p_kasus: kasus, p_ws: ws }),
    /** Ranah jejak: sampah ruang (dihapus & dipulihkan), keyset {d,i}. Audit baca_sampah. */
    sampahRuang: (kasus: string, ws: string, kursor: KursorSampah | null, limit = 100) =>
      rpc<SampahRuangDTO>('admin_sampah_ruang', { p_kasus: kasus, p_ws: ws, p_kursor: kursor, p_limit: limit }),

    // ── Ranah buku (0095): ruang — Katalog, Jadwal, Usaha, Struk, Patungan ─
    /** Ranah katalog: kategori + anggaran bulan `bulan` ('YYYY-MM'; null = bulan WIB kini). Audit baca_katalog. */
    katalogRuang: (kasus: string, ws: string, bulan: string | null = null) =>
      rpc<KatalogDTO>('admin_katalog_ruang', { p_kasus: kasus, p_ws: ws, p_bulan: bulan }),
    /** Ranah jadwal: daftar jadwal (≤ 500) + ringkas; `arsip` null = semua. Audit baca_jadwal. */
    jadwalRuang: (kasus: string, ws: string, arsip: boolean | null = null) =>
      rpc<JadwalRuangDTO>('admin_jadwal_ruang', { p_kasus: kasus, p_ws: ws, p_arsip: arsip }),
    /** Ranah jadwal: satu jadwal (ruang diturunkan server dari barisnya). Id
     *  tak ada / di luar lingkup = 42501 kasus-lingkup. Audit baca_jadwal. */
    jadwalRinci: (kasus: string, jadwal: string) =>
      rpc<JadwalRinciDTO>('admin_jadwal_rinci', { p_kasus: kasus, p_jadwal: jadwal }),
    /** Ranah usaha: produk + stok kini (≤ 1000) + ringkas. Audit baca_usaha. */
    usahaRuang: (kasus: string, ws: string, arsip: boolean | null = null) =>
      rpc<UsahaRuangDTO>('admin_usaha_ruang', { p_kasus: kasus, p_ws: ws, p_arsip: arsip }),
    /** Ranah usaha: riwayat stok (stock_moves), keyset {o,c,i}. Audit baca_usaha. */
    stokRuang: (kasus: string, ws: string, produk: string | null, kursor: KursorStok | null, limit = 100) =>
      rpc<StokRuangDTO>('admin_stok_ruang', { p_kasus: kasus, p_ws: ws, p_produk: produk, p_kursor: kursor, p_limit: limit }),
    /** Ranah struk: metadata struk (tanpa merchant/note/foto/kontak), keyset {c,i}. Audit baca_struk. */
    strukRuang: (kasus: string, ws: string, s: SaringStruk, kursor: KursorStruk | null, limit = 100) =>
      rpc<StrukRuangDTO>('admin_struk_ruang', {
        p_kasus: kasus, p_ws: ws, p_pencatat: s.pencatat, p_kind: kindDariArah(s.jenis), p_kasbon: s.kasbon,
        p_ocr: s.ocr, p_dari: s.dari, p_sampai: s.sampai, p_kursor: kursor, p_limit: limit,
      }),
    /** Laci struk: baris item satu struk lewat admin_transaksi_cari p_grup —
     *  ranah TRANSAKSI (bukan struk), tanpa note. Audit baca_transaksi. */
    strukBaris: (kasus: string, ws: string, grup: string, limit = 200) =>
      rpc<TransaksiCariDTO>('admin_transaksi_cari', { p_kasus: kasus, p_ws: ws, p_mode: 'ruang', p_grup: grup, p_limit: limit }),
    /** Ranah dompet: saldo patungan anggota + bekas anggota + ringkas. Audit baca_dompet. */
    patunganRuang: (kasus: string, ws: string) =>
      rpc<PatunganRuangDTO>('admin_patungan_ruang', { p_kasus: kasus, p_ws: ws }),
    /** Ranah dompet: riwayat bagi {o,c,i} atau pelunasan {p,i}. Audit baca_dompet. */
    patunganRiwayat: (kasus: string, ws: string, jenis: JenisRiwayatPatungan, kursor: KursorBagi | KursorLunas | null, limit = 100) =>
      rpc<PatunganRiwayatDTO>('admin_patungan_riwayat', { p_kasus: kasus, p_ws: ws, p_jenis: jenis, p_kursor: kursor, p_limit: limit }),

    // ── Ranah milik orang (0095): Perangkat, Kabar — Pengguna 360 saja ──
    /** Ranah perangkat: pemasangan (sidik), sesi (sidik), jeda antrean `hari` (1..90). Audit baca_perangkat. */
    perangkatPengguna: (kasus: string, user: string, hari = 30) =>
      rpc<PerangkatPenggunaDTO>('admin_perangkat_pengguna', { p_kasus: kasus, p_user: user, p_hari: hari }),
    /** Ranah kabar: kotak masuk kabar orang ini di ruang lingkup kasus, keyset {p,i}. Audit baca_kabar. */
    kabarPengguna: (kasus: string, user: string, s: SaringKabar, kursor: KursorKabar | null, limit = 100) =>
      rpc<KabarPenggunaDTO>('admin_kabar_pengguna', {
        p_kasus: kasus, p_user: user, p_ws: s.ruang, p_jenis: s.jenis, p_belum: s.belum, p_kursor: kursor, p_limit: limit,
      }),

    // ── audit ──────────────────────────────────────────────────────────
    /** v3: target tersamar, alasan terpotong kecuali pii / milik sendiri; + ranah, kasus, terdampak. */
    daftarAudit: (limit = 50, offset = 0, aksi: string | null = null, kasus: string | null = null) =>
      rpc<AuditV3DTO[]>('admin_daftar_audit_v3', { p_limit: limit, p_offset: offset, p_aksi: aksi, p_pelaku: null, p_target: null, p_kasus: kasus }),
    aksiAudit: () => rpc<Array<{ action: string; jumlah: number }>>('admin_daftar_aksi_audit'),

    // ── sakelar fitur (termasuk auth.verifikasi_email) ─────────────────
    /** v2: admin.pengecualian_email dan nilai/catatan ber-'@' tersamar (`tersamar`). */
    daftarConfig: () => rpc<ConfigDTO[]>('admin_daftar_config_v2'),
    /** Nilai UTUH satu kunci — alasan wajib, audit buka_config. Satu-satunya
     *  jalan menyunting nilai yang tersamar di daftarConfig. */
    bukaConfig: (key: string, alasan: string) =>
      rpc<NilaiJson>('admin_config_buka', { p_key: key, p_alasan: alasan }),
    /** Nilai tersamar ditolak server (22023 hint nilai-tersamar); menerbitkan
     *  nilai/catatan ber-'@' juga (22023 nilai-pribadi-publik). */
    setConfig: (key: string, value: NilaiJson, publik: boolean, note: string, alasan: string) =>
      rpc<void>('admin_set_config', { p_key: key, p_value: value, p_publik: publik, p_note: note, p_alasan: alasan }),
    hapusConfig: (key: string, alasan: string) => rpc<void>('admin_hapus_config', { p_key: key, p_alasan: alasan }),

    // ── pengumuman & entitlement ───────────────────────────────────────
    daftarPengumuman: () => rpc<PengumumanDTO[]>('admin_daftar_pengumuman_v3'),
    buatPengumuman: (judul: string, isi: string, level: string, mulai: string, sampai: string | null, alasan: string) =>
      rpc<string>('admin_buat_pengumuman', { p_judul: judul, p_isi: isi, p_level: level, p_mulai: mulai, p_sampai: sampai, p_alasan: alasan }),
    buatPengumumanV2: (p: SimpanPengumuman) => rpc<string>('admin_simpan_pengumuman_v3', {
      p_versi: null, p_penerima: p.penerima ?? 'all', p_pengguna: p.pengguna ?? [], p_kelompok: p.kelompok ?? [],
      p_id: p.id, p_judul: p.judul, p_isi: p.isi, p_level: p.level, p_mulai: p.mulai, p_sampai: p.sampai,
      p_tombol: p.tombol, p_url: p.url, p_alasan: p.alasan,
    }),
    ubahPengumuman: (p: SimpanPengumuman) => rpc<string>('admin_simpan_pengumuman_v3', {
      p_penerima: p.penerima ?? 'all', p_pengguna: p.pengguna ?? [], p_kelompok: p.kelompok ?? [],
      p_id: p.id, p_versi: p.versi, p_judul: p.judul, p_isi: p.isi, p_level: p.level, p_mulai: p.mulai, p_sampai: p.sampai,
      p_tombol: p.tombol, p_url: p.url, p_alasan: p.alasan,
    }),
    jumlahPenerimaPengumuman: (jenis: string, pengguna: string[], kelompok: string[]) => rpc<number>('admin_jumlah_penerima_pengumuman', { p_penerima: jenis, p_pengguna: pengguna, p_kelompok: kelompok }),
    penggunaPengumuman: (cari = '', offset = 0, ids: string[] | null = null) => rpc<HalamanPenerima<AkunPenerima>>('admin_pengumuman_pengguna', { p_cari: cari, p_limit: ids ? 1000 : 25, p_offset: offset, p_ids: ids }),
    /** v2 (20261119120000): alasan terisi = email dan nama utuh, cocok ke WA asli, beraudit
     *  cari_penerima_terbuka (butuh cashflow:pii, 42501 izin-kurang). Server lama: PGRST202 → v1. */
    penggunaPengumumanV2: (cari = '', offset = 0, ids: string[] | null = null, alasan: string | null = null) =>
      rpc<HalamanPenerima<AkunPenerimaV2DTO> & { terbuka?: boolean }>('admin_pengumuman_pengguna_v2', { p_cari: cari, p_limit: ids ? 1000 : 25, p_offset: offset, p_ids: ids, p_alasan: alasan }),
    kelompokPengumuman: (cari = '', offset = 0) => rpc<HalamanPenerima<KelompokPengumuman>>('admin_daftar_kelompok_pengumuman', { p_cari: cari, p_limit: 25, p_offset: offset }),
    detailKelompokPengumuman: (id: string) => rpc<KelompokPengumuman>('admin_detail_kelompok_pengumuman', { p_id: id }),
    simpanKelompokPengumuman: (id: string, versi: string | null, nama: string, pengguna: string[], alasan: string) => rpc<string>('admin_simpan_kelompok_pengumuman', { p_id: id, p_versi: versi, p_nama: nama, p_pengguna: pengguna, p_alasan: alasan }),
    hentikanPengumuman: (id: string, alasan: string) => rpc<void>('admin_hentikan_pengumuman', { p_id: id, p_alasan: alasan }),

    // ── sasaran pengumuman berbasis aturan (spek 13 Nov 2026) ──────────
    // Server lama tidak punya RPC ini (PGRST202 → 'belum-aktif'): halaman
    // kembali ke v3 dan menyembunyikan pilihan aturan, bukan menulis galat.
    daftarPengumumanV4: () => rpc<PengumumanDTO[]>('admin_daftar_pengumuman_v4'),
    simpanPengumumanV4: (p: SimpanPengumuman) => rpc<string>('admin_simpan_pengumuman_v4', {
      p_id: p.id, p_versi: p.versi, p_judul: p.judul, p_isi: p.isi, p_level: p.level, p_mulai: p.mulai, p_sampai: p.sampai,
      p_tombol: p.tombol, p_url: p.url, p_alasan: p.alasan,
      p_penerima: p.penerima ?? 'all', p_pengguna: p.pengguna ?? [], p_kelompok: p.kelompok ?? [],
      p_aturan: p.penerima === 'aturan' ? p.aturan ?? null : null,
    }),
    /** v5 (20261119122000): v4 + gaya modal atau kartu. Kartu ditolak 22023 gaya-belum-ada sampai kolom gaya (T4) ada. */
    simpanPengumumanV5: (p: SimpanPengumuman) => rpc<string>('admin_simpan_pengumuman_v5', {
      p_id: p.id, p_versi: p.versi, p_judul: p.judul, p_isi: p.isi, p_level: p.level, p_mulai: p.mulai, p_sampai: p.sampai,
      p_tombol: p.tombol, p_url: p.url, p_alasan: p.alasan,
      p_penerima: p.penerima ?? 'all', p_pengguna: p.pengguna ?? [], p_kelompok: p.kelompok ?? [],
      p_aturan: p.penerima === 'aturan' ? p.aturan ?? null : null, p_gaya: p.gaya ?? 'modal',
    }),
    pratinjauPenerimaPengumuman: (jenis: string, pengguna: string[], kelompok: string[], aturan: AturanDTO | null) =>
      rpc<PratinjauPenerimaDTO>('admin_pratinjau_penerima_pengumuman', { p_penerima: jenis, p_pengguna: pengguna, p_kelompok: kelompok, p_aturan: aturan }),
    daftarSegmenPengumuman: () => rpc<SegmenDTO[]>('admin_daftar_segmen_pengumuman'),
    simpanSegmenPengumuman: (id: string, versi: string | null, nama: string, saring: SaringDTO, alasan: string) =>
      rpc<string>('admin_simpan_segmen_pengumuman', { p_id: id, p_versi: versi, p_nama: nama, p_saring: saring, p_alasan: alasan }),
    hapusSegmenPengumuman: (id: string, alasan: string) => rpc<void>('admin_hapus_segmen_pengumuman', { p_id: id, p_alasan: alasan }),
    daftarAkunInternal: () => rpc<AkunInternalDTO[]>('admin_daftar_akun_internal'),
    /** Tepat satu dari user (ubah jenis/catatan) atau email (tambah). */
    simpanAkunInternal: (user: string | null, email: string | null, jenis: JenisAkunInternal, catatan: string | null, alasan: string) =>
      rpc<string>('admin_simpan_akun_internal', { p_user: user, p_email: email, p_jenis: jenis, p_catatan: catatan, p_alasan: alasan }),
    hapusAkunInternal: (user: string, alasan: string) => rpc<void>('admin_hapus_akun_internal', { p_user: user, p_alasan: alasan }),

    // ── pengumuman rutin (20261119123000, adapters/cashflowPengumumanRutin) ─
    // Server lama tidak punya RPC ini (PGRST202 → 'belum-aktif'): bagian rutin,
    // pilihan gaya, dan pengecualian di mode lama tidak ditawarkan.
    /** Izin view, tanpa audit. */
    daftarPengumumanRutin: () => rpc<DaftarRutinDTO>('admin_daftar_pengumuman_rutin'),
    /** Izin pii (42501 izin-kurang). versi null = buat. Audit simpan_pengumuman_rutin. */
    simpanPengumumanRutin: (id: string, versi: string | null, m: MuatanRutin) => rpc<string>('admin_simpan_pengumuman_rutin', {
      p_id: id, p_versi: versi, p_topik: m.topik, p_judul: m.judul, p_isi: m.isi, p_tombol: m.tombol, p_url: m.url,
      p_aturan: m.aturan, p_jeda_hari: m.jedaHari, p_jam_mulai: m.jamMulai, p_jam_akhir: m.jamAkhir, p_bobot: m.bobot,
      p_aktif: m.aktif, p_alasan: m.alasan,
    }),
    /** Izin pii. Audit hapus_pengumuman_rutin. Pengumuman yang sudah terbit tidak ikut terhapus. */
    hapusPengumumanRutin: (id: string, alasan: string) => rpc<void>('admin_hapus_pengumuman_rutin', { p_id: id, p_alasan: alasan }),
    setEntitlement: (user: string, tier: string, sampai: string | null, alasan: string) =>
      rpc<void>('admin_set_entitlement', { p_user: user, p_tier: tier, p_sampai: sampai, p_alasan: alasan }),

    // ── hapus akun bertahap (0114) ─────────────────────────────────────
    /** Permintaan hapus akun per status + jumlah tiap status, email tersamar. Izin view, tanpa audit.
     *  Bawaan batas: semua yang menunggu (lihat batasDaftarHapus). Bawaannya di
     *  badan, bukan di daftar parameter: rpc-console.test.ts membaca daftar
     *  parameter tanpa kurung di dalamnya. */
    hapusAkunDaftar: (status: StatusHapus = 'menunggu', batas?: number) =>
      rpc<HapusAkunDaftarDTO>('admin_hapus_akun_daftar', { p_status: status, p_batas: batas ?? batasDaftarHapus(status) }),
    /** Izin tindak. Satu konfirmasi, alasan otomatis; audit ditulis server lebih dulu. */
    hapusAkunPermanen: (permintaan: string) =>
      rpc<HasilHapusDTO>('admin_hapus_akun_permanen', { p_permintaan: permintaan, p_alasan: alasanHapusOtomatis(permintaan) }),
    /** Izin tindak. Akun bisa masuk lagi; alasan otomatis, beraudit. */
    hapusAkunBatalkan: (permintaan: string) =>
      rpc<HasilHapusDTO>('admin_hapus_akun_batalkan', { p_permintaan: permintaan, p_alasan: alasanBatalOtomatis(permintaan) }),

    // ── dukungan sukarela (0118) ───────────────────────────────────────
    /** Angka rentang tanggal WIB inklusif ('YYYY-MM-DD'). Izin view, tanpa audit. */
    dukunganRingkas: (dari: string, sampai: string) =>
      rpc<RingkasDukunganDTO>('admin_dukungan_ringkas', { p_dari: dari, p_sampai: sampai }),
    /** Terbaru dulu; `sebelum` = `dibuat` baris terakhir halaman sebelumnya (null = halaman pertama).
     *  Nama dan pesan pengunjung ikut apa adanya, ditampilkan sebagai teks polos. */
    dukunganDaftar: (sumber: SumberDukungan | null, status: StatusDukungan | null, dari: string, sampai: string, sebelum: string | null) =>
      rpc<DaftarDukunganDTO>('admin_dukungan_daftar', {
        p_sumber: sumber, p_status: status, p_dari: dari, p_sampai: sampai, p_batas: BATAS_DAFTAR_DUKUNGAN, p_sebelum: sebelum,
      }),

    // ── halaman Laporan (adapters/cashflowLaporan) ─────────────────────
    // Server lama tidak punya RPC ini (PGRST202 → 'belum-aktif'): bagiannya
    // menulis "belum aktif", bukan galat.
    /** Peta hari x jam WIB sampai kemarin, tanpa akun dalam. Izin view, tanpa audit. */
    laporanJamRamai: (hari: number, jenis: 'pribadi' | 'usaha' | null) =>
      rpc<JamRamaiDTO>('admin_laporan_jam_ramai', { p_hari: hari, p_jenis: jenis }),
    /** Angka per tanggal WIB sampai kemarin. Izin view, tanpa audit. */
    laporanHarian: (hari: number) => rpc<HarianDTO>('admin_laporan_harian', { p_hari: hari }),
    /** Ketukan Dukung CashFlow (aplikasi 1.4.4+) dan dukungan masuk. Izin view, tanpa audit. */
    laporanDukung: (hari: number) => rpc<DukungDTO>('admin_laporan_dukung', { p_hari: hari }),
    /** Asal pengguna (migrasi aplikasi 1.4.4, tiket lain). Izin view, tanpa audit. */
    laporanAsal: (hari: number) => rpc<AsalDTO>('admin_laporan_asal', { p_hari: hari }),
    /** Uang nyata per ruang atau per pengguna. Butuh cashflow:pii; alasan tetap
     *  halaman ini, setiap panggilan satu baris audit laporan_saldo. */
    laporanSaldo: (p: { mode: ModeSaldo; jenis: 'pribadi' | 'usaha' | null; cari: string; urut: UrutSaldo; arah: 'asc' | 'desc'; hal: number; tanpaInternal: boolean }) =>
      rpc<SaldoDTO>('admin_laporan_saldo', {
        p_mode: p.mode, p_jenis: p.jenis, p_cari: p.cari.trim() || null, p_urut: p.urut, p_arah: p.arah,
        p_limit: PER_SALDO, p_offset: (Math.max(1, p.hal) - 1) * PER_SALDO, p_tanpa_internal: p.tanpaInternal,
        p_alasan: ALASAN_LAPORAN_SALDO,
      }),
    /** Kebiasaan pengguna aktif: jumlah orang per butir. Izin view, tanpa audit. */
    laporanKebiasaan: (hari: number) => rpc<KebiasaanDTO>('admin_laporan_kebiasaan', { p_hari: hari }),
    /** Orang di balik satu butir kebiasaan (atau 'aktif'), 50 per halaman. Butuh
     *  cashflow:pii; alasan tetap halaman ini, setiap panggilan satu baris audit
     *  laporan_kebiasaan. */
    laporanKebiasaanDaftar: (kunci: string, hari: number, hal: number) =>
      rpc<DaftarKebiasaanDTO>('admin_laporan_kebiasaan_daftar', {
        p_kunci: kunci, p_hari: hari, p_hal: Math.max(1, hal), p_alasan: ALASAN_LAPORAN_KEBIASAAN,
      }),
    /** Minat Kilas Pasar: corong orang, harian, sumber, halaman resmi, dan
     *  pertanyaan Domi soal pasar. Izin view, tanpa audit. Migrasinya dibangun
     *  bersamaan (spek analitik pasar 23 Nov 2026): server lama menjawab
     *  PGRST202, bagiannya menulis "belum aktif". */
    laporanPasar: (hari: number) => rpc<MinatPasarDTO>('admin_laporan_pasar', { p_hari: hari }),
    /** Laporan catat lewat WhatsApp (halaman WhatsApp). Agregat izin view. Sesi ber-pii
     *  menerima per_pengguna dan setiap panggilannya tercatat di audit server
     *  (laporan_wa_catat). `alasan` (ALASAN_LAPORAN_WA) membuka email dan nama, null =
     *  tersamar. Server lama menjawab PGRST202: halaman menulis "belum aktif". */
    waCatatLaporan: (hari: number, kecualiInternal: boolean, alasan: string | null) =>
      rpc<LaporanWaDTO>('admin_wa_catat_laporan', { p_hari: hari, p_kecuali_internal: kecualiInternal, p_alasan: alasan }),

    /** Agregat Gerai untuk pemegang cashflow:view. */
    geraiRingkas: (hari: number) => rpc<unknown>('admin_gerai_ringkas', { p_hari: hari }),

    /** Rincian Gerai, minat ragam, akses layar fitur, ruang Usaha, dan pendaftar hari ini. */
    geraiMinatDetail: (hari: number, tanpaInternal = true, terbuka = false) =>
      rpc<unknown>('admin_gerai_minat_detail', { p_hari: hari, p_tanpa_internal: tanpaInternal, p_terbuka: terbuka }),

    // ── paket kredit Domi (adapters/cashflowPaket) ──────────────────────
    /** Semua paket termasuk nonaktif dan khusus uji, plus jumlah terjual. Izin view, tanpa audit. */
    aiPaketDaftar: () => rpc<DaftarPaketDTO>('admin_ai_paket_daftar'),
    /** Tambah atau ubah per kode (kunci yang dikirim menimpa, sisanya tetap);
     *  memulangkan daftar terbaru. Server menjaga satu bawaan dan mencatat
     *  audit. Butuh cashflow:pii. Isian ditolak: 22023 paket_tidak_sah, hint = kolom. */
    aiPaketSimpan: (paket: MuatanPaket | MuatanSebagian) =>
      rpc<DaftarPaketDTO>('admin_ai_paket_simpan', { p_paket: paket }).catch(galatTulisPaket),
    /** Memulangkan daftar terbaru. Pernah dibeli: 23503 paket_sudah_dibeli;
     *  tidak ada: P0002 paket_tidak_ada. Butuh cashflow:pii. */
    aiPaketHapus: (kode: string) => rpc<DaftarPaketDTO>('admin_ai_paket_hapus', { p_kode: kode }).catch(galatTulisPaket),

    // ── Domi: penyedia cadangan (adapters/cashflowAiCadangan) ───────────
    /** Keadaan cadangan: nyala/mati, model, sidik kunci, pemakaian, galat terakhir. Izin view. */
    aiCadanganBaca: () => rpc<AiCadanganDTO>('admin_ai_cadangan_baca'),
    /** Memulangkan keadaan terbaru. Butuh cashflow:pii. Galat: model_tidak_dikenal, kunci_belum_ada, setelan_tidak_sah. */
    aiCadanganSimpan: (aktif: boolean, model: string) =>
      rpc<AiCadanganDTO>('admin_ai_cadangan_simpan', { p_aktif: aktif, p_model: model }).catch(e => galatTulisCadangan(e)),
    /** Ganti kunci API cadangan. null = hapus kunci dan matikan cadangan. Memulangkan keadaan
     *  terbaru (sidik saja, bukan kuncinya). Butuh cashflow:pii. Galat: kunci_tidak_sah.
     *  Kunci hanya lewat badan permintaan, dan galatnya dibersihkan darinya. */
    aiCadanganKunci: (kunci: string | null) =>
      rpc<AiCadanganDTO>('admin_ai_cadangan_kunci', { p_kunci: kunci }).catch(e => galatTulisCadangan(e, kunci)),

    // ── pembelian kredit Domi (adapters/cashflowPembelian) ──────────────
    /** Terbaru dulu. `sebelum` = `lanjut` dari jawaban sebelumnya (null = halaman
     *  pertama). Status dan jalur null = semua. Ringkasan atas SEMUA yang cocok
     *  saringan, tanpa pembelian uji. Membuka email pembeli: setiap panggilan
     *  dicatat server di audit. Saringan tak dikenal: 22023 masukan_tidak_sah.
     *  Status diproses dan ditolak (20261117140000) memulangkan pembelian Play
     *  yang belum menjadi kredit, dengan kunci tambahan `proses`. */
    aiPembelianDaftar: (status: StatusPembelian | StatusProsesPembelian | null, jalur: JalurPembelian | null, sebelum: string | null) =>
      rpc<DaftarPembelianDTO>('admin_ai_pembelian_daftar', {
        p_batas: BATAS_DAFTAR_PEMBELIAN, p_sebelum: sebelum, p_status: status, p_jalur: jalur,
      }),

    // ── langganan Pro (adapters/cashflowLangganan) ──────────────────────
    /** Pembatalan langganan Pro dari Google Play dalam `hari` terakhir, terbaru dulu, beserta
     *  rekap per jenis dan per alasan (rekap sama di setiap halaman). `sebelum` = `lanjut`
     *  jawaban sebelumnya (null = halaman pertama). Memuat isi survei: butuh cashflow:view dan
     *  cashflow:pii (tanpa salah satunya 42501 izin-kurang), dan setiap panggilan dicatat server
     *  di audit. Server lama menjawab PGRST202: halaman menulis "belum aktif". */
    proBatalDaftar: (hari = 90, batas = BATAS_DAFTAR_LANGGANAN, sebelum: string | null = null) =>
      rpc<DaftarBatalProDTO>('admin_pro_batal_daftar', { p_hari: hari, p_batas: batas, p_sebelum: sebelum }),

    // ── monetisasi, pendapatan, profit, notifikasi, dan Domi AI Admin ───
    laporanPendapatan: (hari: number, tanpaInternal = true, terbuka = true) =>
      rpc<LaporanPendapatanDTO>('admin_laporan_pendapatan', {
        p_hari: hari, p_tanpa_internal: tanpaInternal, p_terbuka: terbuka,
      }),
    analitikMonetisasi: (hari: number, tanpaInternal = true, terbuka = true) =>
      rpc<AnalitikMonetisasiDTO>('admin_analitik_monetisasi', {
        p_hari: hari, p_tanpa_internal: tanpaInternal, p_terbuka: terbuka,
      }),
    proRingkas: () => rpc<ProRingkasDTO>('admin_pro_ringkas'),
    notifDaftar: (batas = 40) => rpc<AdminNotifDaftarDTO>('admin_notif_daftar', { p_batas: batas }),
    notifTandaiBaca: (sampai: string | null = null) =>
      rpc<{ ok: boolean; dibaca_sampai: string }>('admin_notif_tandai_baca', { p_sampai: sampai }),
    domiAdminRiwayat: (batas = 30) => rpc<DomiAdminRiwayatDTO>('admin_domi_riwayat_daftar', { p_batas: batas }),
    domiAdminPesan: (percakapanId: string, batas = 60) =>
      rpc<DomiAdminPesanDTO>('admin_domi_pesan_daftar', { p_percakapan_id: percakapanId, p_batas: batas }),
    domiAdminHapus: (percakapanId: string) =>
      rpc<{ ok: boolean; id: string }>('admin_domi_percakapan_hapus', { p_percakapan_id: percakapanId }),

    /** Uji push notifikasi admin lewat Edge Function admin-push-kirim (FCM v1 / Expo). */
    ujiPushAdmin: async (): Promise<HasilUjiPushAdmin> => {
      let res: Response
      try {
        res = await fetchFungsiEdge('admin-push-kirim', { mode: 'uji' })
      } catch (e: unknown) {
        if (e instanceof GalatAdmin) throw e
        throw new GalatAdmin('lain', 'Gagal menghubungi layanan push notifikasi.')
      }
      const json = await res.json().catch(() => null) as HasilUjiPushAdminDTO | null
      if (!res.ok) throw petakanGalatEdge(res.status, json, 'Gagal mengirim uji notifikasi.')
      return keHasilUjiPushAdmin(json)
    },

    /** Streaming tanya-jawab Domi AI CashFlow Admin lewat SSE Edge Function admin-domi-chat. */
    kirimDomiAdminStream: async (
      body: { pesan: string; percakapan_id?: string | null; konteks_halaman?: string | null },
      opsi: { onEvent: (ev: EventSseDomiAdmin) => void; signal?: AbortSignal },
    ): Promise<HasilSelesaiDomiAdminDTO | null> => {
      let res: Response
      try {
        res = await fetchFungsiEdge(
          'admin-domi-chat',
          {
            pesan: body.pesan,
            percakapan_id: body.percakapan_id ?? null,
            alir: true,
            sumber: 'konsol',
            konteks_halaman: body.konteks_halaman ?? null,
          },
          { terima: 'text/event-stream', signal: opsi.signal },
        )
      } catch (e: unknown) {
        if (e instanceof DOMException && e.name === 'AbortError') return null
        if (e instanceof GalatAdmin) throw e
        throw new GalatAdmin('lain', 'Gagal menghubungi Domi AI Admin.')
      }

      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        throw petakanGalatEdge(res.status, errJson, 'Domi AI Admin gagal menjawab.')
      }

      const contentType = res.headers.get('content-type') ?? ''
      if (contentType.includes('application/json')) {
        const data = await res.json().catch(() => null) as HasilSelesaiDomiAdminDTO | null
        if (data) {
          opsi.onEvent({ event: 'selesai', data })
          return data
        }
        return null
      }

      const reader = res.body?.getReader()
      if (!reader) return null

      const decoder = new TextDecoder('utf-8')
      let sisa = ''
      let hasilAkhir: HasilSelesaiDomiAdminDTO | null = null

      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          const teksPotong = decoder.decode(value, { stream: true })
          const { events, sisa: sisaBaru } = parseSseChunk(sisa, teksPotong)
          sisa = sisaBaru
          for (const ev of events) {
            if (ev.event === 'selesai') hasilAkhir = ev.data
            opsi.onEvent(ev)
          }
        }
        const sisaAkhir = decoder.decode()
        if (sisa || sisaAkhir) {
          const { events } = parseSseChunk(sisa, `${sisaAkhir}\n\n`)
          for (const ev of events) {
            if (ev.event === 'selesai') hasilAkhir = ev.data
            opsi.onEvent(ev)
          }
        }
      } catch (e: unknown) {
        if (e instanceof DOMException && e.name === 'AbortError') return hasilAkhir
        throw e
      } finally {
        reader.releaseLock()
      }
      return hasilAkhir
    },
  }
}
