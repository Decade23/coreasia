/**
 * Adapter Analitik Monetisasi, Pendapatan, Profit Bersih, Corong Paywall,
 * Pelanggan Pro Aktif & Risiko Churn, serta Prospek Kuota 50 Transaksi.
 *
 * Seluruh fungsi murni (tanpa jaringan, tanpa state, tanpa `any`).
 * Bentuk DTO mencocokkan RPC:
 * - admin_laporan_pendapatan(p_hari, p_tanpa_internal, p_terbuka)
 * - admin_analitik_monetisasi(p_hari, p_tanpa_internal, p_terbuka)
 * - admin_pro_ringkas()
 */
import { rupiah, type BahasaWaktu } from './cashflow'

type Angka = number | string | null | undefined

export const RENTANG_PENDAPATAN = ['7', '14', '30', '90', '365'] as const
export type RentangPendapatan = typeof RENTANG_PENDAPATAN[number]

export const TAB_PENDAPATAN = ['ringkasan', 'pesanan', 'paywall', 'prospek'] as const
export type TabPendapatan = typeof TAB_PENDAPATAN[number]

export const JENIS_PESANAN = ['semua', 'pro', 'kredit_ai', 'dukungan'] as const
export type FilterJenisPesanan = typeof JENIS_PESANAN[number]
export type JenisPesanan = 'pro' | 'kredit_ai' | 'dukungan'

export const KOLOM_URUT_PESANAN = ['waktu', 'jenis', 'pembeli', 'harga', 'fee', 'bersih', 'status'] as const
export type KolomUrutPesanan = typeof KOLOM_URUT_PESANAN[number]

export const KOLOM_URUT_PELANGGAN_PRO = ['pembeli', 'paket', 'harga', 'sisa_hari', 'mulai', 'tx'] as const
export type KolomUrutPelangganPro = typeof KOLOM_URUT_PELANGGAN_PRO[number]

export const KOLOM_URUT_BATAL_PAYWALL = ['waktu', 'pembeli', 'paket', 'hasil', 'tx'] as const
export type KolomUrutBatalPaywall = typeof KOLOM_URUT_BATAL_PAYWALL[number]

export const KOLOM_URUT_PROSPEK = ['pembeli', 'tx', 'persen', 'jadwal', 'rencana', 'terakhir'] as const
export type KolomUrutProspek = typeof KOLOM_URUT_PROSPEK[number]

export type ArahUrut = 'asc' | 'desc'

// ── DTO: persis seperti yang dipulangkan RPC ─────────────────────────────
export interface BucketPendapatanDTO {
  tanggal?: string | null
  pro_jml?: Angka
  pro_kotor?: Angka
  pro_bersih?: Angka
  ai_jml?: Angka
  ai_kotor?: Angka
  ai_bersih?: Angka
  dukungan_jml?: Angka
  dukungan_kotor?: Angka
  dukungan_bersih?: Angka
  total_jml?: Angka
  total_kotor?: Angka
  total_fee?: Angka
  total_ppn_est?: Angka
  total_bersih?: Angka
  biaya_ai_idr?: Angka
  profit_bersih_idr?: Angka
}

export interface ProAktifRingkasDTO {
  berbayar_aktif?: Angka
  bulanan?: Angka
  triwulan?: Angka
  tahunan?: Angka
  pelopor?: Angka
  admin_manual?: Angka
  risiko_churn?: Angka
  mrr_idr?: Angka
  arr_idr?: Angka
  bersih_bulanan_idr?: Angka
}

export interface HarianPendapatanDTO {
  tanggal?: string | null
  is_live?: boolean | null
  pro_jml?: Angka
  pro_kotor?: Angka
  pro_bersih?: Angka
  ai_jml?: Angka
  ai_kotor?: Angka
  ai_bersih?: Angka
  dukungan_jml?: Angka
  dukungan_kotor?: Angka
  dukungan_bersih?: Angka
  total_jml?: Angka
  total_kotor?: Angka
  total_bersih?: Angka
  biaya_ai_idr?: Angka
  profit_bersih_idr?: Angka
}

export interface PesananPendapatanDTO {
  id?: string | null
  jenis?: string | null
  jalur?: string | null
  kode_pesanan?: string | null
  paket?: string | null
  offer_id?: string | null
  status?: string | null
  user_id?: string | null
  email?: string | null
  nama?: string | null
  samaran?: string | null
  internal?: boolean | null
  uji?: boolean | null
  harga_jual_idr?: Angka
  ppn_est_idr?: Angka
  fee_platform_est_idr?: Angka
  bersih_idr?: Angka
  waktu?: string | null
  berakhir_pada?: string | null
  auto_renew?: boolean | null
  perpanjangan?: boolean | null
}

export interface MetaPendapatanDTO {
  hari?: Angka
  tanggal_wib?: string | null
  tanggal_kemarin_wib?: string | null
  tanpa_internal?: boolean | null
  jumlah_uji_diabaikan?: Angka
}

