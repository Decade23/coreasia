/**
 * Adapter Domi AI CashFlow Admin (riwayat percakapan, pesan, blok terstruktur,
 * trace alat, serta parser SSE murni).
 *
 * Seluruh fungsi murni (tanpa jaringan, tanpa state, tanpa `any`).
 * Kontrak:
 * - RPC admin_domi_riwayat_daftar(p_batas)
 * - RPC admin_domi_pesan_daftar(p_percakapan_id, p_batas)
 * - RPC admin_domi_percakapan_hapus(p_percakapan_id)
 * - Edge Function POST /functions/v1/admin-domi-chat (SSE stream)
 */

type Angka = number | string | null | undefined

export type BlokAdminDomi =
  | { tipe: 'teks'; teks: string }
  | { tipe: 'angka'; label: string; nilai: number; satuan: string; utama?: true }
  | {
      tipe: 'grafik'
      spec: {
        jenis: 'batang' | 'garis' | 'donat' | 'area'
        judul: string
        satuan: string
        data: Array<{ label: string; nilai: number }>
      }
    }
  | { tipe: 'tabel'; kolom: string[]; baris: string[][] }
  | {
      tipe: 'daftar'
      judul?: string
      butir: Array<{ judul: string; sub?: string; nilai?: string; user_id?: string }>
    }
  | { tipe: 'saran'; pilihan: string[] }

export interface RingkasAlatDipakai {
  nama: string
  label: string
  ok: boolean
  durasi_ms: number
}

export interface DomiAdminRiwayatItemDTO {
  id?: string | null
  judul?: string | null
  sumber?: string | null
  konteks_halaman?: string | null
  dibuat_pada?: string | null
  diubah_pada?: string | null
  jumlah_pesan?: Angka
  total_biaya_idr?: Angka
  cuplikan?: string | null
}

export interface DomiAdminRiwayatDTO {
  baris?: DomiAdminRiwayatItemDTO[] | null
}

export interface DomiAdminPesanItemDTO {
  id?: Angka
  peran?: string | null
  teks?: string | null
  blok?: unknown
  alat_dipakai?: unknown
  model?: string | null
  penyedia?: string | null
  token_masuk?: Angka
  token_keluar?: Angka
  biaya_idr?: Angka
  latensi_ms?: Angka
  dibuat_pada?: string | null
}

export interface DomiAdminPesanDTO {
  percakapan?: {
    id?: string | null
    judul?: string | null
    sumber?: string | null
    konteks_halaman?: string | null
    dibuat_pada?: string | null
    diubah_pada?: string | null
  } | null
  pesan?: DomiAdminPesanItemDTO[] | null
}

export interface HasilSelesaiDomiAdminDTO {
  percakapan_id: string
  pesan_id: number
  judul: string
  teks: string
  blok: BlokAdminDomi[]
  alat_dipakai: RingkasAlatDipakai[]
  model: string
  penyedia: string
  token_masuk: number
  token_keluar: number
  biaya_idr: number
  latensi_ms: number
}

export type EventSseDomiAdmin =
  | { event: 'percakapan'; data: { percakapan_id: string; judul: string } }
  | { event: 'tahap'; data: { kode: string; label: string } }
  | { event: 'alat'; data: RingkasAlatDipakai }
  | { event: 'teks'; data: { t: string } }
  | { event: 'ulang'; data: Record<string, never> }
  | { event: 'selesai'; data: HasilSelesaiDomiAdminDTO }
  | { event: 'galat'; data: { kode?: number; galat?: string; pesan: string } }

// ── Domain normalized types ──────────────────────────────────────────────
export interface DomiAdminRiwayatItem {
  id: string
  judul: string
  sumber: 'apk' | 'konsol'
  konteksHalaman: string | null
  dibuatIso: string
  diubahIso: string
  jumlahPesan: number
  totalBiayaIdr: number
  cuplikan: string
}

