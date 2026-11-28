export const PERIODE_GERAI = ['7', '30', '90'] as const
export type PeriodeGerai = typeof PERIODE_GERAI[number]

const RAGAM = ['laundry', 'kafe', 'bengkel', 'rumah_makan', 'toko', 'salon', 'katering', 'kos'] as const
const STATUS_PAKET = ['coba', 'aktif', 'tenggang', 'tertahan', 'batal', 'habis'] as const
const SUMBER_PAKET = ['coba', 'play', 'perintis', 'admin'] as const

const objek = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}
const daftar = (v: unknown) => Array.isArray(v) ? v.map(objek) : []
const angka = (v: unknown): number =>
  typeof v === 'number' ? v : typeof v === 'string' && /^\d+(?:\.\d+)?$/.test(v) ? Number(v) : NaN
const hitung = (v: unknown) => {
  const n = angka(v)
  return Number.isSafeInteger(n) && n >= 0 ? n : 0
}
const kunci = <T extends string>(v: unknown, sah: readonly T[]): T | 'lain' =>
  sah.find(x => x === v) ?? 'lain'
const tanggal = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''

/** Ambil hanya agregat, tanggal, dan kode yang dikenal dari admin_gerai_ringkas. */
export function keRingkasGerai(v: unknown) {
  const d = objek(v)
  const gerai = objek(d.gerai)
  const minat = objek(d.minat)
  const pesanan = objek(d.pesanan)
  const nilai = objek(d.nilai)
  const rata = angka(nilai.rata)
  const perRagam = daftar(gerai.ragam)
  const minatRagam = daftar(minat.ragam)
  return {
    hariIni: tanggal(d.hari_ini),
    dari: tanggal(d.dari),
    sampai: tanggal(d.sampai),
    gerai: hitung(gerai.jumlah),
    aktif: hitung(gerai.aktif),
    berlaku: hitung(gerai.berlaku),
    minat: hitung(minat.orang),
    pesanan: hitung(pesanan.jumlah),
    batal: hitung(pesanan.batal),
    dibuka: hitung(objek(d.lacak).dibuka),
    nilai: hitung(nilai.jumlah),
    rata: Number.isFinite(rata) && rata >= 1 && rata <= 5 ? rata : null,
    ragam: RAGAM.map(ragam => {
      const row = perRagam.find(x => x.ragam === ragam)
      return {
        ragam,
        status: kunci(row?.status, ['siap', 'segera'] as const),
        jumlah: hitung(row?.jumlah),
        aktif: hitung(row?.aktif),
        berlaku: hitung(row?.berlaku),
        minat: hitung(minatRagam.find(x => x.ragam === ragam)?.jumlah),
      }
    }),
    paket: daftar(gerai.paket).map(x => ({
      status: kunci(x.status, STATUS_PAKET),
      sumber: kunci(x.sumber, SUMBER_PAKET),
      jumlah: hitung(x.jumlah),
      berlaku: hitung(x.berlaku),
    })),
    harian: daftar(d.harian).map(x => ({
      tanggal: tanggal(x.tanggal),
      pesanan: hitung(x.pesanan),
      dibuka: hitung(x.lacak_dibuka),
    })).filter(x => x.tanggal),
  }
}

export type RingkasGerai = ReturnType<typeof keRingkasGerai>