export interface LaporanPendapatanDTO {
  hari_ini?: BucketPendapatanDTO | null
  kemarin?: BucketPendapatanDTO | null
  periode?: BucketPendapatanDTO | null
  sepanjang_waktu?: BucketPendapatanDTO | null
  pro_aktif?: ProAktifRingkasDTO | null
  harian?: HarianPendapatanDTO[] | null
  pesanan?: PesananPendapatanDTO[] | null
  meta?: MetaPendapatanDTO | null
}

export interface BiayaAiPenyediaDTO {
  gemini_idr?: Angka
  openai_idr?: Angka
  claude_idr?: Angka
  admin_domi_idr?: Angka
  total_idr?: Angka
}

export interface PercobaanBatalDTO {
  user_id?: string | null
  samaran?: string | null
  nama?: string | null
  email?: string | null
  paket?: string | null
  hasil?: string | null
  asal_terakhir?: string | null
  waktu?: string | null
  jumlah_tx_total?: Angka
  sudah_pro_kini?: boolean | null
}

export interface CorongPaywallDTO {
  pembuka_layar_orang?: Angka
  pembuka_layar_total?: Angka
  pro_buka_orang?: Angka
  pro_buka_total?: Angka
  harga_muat_orang?: Angka
  paket_pilih_orang?: Angka
  beli_ketuk_orang?: Angka
  beli_aktif_orang?: Angka
  beli_batal_orang?: Angka
  beli_gagal_orang?: Angka
  konversi_persen?: Angka
  per_asal?: Array<{ asal?: string | null; orang?: Angka; total?: Angka }> | null
  per_paket?: Array<{ paket?: string | null; orang?: Angka; total?: Angka }> | null
  percobaan_batal?: PercobaanBatalDTO[] | null
}

export interface PelangganProAktifDTO {
  user_id?: string | null
  samaran?: string | null
  nama?: string | null
  email?: string | null
  status?: string | null
  sumber?: string | null
  base_plan_id?: string | null
  offer_id?: string | null
  harga_idr?: Angka
  bersih_idr?: Angka
  mulai_pada?: string | null
  berakhir_pada?: string | null
  sisa_hari?: Angka
  auto_renew?: boolean | null
  risiko_churn?: boolean | null
  google_order_id?: string | null
  batal_pada?: string | null
  batal_alasan?: string | null
  batal_alasan_teks?: string | null
  jumlah_tx_total?: Angka
  terakhir_catat?: string | null
}

export interface PelangganProDTO {
  ringkas?: {
    berbayar_aktif?: Angka
    auto_renew_aktif?: Angka
    risiko_churn?: Angka
    habis_periode?: Angka
    pelopor?: Angka
    admin_manual?: Angka
  } | null
  aktif?: PelangganProAktifDTO[] | null
  risiko_churn?: PelangganProAktifDTO[] | null
  alasan_batal?: Array<{ alasan?: string | null; jumlah?: Angka }> | null
}

export interface ProspekKuotaItemDTO {
  user_id?: string | null
  samaran?: string | null
  nama?: string | null
  email?: string | null
  tx_periode_ini?: Angka
  persen_kuota?: Angka
  jadwal_aktif?: Angka
  rencana_aktif?: Angka
  pernah_buka_pro?: boolean | null
  terakhir_buka_pro?: string | null
  terakhir_catat?: string | null
}

export interface ProspekKuotaDTO {
  batas_tx?: Angka
  batas_jadwal?: Angka
  batas_rencana?: Angka
  periode_awal?: string | null
  periode_reset?: string | null
  total_mendekati?: Angka
  total_mentok?: Angka
  sudah_buka_pro?: Angka
  daftar?: ProspekKuotaItemDTO[] | null
}

export interface AnalitikMonetisasiDTO {
  ringkas_profit?: {
    hari_ini?: BucketPendapatanDTO | null
    kemarin?: BucketPendapatanDTO | null
    periode?: BucketPendapatanDTO | null
    sepanjang_waktu?: BucketPendapatanDTO | null
    pro_aktif?: ProAktifRingkasDTO | null
    biaya_ai?: {
      periode?: BiayaAiPenyediaDTO | null
      sepanjang_waktu?: BiayaAiPenyediaDTO | null
    } | null
    margin_periode_persen?: Angka
    margin_sepanjang_persen?: Angka
  } | null
  corong_paywall?: CorongPaywallDTO | null
  pelanggan_pro?: PelangganProDTO | null
  prospek_kuota?: ProspekKuotaDTO | null
  meta?: {
    hari?: Angka
    tanggal_wib?: string | null
    tanggal_kemarin_wib?: string | null
    tanpa_internal?: boolean | null
    terbuka_pii?: boolean | null
    waktu_server?: string | null
  } | null
}

export interface ProRingkasDTO {
  sakelar?: Record<string, unknown> | null
  periode?: { awal?: string | null; reset_pada?: string | null; bulan?: Angka } | null
  jumlah?: Record<string, Angka> | null
  paket?: Record<string, Angka> | null
  pendapatan?: { mrr_idr?: Angka; arr_idr?: Angka; bersih_bulanan_idr?: Angka } | null
  konversi?: { total_pelopor?: Angka; pelopor_jadi_pro?: Angka; persen_konversi?: Angka } | null
  daftar_terbaru?: Array<Record<string, unknown>> | null
  surel?: Record<string, unknown> | null
}