export interface DomiAdminPercakapan {
  id: string
  judul: string
  sumber: 'apk' | 'konsol'
  konteksHalaman: string | null
  dibuatIso: string
  diubahIso: string
}

export interface DomiAdminPesan {
  id: string
  peran: 'user' | 'assistant'
  teks: string
  blok: BlokAdminDomi[]
  alatDipakai: RingkasAlatDipakai[]
  model: string | null
  penyedia: string | null
  tokenMasuk: number
  tokenKeluar: number
  biayaIdr: number
  latensiMs: number
  dibuatIso: string
}

export const PROMPT_CEPAT_KUNCI = ['profit7', 'batalPro', 'risikoChurn', 'omzetVsAi'] as const
export type KunciPromptCepat = typeof PROMPT_CEPAT_KUNCI[number]

const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const num = (v: Angka): number => {
  const x = typeof v === 'string' ? Number(v) : (v ?? 0)
  return Number.isFinite(x) ? x : 0
}
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const strAtauNull = (v: unknown): string | null => str(v) || null
const objek = (v: unknown): Record<string, unknown> | null =>
  (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null)

export function keAlatDipakai(raw: unknown): RingkasAlatDipakai[] {
  if (!Array.isArray(raw)) return []
  const out: RingkasAlatDipakai[] = []
  for (const item of raw) {
    const o = objek(item)
    if (!o) continue
    const nama = str(o.nama)
    if (!nama) continue
    out.push({
      nama,
      label: str(o.label) || nama,
      ok: o.ok !== false,
      durasi_ms: Math.max(0, Math.round(num(o.durasi_ms as Angka))),
    })
  }
  return out
}

export function keBlokAdminDomi(raw: unknown): BlokAdminDomi[] {
  if (!Array.isArray(raw)) return []
  const out: BlokAdminDomi[] = []
  for (const item of raw) {
    const b = objek(item)
    if (!b) continue
    const tipe = b.tipe
    if (tipe === 'teks') {
      const teks = str(b.teks)
      if (teks) out.push({ tipe: 'teks', teks })
    } else if (tipe === 'angka') {
      const label = str(b.label)
      const nilai = num(b.nilai as Angka)
      const satuan = str(b.satuan)
      if (label && Number.isFinite(nilai)) {
        out.push({ tipe: 'angka', label, nilai, satuan, ...(b.utama === true ? { utama: true as const } : {}) })
      }
    } else if (tipe === 'tabel') {
      const kolom = Array.isArray(b.kolom) ? b.kolom.map(k => String(k ?? '')).filter(Boolean) : []
      const baris = Array.isArray(b.baris)
        ? b.baris.filter(r => Array.isArray(r)).map(r => (r as unknown[]).map(c => String(c ?? '')))
        : []
      if (kolom.length && baris.length) out.push({ tipe: 'tabel', kolom, baris })
    } else if (tipe === 'grafik') {
      const sp = objek(b.spec)
      if (!sp) continue
      const jenisRaw = str(sp.jenis)
      const jenis = jenisRaw === 'garis' || jenisRaw === 'donat' || jenisRaw === 'area' ? jenisRaw : 'batang'
      const data = Array.isArray(sp.data)
        ? sp.data
            .map((pt) => {
              const p = objek(pt)
              if (!p) return null
              const label = str(p.label)
              const nilai = num(p.nilai as Angka)
              return label ? { label, nilai } : null
            })
            .filter((x): x is { label: string; nilai: number } => x !== null)
        : []
      if (data.length) {
        out.push({ tipe: 'grafik', spec: { jenis, judul: str(sp.judul), satuan: str(sp.satuan), data } })
      }
    } else if (tipe === 'daftar') {
      const butir = Array.isArray(b.butir)
        ? b.butir
            .map((x) => {
              const xo = objek(x)
              if (!xo) return null
              const judul = str(xo.judul)
              if (!judul) return null
              const sub = strAtauNull(xo.sub) ?? undefined
              const nilai = strAtauNull(xo.nilai) ?? undefined
              const uidRaw = str(xo.user_id)
              const user_id = uidRaw && POLA_UUID.test(uidRaw) ? uidRaw.toLowerCase() : undefined
              return { judul, ...(sub ? { sub } : {}), ...(nilai ? { nilai } : {}), ...(user_id ? { user_id } : {}) }
            })
            .filter((x): x is { judul: string; sub?: string; nilai?: string; user_id?: string } => x !== null)
        : []
      if (butir.length) {
        const judul = strAtauNull(b.judul) ?? undefined
        out.push({ tipe: 'daftar', ...(judul ? { judul } : {}), butir })
      }
    } else if (tipe === 'saran') {
      const pilihan = Array.isArray(b.pilihan) ? b.pilihan.map(s => str(s)).filter(Boolean) : []
      if (pilihan.length) out.push({ tipe: 'saran', pilihan })
    }
  }
  return out
}

