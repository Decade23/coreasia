/**
 * Langganan CashFlow Pro di console: siapa yang membatalkan lewat Google Play,
 * jenis pembatalannya, kapan, dan alasan yang dipilih di survei Google.
 *
 * KONTRAK RPC (dibandingkan dengan migrasinya oleh
 * tests/cashflow/langganan.test.ts begitu fungsinya ada di folder migrasi):
 * admin_pro_batal_daftar(p_hari integer default 90, p_batas integer default 50,
 * p_sebelum timestamptz default null) returns jsonb
 *   {rekap: {total, per_jenis: {pengguna, sistem, developer},
 *            per_alasan: {CANCEL_SURVEY_REASON_<KODE>: n, ..., tanpa_survei: n},
 *              (hanya pembatalan oleh pengguna: jumlahnya = per_jenis.pengguna)
 *            masih_berhak, dipulihkan},
 *    baris: [{user_id, samaran, base_plan_id, jenis, alasan, alasan_teks,
 *             batal_pada, terlihat_pada, berakhir_pada, status, auto_renew}],
 *    lanjut}
 * - p_hari dijepit server 1..365, p_batas 1..200. Halaman berikutnya lewat
 *   p_sebelum = `lanjut` (null = sudah habis). `lanjut` diteruskan apa adanya,
 *   tidak lewat Date, supaya presisi mikrodetiknya tidak hilang.
 * - Tidak ikut dihitung maupun didaftar: penggantian paket (jenis ganti),
 *   identitas layanan, dan pembelian uji.
 * - Butuh izin cashflow:view DAN cashflow:pii. Tanpa salah satunya: 42501
 *   izin-kurang. Bukan admin: 42501 tanpa hint. RPC belum ada: PGRST202.
 * - Setiap panggilan dicatat server di audit (tanpa isi teks survei), jadi
 *   halaman tidak memanggilnya tanpa tindakan admin (tanpa muat berkala).
 *
 * `alasan` adalah kode CancelSurveyReason Google apa adanya. Kode yang belum
 * dikenal console (Google menambah enum baru) tidak pernah tampil mentah: ia
 * dilabeli "Alasan lain (kode baru)". `alasan_teks` hanya ada untuk alasan
 * OTHERS dan ditampilkan sebagai TEKS POLOS (interpolasi biasa, tidak pernah
 * dirender sebagai HTML).
 *
 * Fungsi MURNI semua: tanpa jaringan, tanpa state.
 */

/** Jenis pembatalan menurut canceledStateContext Google. `ganti` tidak pernah dikirim RPC ini. */
export const JENIS_BATAL = ['pengguna', 'sistem', 'developer', 'ganti'] as const
export type JenisBatal = typeof JENIS_BATAL[number]
/** Jenis yang dihitung di rekap, urutan tampil tetap. */
export const JENIS_REKAP = ['pengguna', 'sistem', 'developer'] as const
export type JenisRekap = typeof JENIS_REKAP[number]

/** Awalan kode alasan Google. Kode lengkap = awalan + salah satu ALASAN_BATAL. */
export const AWALAN_ALASAN = 'CANCEL_SURVEY_REASON_'
/** Bentuk kode yang diterima server (regex kolom batal_alasan). */
export const POLA_ALASAN = /^CANCEL_SURVEY_REASON_[A-Z_]{1,40}$/
/** Enum CancelSurveyReason yang dikenal console, tanpa awalan. */
export const ALASAN_BATAL = ['NOT_ENOUGH_USAGE', 'TECHNICAL_ISSUES', 'COST_RELATED', 'FOUND_BETTER_APP', 'OTHERS', 'UNSPECIFIED'] as const
export type AlasanBatal = typeof ALASAN_BATAL[number]
/** Kunci rekap untuk pembatalan tanpa alasan survei. */
export const TANPA_SURVEI = 'tanpa_survei'
/** Label untuk kode yang sah tetapi belum dikenal console. */
export const KODE_BARU = 'kode_baru'
/** Semua yang bisa tampil sebagai alasan. Satu kunci kamus `langganan.alasan.<x>` per nilai. */
export type AlasanTampil = AlasanBatal | typeof TANPA_SURVEI | typeof KODE_BARU
export const ALASAN_TAMPIL: readonly AlasanTampil[] = [...ALASAN_BATAL, TANPA_SURVEI, KODE_BARU]