// ── Domain normalized types ──────────────────────────────────────────────
export interface BucketPendapatan {
  tanggal: string
  proJml: number
  proKotor: number
  proBersih: number
  aiJml: number
  aiKotor: number
  aiBersih: number
  dukunganJml: number
  dukunganKotor: number
  dukunganBersih: number
  totalJml: number
  totalKotor: number
  totalFee: number
  totalPpnEst: number
  totalBersih: number
  biayaAiIdr: number
  profitBersihIdr: number
}

export interface ProAktifRingkas {
  berbayarAktif: number
  bulanan: number
  triwulan: number
  tahunan: number
  pelopor: number
  adminManual: number
  risikoChurn: number
  mrrIdr: number
  arrIdr: number
  bersihBulananIdr: number
}

export interface HarianPendapatan {
  tanggal: string
  isLive: boolean
  proJml: number
  proKotor: number
  proBersih: number
  aiJml: number
  aiKotor: number
  aiBersih: number
  dukunganJml: number
  dukunganKotor: number
  dukunganBersih: number
  totalJml: number
  totalKotor: number
  totalBersih: number
  biayaAiIdr: number
  profitBersihIdr: number
}

export interface PesananPendapatan {
  id: string
  jenis: JenisPesanan
  jalur: string
  kodePesanan: string
  paket: string
  offerId: string | null
  status: string
  userId: string | null
  email: string | null
  nama: string | null
  samaran: string
  labelPembeli: string
  internal: boolean
  uji: boolean
  hargaJualIdr: number
  ppnEstIdr: number
  feePlatformEstIdr: number
  bersihIdr: number
  waktuIso: string
  waktuMs: number
  berakhirIso: string | null
  autoRenew: boolean
  perpanjangan: boolean
}

export interface LaporanPendapatan {
  hariIni: BucketPendapatan
  kemarin: BucketPendapatan
  periode: BucketPendapatan
  sepanjangWaktu: BucketPendapatan
  proAktif: ProAktifRingkas
  harian: HarianPendapatan[]
  pesanan: PesananPendapatan[]
  meta: {
    hari: number
    tanggalWib: string
    tanggalKemarinWib: string
    tanpaInternal: boolean
    jumlahUjiDiabaikan: number
  }
}

export interface BiayaAiPenyedia {
  geminiIdr: number
  openaiIdr: number
  claudeIdr: number
  adminDomiIdr: number
  totalIdr: number
}

export interface PercobaanBatal {
  kunci: string
  userId: string | null
  samaran: string
  nama: string | null
  email: string | null
  labelPembeli: string
  paket: string
  hasil: string
  asalTerakhir: string
  waktuIso: string
  waktuMs: number
  jumlahTxTotal: number
  sudahProKini: boolean
}

export interface CorongPaywall {
  pembukaLayarOrang: number
  pembukaLayarTotal: number
  proBukaOrang: number
  proBukaTotal: number
  hargaMuatOrang: number
  paketPilihOrang: number
  beliKetukOrang: number
  beliAktifOrang: number
  beliBatalOrang: number
  beliGagalOrang: number
  konversiPersen: number
  perAsal: Array<{ asal: string; orang: number; total: number }>
  perPaket: Array<{ paket: string; orang: number; total: number }>
  percobaanBatal: PercobaanBatal[]
}

export interface PelangganProAktif {
  userId: string | null
  samaran: string
  nama: string | null
  email: string | null
  labelPembeli: string
  status: string
  sumber: string
  basePlanId: string
  offerId: string | null
  hargaIdr: number
  bersihIdr: number
  mulaiIso: string | null
  mulaiMs: number
  berakhirIso: string | null
  sisaHari: number
  autoRenew: boolean
  risikoChurn: boolean
  googleOrderId: string | null
  batalIso: string | null
  batalAlasan: string | null
  batalAlasanTeks: string | null
  jumlahTxTotal: number
  terakhirCatatIso: string | null
}

export interface PelangganProRingkas {
  berbayarAktif: number
  autoRenewAktif: number
  risikoChurn: number
  habisPeriode: number
  pelopor: number
  adminManual: number
}

export interface ProspekKuotaItem {
  userId: string | null
  samaran: string
  nama: string | null
  email: string | null
  labelPembeli: string
  txPeriodeIni: number
  persenKuota: number
  jadwalAktif: number
  rencanaAktif: number
  pernahBukaPro: boolean
  terakhirBukaProIso: string | null
  terakhirCatatIso: string | null
  terakhirCatatMs: number
}

export interface ProspekKuota {
  batasTx: number
  batasJadwal: number
  batasRencana: number
  periodeAwal: string | null
  periodeReset: string | null
  totalMendekati: number
  totalMentok: number
  sudahBukaPro: number
  daftar: ProspekKuotaItem[]
}