export function keDomiAdminRiwayat(d: DomiAdminRiwayatDTO | null | undefined): DomiAdminRiwayatItem[] {
  return (d?.baris ?? [])
    .filter((r): r is DomiAdminRiwayatItemDTO => !!r && typeof r.id === 'string' && r.id.length > 0)
    .map(r => ({
      id: r.id!,
      judul: str(r.judul) || 'Analisa CashFlow',
      sumber: str(r.sumber) === 'apk' ? 'apk' : 'konsol',
      konteksHalaman: strAtauNull(r.konteks_halaman),
      dibuatIso: str(r.dibuat_pada),
      diubahIso: str(r.diubah_pada) || str(r.dibuat_pada),
      jumlahPesan: Math.max(0, Math.round(num(r.jumlah_pesan))),
      totalBiayaIdr: Math.max(0, num(r.total_biaya_idr)),
      cuplikan: str(r.cuplikan),
    }))
}

export function keDomiAdminPesan(d: DomiAdminPesanDTO | null | undefined): {
  percakapan: DomiAdminPercakapan | null
  pesan: DomiAdminPesan[]
} {
  const p = d?.percakapan
  const percakapan: DomiAdminPercakapan | null = p && typeof p.id === 'string' && p.id
    ? {
        id: p.id,
        judul: str(p.judul) || 'Analisa CashFlow',
        sumber: str(p.sumber) === 'apk' ? 'apk' : 'konsol',
        konteksHalaman: strAtauNull(p.konteks_halaman),
        dibuatIso: str(p.dibuat_pada),
        diubahIso: str(p.diubah_pada) || str(p.dibuat_pada),
      }
    : null

  const pesan: DomiAdminPesan[] = (d?.pesan ?? [])
    .filter((m): m is DomiAdminPesanItemDTO => !!m && typeof m === 'object')
    .map((m, idx) => ({
      id: String(m.id ?? `msg-${idx}`),
      peran: m.peran === 'user' ? 'user' : 'assistant',
      teks: typeof m.teks === 'string' ? m.teks : '',
      blok: keBlokAdminDomi(m.blok),
      alatDipakai: keAlatDipakai(m.alat_dipakai),
      model: strAtauNull(m.model),
      penyedia: strAtauNull(m.penyedia),
      tokenMasuk: Math.max(0, Math.round(num(m.token_masuk))),
      tokenKeluar: Math.max(0, Math.round(num(m.token_keluar))),
      biayaIdr: Math.max(0, num(m.biaya_idr)),
      latensiMs: Math.max(0, Math.round(num(m.latensi_ms))),
      dibuatIso: str(m.dibuat_pada),
    }))

  return { percakapan, pesan }
}

/**
 * Parser SSE murni untuk chunk stream `admin-domi-chat`.
 * Memisahkan frame oleh baris kosong (`\n\n` atau `\r\n\r\n`), mempertahankan
 * potongan frame belum utuh di `sisa`, mengabaikan komentar detak (`: ...`),
 * dan memvalidasi tiap tipe event dengan aman.
 */
