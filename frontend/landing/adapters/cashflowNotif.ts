/**
 * Adapter Pusat Notifikasi Admin CashFlow & Uji Push FCM v1.
 *
 * Seluruh fungsi murni (tanpa jaringan, tanpa state, tanpa `any`).
 * Kontrak:
 * - RPC admin_notif_daftar(p_batas)
 * - RPC admin_notif_tandai_baca(p_sampai)
 * - Edge Function POST /functions/v1/admin-push-kirim { mode: 'uji' }
 */

type Angka = number | string | null | undefined

export const JENIS_NOTIF_ADMIN = ['pro_beli', 'pro_perpanjang', 'pro_batal', 'ai_beli', 'dukungan', 'uji'] as const
export type JenisNotifAdmin = typeof JENIS_NOTIF_ADMIN[number]

export const STATUS_PUSH_ADMIN = ['antre', 'terkirim', 'sebagian', 'gagal', 'tanpa_perangkat', 'historis'] as const
export type StatusPushAdmin = typeof STATUS_PUSH_ADMIN[number]

export interface AdminNotifPerangkatDTO {
  ekor_token?: string | null
  punya_fcm?: boolean | null
  ekor_fcm?: string | null
  platform?: string | null
  versi_aplikasi?: string | null
  kode_build?: string | null
  perangkat?: string | null
  updated_at?: string | null
  terakhir_kirim_pada?: string | null
  terakhir_galat?: string | null
  milik_saya?: boolean | null
}

export interface AdminNotifBarisDTO {
  id?: string | null
  jenis?: string | null
  judul?: string | null
  isi?: string | null
  user_pembeli?: string | null
  nominal_kotor_idr?: Angka
  nominal_bersih_idr?: Angka
  data?: Record<string, unknown> | null
  jumlah_perangkat?: Angka
  push_status?: string | null
  push_jalur?: string | null
  push_http?: Angka
  push_error?: string | null
  push_ticket_id?: string | null
  push_terkirim_pada?: string | null
  sudah_dibaca?: boolean | null
  dibuat_pada?: string | null
}

export interface AdminNotifDaftarDTO {
  perangkat_saya?: Angka
  perangkat_total?: Angka
  perangkat_fcm?: Angka
  belum_dibaca?: Angka
  dibaca_sampai?: string | null
  daftar_perangkat?: AdminNotifPerangkatDTO[] | null
  baris?: AdminNotifBarisDTO[] | null
}

export interface HasilUjiPushAdminDTO {
  ok?: boolean | null
  notif_id?: string | null
  push_status?: string | null
  push_jalur?: string | null
  push_http?: Angka
  push_ticket_id?: string | null
  push_error?: string | null
  jumlah_perangkat?: Angka
  perangkat_aktif?: Angka
  berhasil?: Angka
  gagal?: Angka
  galat?: string | null
  pesan?: string | null
}

// ── Domain normalized types ──────────────────────────────────────────────
export interface AdminNotifPerangkat {
  ekorToken: string
  punyaFcm: boolean
  ekorFcm: string | null
  platform: 'android' | 'ios'
  versiAplikasi: string | null
  perangkat: string | null
  updatedAtIso: string | null
  terakhirKirimIso: string | null
  terakhirGalat: string | null
  milikSaya: boolean
}

export interface AdminNotifBaris {
  id: string
  jenis: JenisNotifAdmin
  judul: string
  isi: string
  userPembeli: string | null
  nominalKotorIdr: number
  nominalBersihIdr: number
  jumlahPerangkat: number
  pushStatus: StatusPushAdmin
  pushJalur: 'fcm_v1' | 'expo' | 'campuran' | null
  pushHttp: number | null
  pushError: string | null
  pushTicketId: string | null
  pushTerkirimIso: string | null
  sudahDibaca: boolean
  dibuatIso: string
}

export interface AdminNotifDaftar {
  perangkatSaya: number
  perangkatTotal: number
  perangkatFcm: number
  belumDibaca: number
  dibacaSampaiIso: string | null
  daftarPerangkat: AdminNotifPerangkat[]
  baris: AdminNotifBaris[]
}

export interface HasilUjiPushAdmin {
  ok: boolean
  notifId: string | null
  pushStatus: StatusPushAdmin
  pushJalur: 'fcm_v1' | 'expo' | 'campuran' | null
  pushHttp: number | null
  pushTicketId: string | null
  pushError: string | null
  jumlahPerangkat: number
  berhasil: number
  gagal: number
}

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
const strAtauNull = (v: unknown): string | null => str(v) || null
const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const keJenis = (v: unknown): JenisNotifAdmin => {
  const s = str(v)
  return (JENIS_NOTIF_ADMIN as readonly string[]).includes(s) ? (s as JenisNotifAdmin) : 'uji'
}

const keStatusPush = (v: unknown): StatusPushAdmin => {
  const s = str(v)
  return (STATUS_PUSH_ADMIN as readonly string[]).includes(s) ? (s as StatusPushAdmin) : 'historis'
}

const keJalur = (v: unknown): 'fcm_v1' | 'expo' | 'campuran' | null => {
  const s = str(v)
  if (s === 'fcm_v1' || s === 'expo' || s === 'campuran') return s
  return null
}