export interface AnalitikMonetisasi {
  ringkasProfit: {
    hariIni: BucketPendapatan
    kemarin: BucketPendapatan
    periode: BucketPendapatan
    sepanjangWaktu: BucketPendapatan
    proAktif: ProAktifRingkas
    biayaAi: {
      periode: BiayaAiPenyedia
      sepanjangWaktu: BiayaAiPenyedia
    }
    marginPeriodePersen: number | null
    marginSepanjangPersen: number | null
  }
  corongPaywall: CorongPaywall
  pelangganPro: {
    ringkas: PelangganProRingkas
    aktif: PelangganProAktif[]
    risikoChurn: PelangganProAktif[]
    alasanBatal: Array<{ alasan: string; jumlah: number }>
  }
  prospekKuota: ProspekKuota
  meta: {
    hari: number
    tanggalWib: string
    tanggalKemarinWib: string
    tanpaInternal: boolean
    terbukaPii: boolean
    waktuServer: string | null
  }
}

export interface ProRingkas {
  mrrIdr: number
  arrIdr: number
  bersihBulananIdr: number
  berbayarAktif: number
  pelopor: number
  adminManual: number
  gratisMendekatiBatas: number
  konversiPeloporPersen: number
}

// ── Normalizer helpers ───────────────────────────────────────────────────
const num = (v: Angka): number => {
  const x = typeof v === 'string' ? Number(v) : (v ?? 0)
  return Number.isFinite(x) ? x : 0
}

const numAtauNull = (v: Angka): number | null => {
  if (v === null || v === undefined || v === '') return null
  const x = typeof v === 'string' ? Number(v) : v
  return Number.isFinite(x) ? x : null
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const strAtauNull = (v: unknown): string | null => {
  const s = str(v)
  return s || null
}

const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const uuidAtauNull = (v: unknown): string | null => {
  const s = str(v)
  return s && POLA_UUID.test(s) ? s.toLowerCase() : null
}

const msDariIso = (iso: string | null): number => {
  if (!iso) return 0
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? ms : 0
}

const labelOrang = (nama: string | null, email: string | null, samaran: string): string =>
  nama || email || samaran || '-'

const keJenisPesanan = (v: unknown): JenisPesanan => {
  const s = str(v)
  if (s === 'pro' || s === 'kredit_ai' || s === 'dukungan') return s
  return 'kredit_ai'
}

export function keBucketPendapatan(d: BucketPendapatanDTO | null | undefined): BucketPendapatan {
  return {
    tanggal: str(d?.tanggal),
    proJml: Math.max(0, num(d?.pro_jml)),
    proKotor: num(d?.pro_kotor),
    proBersih: num(d?.pro_bersih),
    aiJml: Math.max(0, num(d?.ai_jml)),
    aiKotor: num(d?.ai_kotor),
    aiBersih: num(d?.ai_bersih),
    dukunganJml: Math.max(0, num(d?.dukungan_jml)),
    dukunganKotor: num(d?.dukungan_kotor),
    dukunganBersih: num(d?.dukungan_bersih),
    totalJml: Math.max(0, num(d?.total_jml)),
    totalKotor: num(d?.total_kotor),
    totalFee: num(d?.total_fee),
    totalPpnEst: num(d?.total_ppn_est),
    totalBersih: num(d?.total_bersih),
    biayaAiIdr: num(d?.biaya_ai_idr),
    profitBersihIdr: num(d?.profit_bersih_idr),
  }
}

export function keProAktifRingkas(d: ProAktifRingkasDTO | null | undefined): ProAktifRingkas {
  return {
    berbayarAktif: Math.max(0, num(d?.berbayar_aktif)),
    bulanan: Math.max(0, num(d?.bulanan)),
    triwulan: Math.max(0, num(d?.triwulan)),
    tahunan: Math.max(0, num(d?.tahunan)),
    pelopor: Math.max(0, num(d?.pelopor)),
    adminManual: Math.max(0, num(d?.admin_manual)),
    risikoChurn: Math.max(0, num(d?.risiko_churn)),
    mrrIdr: num(d?.mrr_idr),
    arrIdr: num(d?.arr_idr),
    bersihBulananIdr: num(d?.bersih_bulanan_idr),
  }
}

export function keBiayaAiPenyedia(d: BiayaAiPenyediaDTO | null | undefined): BiayaAiPenyedia {
  return {
    geminiIdr: Math.max(0, num(d?.gemini_idr)),
    openaiIdr: Math.max(0, num(d?.openai_idr)),
    claudeIdr: Math.max(0, num(d?.claude_idr)),
    adminDomiIdr: Math.max(0, num(d?.admin_domi_idr)),
    totalIdr: Math.max(0, num(d?.total_idr)),
  }
}

export function keLaporanPendapatan(d: LaporanPendapatanDTO | null | undefined): LaporanPendapatan {
  const harian: HarianPendapatan[] = (d?.harian ?? [])
    .filter((h): h is HarianPendapatanDTO => !!h && typeof h.tanggal === 'string' && h.tanggal.length >= 10)
    .map(h => ({
      tanggal: h.tanggal!.slice(0, 10),
      isLive: h.is_live === true,
      proJml: Math.max(0, num(h.pro_jml)),
      proKotor: num(h.pro_kotor),
      proBersih: num(h.pro_bersih),
      aiJml: Math.max(0, num(h.ai_jml)),
      aiKotor: num(h.ai_kotor),
      aiBersih: num(h.ai_bersih),
      dukunganJml: Math.max(0, num(h.dukungan_jml)),
      dukunganKotor: num(h.dukungan_kotor),
      dukunganBersih: num(h.dukungan_bersih),
      totalJml: Math.max(0, num(h.total_jml)),
      totalKotor: num(h.total_kotor),
      totalBersih: num(h.total_bersih),
      biayaAiIdr: num(h.biaya_ai_idr),
      profitBersihIdr: num(h.profit_bersih_idr),
    }))
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal))

  const pesanan: PesananPendapatan[] = (d?.pesanan ?? [])
    .filter((p): p is PesananPendapatanDTO => !!p && typeof p === 'object')
    .map((p, idx) => {
      const userId = uuidAtauNull(p.user_id)
      const nama = strAtauNull(p.nama)
      const email = strAtauNull(p.email)
      const samaran = str(p.samaran) || (userId ? `U-${userId.replace(/-/g, '').slice(0, 6).toUpperCase()}` : 'Anonim')
      const waktuIso = str(p.waktu)
      return {
        id: str(p.id) || `pesanan-${idx}`,
        jenis: keJenisPesanan(p.jenis),
        jalur: str(p.jalur) || 'play',
        kodePesanan: str(p.kode_pesanan) || '-',
        paket: str(p.paket) || '-',
        offerId: strAtauNull(p.offer_id),
        status: str(p.status) || 'lunas',
        userId,
        email,
        nama,
        samaran,
        labelPembeli: labelOrang(nama, email, samaran),
        internal: p.internal === true,
        uji: p.uji === true,
        hargaJualIdr: num(p.harga_jual_idr),
        ppnEstIdr: num(p.ppn_est_idr),
        feePlatformEstIdr: num(p.fee_platform_est_idr),
        bersihIdr: num(p.bersih_idr),
        waktuIso,
        waktuMs: msDariIso(waktuIso),
        berakhirIso: strAtauNull(p.berakhir_pada),
        autoRenew: p.auto_renew === true,
        perpanjangan: p.perpanjangan === true,
      }
    })

  return {
    hariIni: keBucketPendapatan(d?.hari_ini),
    kemarin: keBucketPendapatan(d?.kemarin),
    periode: keBucketPendapatan(d?.periode),
    sepanjangWaktu: keBucketPendapatan(d?.sepanjang_waktu),
    proAktif: keProAktifRingkas(d?.pro_aktif),
    harian,
    pesanan,
    meta: {
      hari: Math.max(1, num(d?.meta?.hari) || 30),
      tanggalWib: str(d?.meta?.tanggal_wib),
      tanggalKemarinWib: str(d?.meta?.tanggal_kemarin_wib),
      tanpaInternal: d?.meta?.tanpa_internal !== false,
      jumlahUjiDiabaikan: Math.max(0, num(d?.meta?.jumlah_uji_diabaikan)),
    },
  }
}