export function parseSseChunk(
  buffer: string,
  chunk: string,
): { events: EventSseDomiAdmin[]; sisa: string } {
  const gabung = (buffer + chunk).replace(/\r\n/g, '\n')
  const bagian = gabung.split('\n\n')
  const sisa = bagian.pop() ?? ''
  const events: EventSseDomiAdmin[] = []

  for (const frame of bagian) {
    if (!frame.trim()) continue
    let namaEvent = 'message'
    const dataBaris: string[] = []

    for (const baris of frame.split('\n')) {
      if (!baris || baris.startsWith(':')) continue
      if (baris.startsWith('event:')) {
        namaEvent = baris.slice(6).trim()
      } else if (baris.startsWith('data:')) {
        dataBaris.push(baris.slice(5).trimStart())
      }
    }

    if (!dataBaris.length) continue
    let payload: unknown
    try {
      payload = JSON.parse(dataBaris.join('\n'))
    } catch {
      continue
    }

    const ev = keEventSse(namaEvent, payload)
    if (ev) events.push(ev)
  }

  return { events, sisa }
}

function keEventSse(nama: string, payload: unknown): EventSseDomiAdmin | null {
  const o = objek(payload)
  if (!o) return null

  switch (nama) {
    case 'percakapan': {
      const id = str(o.percakapan_id)
      if (!id) return null
      return { event: 'percakapan', data: { percakapan_id: id, judul: str(o.judul) || 'Analisa CashFlow' } }
    }
    case 'tahap': {
      const label = str(o.label)
      if (!label) return null
      return { event: 'tahap', data: { kode: str(o.kode) || 'proses', label } }
    }
    case 'alat': {
      const namaAlat = str(o.nama)
      if (!namaAlat) return null
      return {
        event: 'alat',
        data: {
          nama: namaAlat,
          label: str(o.label) || namaAlat,
          ok: o.ok !== false,
          durasi_ms: Math.max(0, Math.round(num(o.durasi_ms as Angka))),
        },
      }
    }
    case 'teks': {
      if (typeof o.t !== 'string') return null
      return { event: 'teks', data: { t: o.t } }
    }
    case 'ulang':
      return { event: 'ulang', data: {} }
    case 'selesai': {
      const id = str(o.percakapan_id)
      return {
        event: 'selesai',
        data: {
          percakapan_id: id,
          pesan_id: Math.round(num(o.pesan_id as Angka)),
          judul: str(o.judul) || 'Analisa CashFlow',
          teks: typeof o.teks === 'string' ? o.teks : '',
          blok: keBlokAdminDomi(o.blok),
          alat_dipakai: keAlatDipakai(o.alat_dipakai),
          model: str(o.model),
          penyedia: str(o.penyedia),
          token_masuk: Math.max(0, Math.round(num(o.token_masuk as Angka))),
          token_keluar: Math.max(0, Math.round(num(o.token_keluar as Angka))),
          biaya_idr: Math.max(0, num(o.biaya_idr as Angka)),
          latensi_ms: Math.max(0, Math.round(num(o.latensi_ms as Angka))),
        },
      }
    }
    case 'galat': {
      return {
        event: 'galat',
        data: {
          kode: o.kode !== undefined ? Math.round(num(o.kode as Angka)) : undefined,
          galat: strAtauNull(o.galat) ?? undefined,
          pesan: str(o.pesan) || 'Gagal memproses analisa.',
        },
      }
    }
    default:
      return null
  }
}

export function formatBiayaDomi(biayaIdr: number, bahasa: 'id' | 'en' = 'id'): string {
  if (!Number.isFinite(biayaIdr) || biayaIdr <= 0) return 'Rp 0'
  if (biayaIdr < 1) return `Rp ${biayaIdr.toFixed(2).replace('.', bahasa === 'id' ? ',' : '.')}`
  return `Rp ${Math.round(biayaIdr).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
}