/** Nilai `status` token Pro (cek tabel langganan_pro_play_token). */
export const STATUS_TOKEN = ['aktif', 'tenggang', 'tertahan', 'batal', 'habis', 'tertunda'] as const
export type StatusToken = typeof STATUS_TOKEN[number]
/** Nilai `base_plan_id` token Pro. */
export const PAKET_PRO = ['bulanan', 'triwulan', 'tahunan'] as const
export type PaketPro = typeof PAKET_PRO[number]

/** Pilihan rentang di URL (?hari). Bawaan 90 sama dengan bawaan RPC. */
export const PERIODE_LANGGANAN = ['30', '90', '365'] as const
export type PeriodeLangganan = typeof PERIODE_LANGGANAN[number]
/** p_batas per halaman (server menjepit 1..200). */
export const BATAS_DAFTAR_LANGGANAN = 50
/** Teks survei paling panjang yang disimpan server (code point). */
export const PANJANG_TEKS_SURVEI = 500

// ── DTO: persis seperti yang dipulangkan RPC ─────────────────────────────
/** int dan bigint bisa pulang sebagai angka atau teks. */
type Angka = number | string | null
export interface RekapLanggananDTO {
  total: Angka
  per_jenis: Partial<Record<JenisRekap, Angka>> | null
  per_alasan: Record<string, Angka> | null
  masih_berhak: Angka
  dipulihkan: Angka
}
export interface BatalProDTO {
  user_id: string | null
  samaran: string | null
  base_plan_id: string | null
  jenis: string | null
  alasan: string | null
  alasan_teks: string | null
  batal_pada: string | null
  terlihat_pada: string | null
  berakhir_pada: string | null
  status: string | null
  auto_renew: boolean | null
}
export interface DaftarBatalProDTO {
  rekap: RekapLanggananDTO | null
  baris: BatalProDTO[] | null
  lanjut: string | null
}

// ── Domain: bentuk yang dipakai ubin, rekap, dan tabel ───────────────────
export interface JumlahAlasan { alasan: AlasanTampil; jumlah: number }
export interface RekapLangganan {
  total: number
  /** Selalu tiga, urutan JENIS_REKAP. */
  perJenis: Array<{ jenis: JenisRekap; jumlah: number }>
  /** Hanya yang lebih dari nol, terbanyak dulu. Kode yang belum dikenal digabung ke `kode_baru`.
   *  Survei Google hanya muncul saat pengguna membatalkan sendiri, jadi jumlahnya = `olehPengguna`. */
  perAlasan: JumlahAlasan[]
  /** Pembatalan oleh pengguna sendiri: dasar persen rekap alasan. */
  olehPengguna: number
  masihBerhak: number
  dipulihkan: number
}
export interface BatalPro {
  /** Kunci baris untuk v-for dan untuk membuang baris ganda saat menempel halaman berikutnya. */
  kunci: string
  /** null = pemilik token belum diketahui, atau bukan UUID. */
  userId: string | null
  samaran: string | null
  paket: PaketPro | null
  /** null = nilai yang tidak dikenal console. */
  jenis: JenisBatal | null
  /** null = tanpa kode survei: pengguna tidak mengisi survei, atau pembatalan oleh sistem/developer
   *  (survei Google hanya ada untuk pembatalan oleh pengguna). */
  alasan: AlasanTampil | null
  /** Isi survei bebas, hanya untuk alasan OTHERS. Teks polos. */
  teks: string | null
  batalIso: string | null
  terlihatIso: string | null
  berakhirIso: string | null
  status: StatusToken | null
  autoRenew: boolean | null
}
export interface HalamanLangganan {
  /** null bila jawaban tidak membawa rekap. */
  rekap: RekapLangganan | null
  baris: BatalPro[]
  lanjut: string | null
}