function kePelangganProItem(p: PelangganProAktifDTO): PelangganProAktif {
  const userId = uuidAtauNull(p.user_id)
  const nama = strAtauNull(p.nama)
  const email = strAtauNull(p.email)
  const samaran = str(p.samaran) || (userId ? `U-${userId.replace(/-/g, '').slice(0, 6).toUpperCase()}` : '-')
  const mulaiIso = strAtauNull(p.mulai_pada)
  const status = str(p.status) || 'aktif'
  const autoRenew = p.auto_renew === true
  return {
    userId,
    samaran,
    nama,
    email,
    labelPembeli: labelOrang(nama, email, samaran),
    status,
    sumber: str(p.sumber) || 'play',
    basePlanId: str(p.base_plan_id) || 'bulanan',
    offerId: strAtauNull(p.offer_id),
    hargaIdr: num(p.harga_idr),
    bersihIdr: num(p.bersih_idr),
    mulaiIso,
    mulaiMs: msDariIso(mulaiIso),
    berakhirIso: strAtauNull(p.berakhir_pada),
    sisaHari: Math.max(0, num(p.sisa_hari)),
    autoRenew,
    risikoChurn: p.risiko_churn === true || status === 'batal' || !autoRenew,
    googleOrderId: strAtauNull(p.google_order_id),
    batalIso: strAtauNull(p.batal_pada),
    batalAlasan: strAtauNull(p.batal_alasan),
    batalAlasanTeks: strAtauNull(p.batal_alasan_teks),
    jumlahTxTotal: Math.max(0, num(p.jumlah_tx_total)),
    terakhirCatatIso: strAtauNull(p.terakhir_catat),
  }
}