export function keAdminNotifDaftar(d: AdminNotifDaftarDTO | null | undefined): AdminNotifDaftar {
  return {
    perangkatSaya: Math.max(0, num(d?.perangkat_saya)),
    perangkatTotal: Math.max(0, num(d?.perangkat_total)),
    perangkatFcm: Math.max(0, num(d?.perangkat_fcm)),
    belumDibaca: Math.max(0, num(d?.belum_dibaca)),
    dibacaSampaiIso: strAtauNull(d?.dibaca_sampai),
    daftarPerangkat: (d?.daftar_perangkat ?? [])
      .filter((p): p is AdminNotifPerangkatDTO => !!p && typeof p === 'object')
      .map(p => ({
        ekorToken: str(p.ekor_token) || '-',
        punyaFcm: p.punya_fcm === true,
        ekorFcm: strAtauNull(p.ekor_fcm),
        platform: str(p.platform) === 'ios' ? 'ios' : 'android',
        versiAplikasi: strAtauNull(p.versi_aplikasi),
        perangkat: strAtauNull(p.perangkat),
        updatedAtIso: strAtauNull(p.updated_at),
        terakhirKirimIso: strAtauNull(p.terakhir_kirim_pada),
        terakhirGalat: strAtauNull(p.terakhir_galat),
        milikSaya: p.milik_saya === true,
      })),
    baris: (d?.baris ?? [])
      .filter((b): b is AdminNotifBarisDTO => !!b && typeof b === 'object')
      .map((b, i) => {
        const uidRaw = str(b.user_pembeli)
        return {
          id: str(b.id) || `notif-${i}`,
          jenis: keJenis(b.jenis),
          judul: str(b.judul) || '-',
          isi: str(b.isi),
          userPembeli: uidRaw && POLA_UUID.test(uidRaw) ? uidRaw.toLowerCase() : null,
          nominalKotorIdr: num(b.nominal_kotor_idr),
          nominalBersihIdr: num(b.nominal_bersih_idr),
          jumlahPerangkat: Math.max(0, num(b.jumlah_perangkat)),
          pushStatus: keStatusPush(b.push_status),
          pushJalur: keJalur(b.push_jalur),
          pushHttp: numAtauNull(b.push_http),
          pushError: strAtauNull(b.push_error),
          pushTicketId: strAtauNull(b.push_ticket_id),
          pushTerkirimIso: strAtauNull(b.push_terkirim_pada),
          sudahDibaca: b.sudah_dibaca === true,
          dibuatIso: str(b.dibuat_pada),
        }
      }),
  }
}

export function keHasilUjiPushAdmin(d: HasilUjiPushAdminDTO | null | undefined): HasilUjiPushAdmin {
  return {
    ok: d?.ok === true,
    notifId: strAtauNull(d?.notif_id),
    pushStatus: keStatusPush(d?.push_status ?? (d?.ok ? 'terkirim' : 'gagal')),
    pushJalur: keJalur(d?.push_jalur),
    pushHttp: numAtauNull(d?.push_http),
    pushTicketId: strAtauNull(d?.push_ticket_id),
    pushError: strAtauNull(d?.push_error ?? d?.pesan ?? d?.galat),
    jumlahPerangkat: Math.max(0, num(d?.jumlah_perangkat ?? d?.perangkat_aktif)),
    berhasil: Math.max(0, num(d?.berhasil)),
    gagal: Math.max(0, num(d?.gagal)),
  }
}

export type KunciStatusPush =
  | 'terkirimFcm'
  | 'terkirimExpo'
  | 'terkirim'
  | 'sebagian'
  | 'gagal'
  | 'antre'
  | 'tanpaPerangkat'
  | 'historis'

export function kunciStatusPush(status: StatusPushAdmin, jalur: 'fcm_v1' | 'expo' | 'campuran' | null): KunciStatusPush {
  if (status === 'terkirim') {
    if (jalur === 'fcm_v1') return 'terkirimFcm'
    if (jalur === 'expo') return 'terkirimExpo'
    return 'terkirim'
  }
  if (status === 'sebagian') return 'sebagian'
  if (status === 'gagal') return 'gagal'
  if (status === 'antre') return 'antre'
  if (status === 'tanpa_perangkat') return 'tanpaPerangkat'
  return 'historis'
}

export function pillStatusPush(status: StatusPushAdmin): string {
  switch (status) {
    case 'terkirim': return 'ca-pill-emerald'
    case 'sebagian':
    case 'antre': return 'ca-pill-gold'
    case 'gagal': return 'ca-pill-danger'
    default: return 'ca-pill-muted'
  }
}

/** Tujuan navigasi utama ketika satu baris notifikasi diklik. */
export function tujuanNotifAdmin(b: Pick<AdminNotifBaris, 'jenis' | 'userPembeli'>): string {
  if (b.jenis === 'pro_batal') {
    return b.userPembeli ? `/console/cashflow/pengguna/${b.userPembeli}` : '/console/cashflow/langganan?tab=aktif'
  }
  return '/console/cashflow/pendapatan'
}