const objek = (v: unknown): Record<string, unknown> | null =>
  (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null)
const teks = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const dari = <T extends string>(daftar: readonly T[], v: unknown): T | null =>
  (typeof v === 'string' && (daftar as readonly string[]).includes(v) ? v as T : null)

/** Bilangan bulat tidak negatif dari angka atau teks angka; selain itu 0. */
function hitung(v: unknown): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v.trim()) : Number.NaN
  return Number.isSafeInteger(n) && n >= 0 ? n : 0
}

function waktuIso(v: unknown): string | null {
  const s = teks(v)
  return s && Number.isFinite(Date.parse(s)) ? s : null
}

const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const POLA_SAMARAN = /^U-[0-9A-F]{6}$/

/** Samaran dari server, atau dibentuk dari user_id dengan pola yang sama ('U-' + 6 heksa pertama). */
export function samaranDari(samaran: unknown, userId: string | null): string | null {
  const s = teks(samaran)
  if (s && POLA_SAMARAN.test(s)) return s
  return userId ? `U-${userId.replace(/-/g, '').slice(0, 6).toUpperCase()}` : null
}

/** Kode Google → alasan yang tampil. null/kosong = tanpa survei. Kode rusak juga tanpa survei. */
export function alasanTampil(kode: unknown): AlasanTampil | null {
  const k = teks(kode)
  if (!k || !POLA_ALASAN.test(k)) return null
  return dari(ALASAN_BATAL, k.slice(AWALAN_ALASAN.length)) ?? KODE_BARU
}

/** Teks survei: dipangkas, kosong jadi null, dipotong di batas code point tanpa membelah emoji. */
export function teksSurvei(v: unknown): string | null {
  const s = teks(v)
  if (!s) return null
  const huruf = Array.from(s)
  return huruf.length > PANJANG_TEKS_SURVEI ? `${huruf.slice(0, PANJANG_TEKS_SURVEI).join('')}…` : s
}

export function keBatalPro(dto: BatalProDTO | Record<string, unknown>): BatalPro {
  const d = dto as Record<string, unknown>
  const uid = teks(d.user_id)
  const userId = uid && POLA_UUID.test(uid) ? uid.toLowerCase() : null
  const b: Omit<BatalPro, 'kunci'> = {
    userId,
    samaran: samaranDari(d.samaran, userId),
    paket: dari(PAKET_PRO, d.base_plan_id),
    jenis: dari(JENIS_BATAL, d.jenis),
    alasan: alasanTampil(d.alasan),
    teks: teksSurvei(d.alasan_teks),
    batalIso: waktuIso(d.batal_pada),
    terlihatIso: waktuIso(d.terlihat_pada),
    berakhirIso: waktuIso(d.berakhir_pada),
    status: dari(STATUS_TOKEN, d.status),
    autoRenew: typeof d.auto_renew === 'boolean' ? d.auto_renew : null,
  }
  // Baris tidak membawa id: kuncinya gabungan nilai yang membedakan satu pembatalan dari yang lain.
  const kunci = [b.userId ?? '-', b.paket ?? '-', b.jenis ?? '-', teks(d.alasan) ?? '-', teks(d.batal_pada) ?? '-', teks(d.terlihat_pada) ?? '-', teks(d.berakhir_pada) ?? '-'].join('|')
  return { kunci, ...b }
}