export function keAnalitikMonetisasi(d: AnalitikMonetisasiDTO | null | undefined): AnalitikMonetisasi {
  const rp = d?.ringkas_profit
  const cp = d?.corong_paywall
  const pp = d?.pelanggan_pro
  const pk = d?.prospek_kuota

  return {
    ringkasProfit: {
      hariIni: keBucketPendapatan(rp?.hari_ini),
      kemarin: keBucketPendapatan(rp?.kemarin),
      periode: keBucketPendapatan(rp?.periode),
      sepanjangWaktu: keBucketPendapatan(rp?.sepanjang_waktu),
      proAktif: keProAktifRingkas(rp?.pro_aktif),
      biayaAi: {
        periode: keBiayaAiPenyedia(rp?.biaya_ai?.periode),
        sepanjangWaktu: keBiayaAiPenyedia(rp?.biaya_ai?.sepanjang_waktu),
      },
      marginPeriodePersen: numAtauNull(rp?.margin_periode_persen),
      marginSepanjangPersen: numAtauNull(rp?.margin_sepanjang_persen),
    },
    corongPaywall: {
      pembukaLayarOrang: Math.max(0, num(cp?.pembuka_layar_orang)),
      pembukaLayarTotal: Math.max(0, num(cp?.pembuka_layar_total)),
      proBukaOrang: Math.max(0, num(cp?.pro_buka_orang)),
      proBukaTotal: Math.max(0, num(cp?.pro_buka_total)),
      hargaMuatOrang: Math.max(0, num(cp?.harga_muat_orang)),
      paketPilihOrang: Math.max(0, num(cp?.paket_pilih_orang)),
      beliKetukOrang: Math.max(0, num(cp?.beli_ketuk_orang)),
      beliAktifOrang: Math.max(0, num(cp?.beli_aktif_orang)),
      beliBatalOrang: Math.max(0, num(cp?.beli_batal_orang)),
      beliGagalOrang: Math.max(0, num(cp?.beli_gagal_orang)),
      konversiPersen: Math.max(0, num(cp?.konversi_persen)),
      perAsal: (cp?.per_asal ?? [])
        .filter((x): x is { asal?: string | null; orang?: Angka; total?: Angka } => !!x)
        .map(x => ({ asal: str(x.asal) || 'langsung', orang: Math.max(0, num(x.orang)), total: Math.max(0, num(x.total)) })),
      perPaket: (cp?.per_paket ?? [])
        .filter((x): x is { paket?: string | null; orang?: Angka; total?: Angka } => !!x)
        .map(x => ({ paket: str(x.paket) || 'lainnya', orang: Math.max(0, num(x.orang)), total: Math.max(0, num(x.total)) })),
      percobaanBatal: (cp?.percobaan_batal ?? [])
        .filter((b): b is PercobaanBatalDTO => !!b && typeof b === 'object')
        .map((b, i) => {
          const userId = uuidAtauNull(b.user_id)
          const nama = strAtauNull(b.nama)
          const email = strAtauNull(b.email)
          const samaran = str(b.samaran) || (userId ? `U-${userId.replace(/-/g, '').slice(0, 6).toUpperCase()}` : '-')
          const waktuIso = str(b.waktu)
          return {
            kunci: `${userId ?? i}|${waktuIso}|${str(b.paket)}`,
            userId,
            samaran,
            nama,
            email,
            labelPembeli: labelOrang(nama, email, samaran),
            paket: str(b.paket) || 'bulanan',
            hasil: str(b.hasil) || 'batal',
            asalTerakhir: str(b.asal_terakhir) || 'langsung',
            waktuIso,
            waktuMs: msDariIso(waktuIso),
            jumlahTxTotal: Math.max(0, num(b.jumlah_tx_total)),
            sudahProKini: b.sudah_pro_kini === true,
          }
        }),
    },
    pelangganPro: {
      ringkas: {
        berbayarAktif: Math.max(0, num(pp?.ringkas?.berbayar_aktif)),
        autoRenewAktif: Math.max(0, num(pp?.ringkas?.auto_renew_aktif)),
        risikoChurn: Math.max(0, num(pp?.ringkas?.risiko_churn)),
        habisPeriode: Math.max(0, num(pp?.ringkas?.habis_periode)),
        pelopor: Math.max(0, num(pp?.ringkas?.pelopor)),
        adminManual: Math.max(0, num(pp?.ringkas?.admin_manual)),
      },
      aktif: (pp?.aktif ?? []).filter((x): x is PelangganProAktifDTO => !!x && typeof x === 'object').map(kePelangganProItem),
      risikoChurn: (pp?.risiko_churn ?? []).filter((x): x is PelangganProAktifDTO => !!x && typeof x === 'object').map(kePelangganProItem),
      alasanBatal: (pp?.alasan_batal ?? [])
        .filter((a): a is { alasan?: string | null; jumlah?: Angka } => !!a)
        .map(a => ({ alasan: str(a.alasan) || 'tanpa_survei', jumlah: Math.max(0, num(a.jumlah)) })),
    },
    prospekKuota: {
      batasTx: Math.max(1, num(pk?.batas_tx) || 50),
      batasJadwal: Math.max(1, num(pk?.batas_jadwal) || 3),
      batasRencana: Math.max(1, num(pk?.batas_rencana) || 2),
      periodeAwal: strAtauNull(pk?.periode_awal),
      periodeReset: strAtauNull(pk?.periode_reset),
      totalMendekati: Math.max(0, num(pk?.total_mendekati)),
      totalMentok: Math.max(0, num(pk?.total_mentok)),
      sudahBukaPro: Math.max(0, num(pk?.sudah_buka_pro)),
      daftar: (pk?.daftar ?? [])
        .filter((k): k is ProspekKuotaItemDTO => !!k && typeof k === 'object')
        .map((k) => {
          const userId = uuidAtauNull(k.user_id)
          const nama = strAtauNull(k.nama)
          const email = strAtauNull(k.email)
          const samaran = str(k.samaran) || (userId ? `U-${userId.replace(/-/g, '').slice(0, 6).toUpperCase()}` : '-')
          const terakhirCatatIso = strAtauNull(k.terakhir_catat)
          return {
            userId,
            samaran,
            nama,
            email,
            labelPembeli: labelOrang(nama, email, samaran),
            txPeriodeIni: Math.max(0, num(k.tx_periode_ini)),
            persenKuota: Math.min(100, Math.max(0, num(k.persen_kuota))),
            jadwalAktif: Math.max(0, num(k.jadwal_aktif)),
            rencanaAktif: Math.max(0, num(k.rencana_aktif)),
            pernahBukaPro: k.pernah_buka_pro === true,
            terakhirBukaProIso: strAtauNull(k.terakhir_buka_pro),
            terakhirCatatIso,
            terakhirCatatMs: msDariIso(terakhirCatatIso),
          }
        }),
    },
    meta: {
      hari: Math.max(1, num(d?.meta?.hari) || 30),
      tanggalWib: str(d?.meta?.tanggal_wib),
      tanggalKemarinWib: str(d?.meta?.tanggal_kemarin_wib),
      tanpaInternal: d?.meta?.tanpa_internal !== false,
      terbukaPii: d?.meta?.terbuka_pii === true,
      waktuServer: strAtauNull(d?.meta?.waktu_server),
    },
  }
}

export function keProRingkas(d: ProRingkasDTO | null | undefined): ProRingkas {
  return {
    mrrIdr: num(d?.pendapatan?.mrr_idr),
    arrIdr: num(d?.pendapatan?.arr_idr),
    bersihBulananIdr: num(d?.pendapatan?.bersih_bulanan_idr),
    berbayarAktif: Math.max(0, num(d?.jumlah?.berbayar_aktif)),
    pelopor: Math.max(0, num(d?.paket?.pelopor)),
    adminManual: Math.max(0, num(d?.paket?.admin_manual)),
    gratisMendekatiBatas: Math.max(0, num(d?.jumlah?.gratis_mendekati_batas)),
    konversiPeloporPersen: Math.max(0, num(d?.konversi?.persen_konversi)),
  }
}

// ── Formatters & Sort helpers (Intl.Collator + nilai numerik mentah) ─────
export const formatRupiahPendapatan = (v: number): string => rupiah(v)

export function formatPersen(v: number | null | undefined, bahasa: BahasaWaktu = 'id'): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '-'
  const bulat = Math.round(v * 10) / 10
  return `${bulat.toString().replace('.', bahasa === 'id' ? ',' : '.')}%`
}

export function pillStatusPesanan(status: string): string {
  switch (status) {
    case 'aktif':
    case 'lunas':
      return 'ca-pill-emerald'
    case 'tenggang':
    case 'tertahan':
    case 'tertunda':
      return 'ca-pill-gold'
    case 'batal':
    case 'gagal':
      return 'ca-pill-danger'
    default:
      return 'ca-pill-muted'
  }
}

export function pillJenisPesanan(jenis: JenisPesanan): string {
  switch (jenis) {
    case 'pro':
      return 'ca-pill-emerald'
    case 'kredit_ai':
      return 'ca-pill-info'
    default:
      return 'ca-pill-gold'
  }
}

const collatorCache: Record<BahasaWaktu, Intl.Collator> = {
  id: new Intl.Collator('id-ID', { sensitivity: 'base', numeric: true }),
  en: new Intl.Collator('en-US', { sensitivity: 'base', numeric: true }),
}

export function bandingTeks(a: string, b: string, arah: ArahUrut, bahasa: BahasaWaktu = 'id'): number {
  const s = collatorCache[bahasa].compare(a, b)
  return arah === 'asc' ? s : -s
}

export function bandingAngka(a: number, b: number, arah: ArahUrut): number {
  const s = a - b
  return arah === 'asc' ? s : -s
}