/** Rekap dari jawaban. null bila jawaban tidak membawanya. */
export function keRekapLangganan(dto: RekapLanggananDTO | null | undefined | unknown): RekapLangganan | null {
  const r = objek(dto)
  if (!r) return null
  const jenis = objek(r.per_jenis) ?? {}
  const alasan = objek(r.per_alasan) ?? {}
  const gabung = new Map<AlasanTampil, number>()
  for (const [kode, nilai] of Object.entries(alasan)) {
    const n = hitung(nilai)
    if (!n) continue
    // tanpa_survei apa adanya. Kode rusak (bukan bentuk Google) ikut ke kode baru, bukan dibuang diam-diam.
    const k: AlasanTampil = kode === TANPA_SURVEI ? TANPA_SURVEI : alasanTampil(kode) ?? KODE_BARU
    gabung.set(k, (gabung.get(k) ?? 0) + n)
  }
  const urutan = (a: AlasanTampil) => ALASAN_TAMPIL.indexOf(a)
  const perJenis = JENIS_REKAP.map(j => ({ jenis: j, jumlah: hitung(jenis[j]) }))
  return {
    total: hitung(r.total),
    perJenis,
    olehPengguna: perJenis[0]!.jumlah,
    perAlasan: [...gabung].map(([a, jumlah]) => ({ alasan: a, jumlah }))
      .sort((x, y) => y.jumlah - x.jumlah || urutan(x.alasan) - urutan(y.alasan)),
    masihBerhak: hitung(r.masih_berhak),
    dipulihkan: hitung(r.dipulihkan),
  }
}

/** Baris dari jawaban, apa pun bentuk luarnya. Elemen yang bukan objek dibuang. */
export function barisLangganan(dto: DaftarBatalProDTO | null | undefined | unknown): Array<Record<string, unknown>> {
  const larik = objek(dto)?.baris
  return Array.isArray(larik) ? larik.filter((b): b is Record<string, unknown> => !!objek(b)) : []
}

/** Satu jawaban daftar → rekap, baris, dan kursor halaman berikutnya. */
export function halamanLangganan(dto: DaftarBatalProDTO | null | undefined | unknown): HalamanLangganan {
  const o = objek(dto)
  return {
    rekap: keRekapLangganan(o?.rekap),
    baris: barisLangganan(dto).map(keBatalPro),
    lanjut: teks(o?.lanjut),
  }
}

/** Halaman berikutnya ditempel di bawah. Baris yang sudah ada tidak digandakan. */
export function gabungLangganan(lama: readonly BatalPro[], baru: readonly BatalPro[]): BatalPro[] {
  const ada = new Set(lama.map(b => b.kunci))
  const hasil = [...lama]
  for (const b of baru) if (!ada.has(b.kunci)) { ada.add(b.kunci); hasil.push(b) }
  return hasil
}

/** Kursor sesudah "muat lebih banyak". Jawaban tanpa baris baru, atau kursor yang
 *  tidak bergerak, dianggap habis supaya tombolnya tidak menulis audit berulang. */
export function kursorLangganan(sebelum: string | null, halaman: Pick<HalamanLangganan, 'baris' | 'lanjut'>): string | null {
  if (!halaman.baris.length || !halaman.lanjut || halaman.lanjut === sebelum) return null
  return halaman.lanjut
}

/** Persen dari total, dibulatkan. null bila total nol. */
export const persenDari = (n: number, total: number): number | null => (total > 0 ? Math.round((n / total) * 100) : null)

/** Masih boleh memakai Pro walau sudah batal: status batal dan masa berlakunya belum lewat saat jawaban diterima. */
export function masihBerhak(b: Pick<BatalPro, 'status' | 'berakhirIso'>, kiniMs: number): boolean {
  if (b.status !== 'batal' || !b.berakhirIso) return false
  const t = Date.parse(b.berakhirIso)
  return Number.isFinite(t) && Number.isFinite(kiniMs) && t > kiniMs
}

/** Lencana status token: kelas pill yang ada di main.css. */
export function pillStatusToken(s: StatusToken | null): string {
  switch (s) {
    case 'aktif': return 'ca-pill-emerald'
    case 'tenggang':
    case 'tertahan':
    case 'tertunda': return 'ca-pill-gold'
    case 'batal': return 'ca-pill-danger'
    default: return 'ca-pill-muted'
  }
}