export function saringDanUrutPesanan(
  daftar: readonly PesananPendapatan[],
  opsi: { jenis: FilterJenisPesanan; cari: string; kolom: KolomUrutPesanan; arah: ArahUrut; bahasa?: BahasaWaktu },
): PesananPendapatan[] {
  const bahasa = opsi.bahasa ?? 'id'
  const q = opsi.cari.trim().toLowerCase()
  const tersaring = daftar.filter((p) => {
    if (opsi.jenis !== 'semua' && p.jenis !== opsi.jenis) return false
    if (!q) return true
    return (
      p.kodePesanan.toLowerCase().includes(q) ||
      p.labelPembeli.toLowerCase().includes(q) ||
      p.samaran.toLowerCase().includes(q) ||
      p.paket.toLowerCase().includes(q) ||
      (p.email?.toLowerCase().includes(q) ?? false)
    )
  })
  return [...tersaring].sort((a, b) => {
    let hasil = 0
    switch (opsi.kolom) {
      case 'waktu': hasil = bandingAngka(a.waktuMs, b.waktuMs, opsi.arah); break
      case 'jenis': hasil = bandingTeks(`${a.jenis} ${a.paket}`, `${b.jenis} ${b.paket}`, opsi.arah, bahasa); break
      case 'pembeli': hasil = bandingTeks(a.labelPembeli, b.labelPembeli, opsi.arah, bahasa); break
      case 'harga': hasil = bandingAngka(a.hargaJualIdr, b.hargaJualIdr, opsi.arah); break
      case 'fee': hasil = bandingAngka(a.feePlatformEstIdr, b.feePlatformEstIdr, opsi.arah); break
      case 'bersih': hasil = bandingAngka(a.bersihIdr, b.bersihIdr, opsi.arah); break
      case 'status': hasil = bandingTeks(a.status, b.status, opsi.arah, bahasa); break
    }
    return hasil || bandingAngka(a.waktuMs, b.waktuMs, 'desc')
  })
}

export function urutPelangganPro(
  daftar: readonly PelangganProAktif[],
  kolom: KolomUrutPelangganPro,
  arah: ArahUrut,
  bahasa: BahasaWaktu = 'id',
): PelangganProAktif[] {
  return [...daftar].sort((a, b) => {
    let hasil = 0
    switch (kolom) {
      case 'pembeli': hasil = bandingTeks(a.labelPembeli, b.labelPembeli, arah, bahasa); break
      case 'paket': hasil = bandingTeks(a.basePlanId, b.basePlanId, arah, bahasa); break
      case 'harga': hasil = bandingAngka(a.hargaIdr, b.hargaIdr, arah); break
      case 'sisa_hari': hasil = bandingAngka(a.sisaHari, b.sisaHari, arah); break
      case 'mulai': hasil = bandingAngka(a.mulaiMs, b.mulaiMs, arah); break
      case 'tx': hasil = bandingAngka(a.jumlahTxTotal, b.jumlahTxTotal, arah); break
    }
    return hasil || bandingAngka(a.mulaiMs, b.mulaiMs, 'desc')
  })
}

export function urutPercobaanBatal(
  daftar: readonly PercobaanBatal[],
  kolom: KolomUrutBatalPaywall,
  arah: ArahUrut,
  bahasa: BahasaWaktu = 'id',
): PercobaanBatal[] {
  return [...daftar].sort((a, b) => {
    let hasil = 0
    switch (kolom) {
      case 'waktu': hasil = bandingAngka(a.waktuMs, b.waktuMs, arah); break
      case 'pembeli': hasil = bandingTeks(a.labelPembeli, b.labelPembeli, arah, bahasa); break
      case 'paket': hasil = bandingTeks(a.paket, b.paket, arah, bahasa); break
      case 'hasil': hasil = bandingTeks(a.hasil, b.hasil, arah, bahasa); break
      case 'tx': hasil = bandingAngka(a.jumlahTxTotal, b.jumlahTxTotal, arah); break
    }
    return hasil || bandingAngka(a.waktuMs, b.waktuMs, 'desc')
  })
}

export function urutProspekKuota(
  daftar: readonly ProspekKuotaItem[],
  kolom: KolomUrutProspek,
  arah: ArahUrut,
  bahasa: BahasaWaktu = 'id',
): ProspekKuotaItem[] {
  return [...daftar].sort((a, b) => {
    let hasil = 0
    switch (kolom) {
      case 'pembeli': hasil = bandingTeks(a.labelPembeli, b.labelPembeli, arah, bahasa); break
      case 'tx': hasil = bandingAngka(a.txPeriodeIni, b.txPeriodeIni, arah); break
      case 'persen': hasil = bandingAngka(a.persenKuota, b.persenKuota, arah); break
      case 'jadwal': hasil = bandingAngka(a.jadwalAktif, b.jadwalAktif, arah); break
      case 'rencana': hasil = bandingAngka(a.rencanaAktif, b.rencanaAktif, arah); break
      case 'terakhir': hasil = bandingAngka(a.terakhirCatatMs, b.terakhirCatatMs, arah); break
    }
    return hasil || bandingAngka(a.txPeriodeIni, b.txPeriodeIni, 'desc')
  })
}
