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

const teks = (v: unknown) => typeof v === 'string' ? v.trim() : ''
const teksOpsional = (v: unknown) => {
  const s = teks(v)
  return s || null
}
const bool = (v: unknown) => v === true
const KATEGORI_AKSES = ['gerai', 'pro', 'sheets', 'usaha'] as const

/** Sanitisasi rincian Gerai, minat, akses fitur, ruang Usaha, dan pendaftar hari ini dari admin_gerai_minat_detail. */
export function keDetailGeraiMinat(v: unknown) {
  const d = objek(v)
  const r = objek(d.ringkas)
  return {
    hari: hitung(d.hari) || 30,
    tanpaInternal: d.tanpa_internal !== false,
    terbuka: bool(d.terbuka),
    hariIni: tanggal(d.hari_ini),
    ringkas: {
      geraiTotal: hitung(r.gerai_total),
      geraiAktif: hitung(r.gerai_aktif),
      geraiBerlaku: hitung(r.gerai_berlaku),
      pesananTotal: hitung(r.pesanan_total),
      pesananHariIni: hitung(r.pesanan_hari_ini),
      minatOrang: hitung(r.minat_orang),
      minatBaris: hitung(r.minat_baris),
      cobaPakaiTotal: hitung(r.coba_pakai_total),
      usahaTotal: hitung(r.usaha_total),
      usahaBaruHariIni: hitung(r.usaha_baru_hari_ini),
      pengunjungGerai: hitung(r.pengunjung_gerai),
      pengunjungPro: hitung(r.pengunjung_pro),
      pengunjungSheets: hitung(r.pengunjung_sheets),
      pengunjungUsaha: hitung(r.pengunjung_usaha),
      daftarHariIni: hitung(r.daftar_hari_ini),
      daftarHariIniWa: hitung(r.daftar_hari_ini_wa),
      daftarHariIniCatat: hitung(r.daftar_hari_ini_catat),
    },
    geraiDaftar: daftar(d.gerai_daftar).map(g => ({
      workspaceId: teks(g.workspace_id),
      wsName: teks(g.ws_name),
      ragam: kunci(g.ragam, RAGAM),
      aktif: bool(g.aktif),
      berlaku: bool(g.berlaku),
      ownerId: teks(g.owner_id),
      nama: teksOpsional(g.nama),
      email: teksOpsional(g.email),
      samaran: teks(g.samaran),
      internal: bool(g.internal),
      dibuatPada: teks(g.dibuat_pada),
      jmlPesanan: hitung(g.jml_pesanan),
      paketStatus: kunci(g.paket_status, STATUS_PAKET),
      paketSumber: kunci(g.paket_sumber, SUMBER_PAKET),
      paketBerakhir: teksOpsional(g.paket_berakhir),
    })).filter(g => g.workspaceId),
    minatDaftar: daftar(d.minat_daftar).map(m => ({
      userId: teks(m.user_id),
      nama: teksOpsional(m.nama),
      email: teksOpsional(m.email),
      samaran: teks(m.samaran),
      ragam: kunci(m.ragam, RAGAM),
      internal: bool(m.internal),
      dibuatPada: teks(m.dibuat_pada),
    })).filter(m => m.userId),
    cobaPakaiDaftar: daftar(d.coba_pakai_daftar).map(c => ({
      userId: teks(c.user_id),
      nama: teksOpsional(c.nama),
      email: teksOpsional(c.email),
      samaran: teks(c.samaran),
      workspaceId: teks(c.workspace_id),
      wsName: teksOpsional(c.ws_name),
      internal: bool(c.internal),
      pada: teks(c.pada),
    })).filter(c => c.userId),
    aksesLayar: daftar(d.akses_layar_ringkas).map(a => ({
      kategori: kunci(a.kategori, KATEGORI_AKSES),
      layar: teks(a.layar),
      jenis: teks(a.jenis),
      jumlah: hitung(a.jumlah),
      userUnik: hitung(a.user_unik),
    })).filter(a => a.layar),
    aksesPengguna: daftar(d.akses_fitur_pengguna).map(x => ({
      userId: teks(x.user_id),
      nama: teksOpsional(x.nama),
      email: teksOpsional(x.email),
      samaran: teks(x.samaran),
      internal: bool(x.internal),
      kategori: kunci(x.kategori, KATEGORI_AKSES),
      layar: teks(x.layar),
      jumlah: hitung(x.jumlah),
      pertamaPada: teks(x.pertama_pada),
      terakhirPada: teks(x.terakhir_pada),
    })).filter(x => x.userId && x.layar),
    usahaDaftar: daftar(d.usaha_daftar).map(u => ({
      workspaceId: teks(u.workspace_id),
      wsName: teks(u.ws_name),
      ownerId: teks(u.owner_id),
      nama: teksOpsional(u.nama),
      email: teksOpsional(u.email),
      samaran: teks(u.samaran),
      internal: bool(u.internal),
      dibuatPada: teks(u.dibuat_pada),
      jmlTx: hitung(u.jml_tx),
      jmlProduk: hitung(u.jml_produk),
      punyaGerai: bool(u.punya_gerai),
    })).filter(u => u.workspaceId),
    pendaftarHariIni: daftar(d.pendaftar_hari_ini).map(p => ({
      userId: teks(p.user_id),
      nama: teksOpsional(p.nama),
      email: teksOpsional(p.email),
      samaran: teks(p.samaran),
      internal: bool(p.internal),
      daftarPada: teks(p.daftar_pada),
      emailOk: bool(p.email_ok),
      waOk: bool(p.wa_ok),
      versi: teksOpsional(p.versi),
      asal: teksOpsional(p.asal),
      jmlTx: hitung(p.jml_tx),
      jmlRuang: hitung(p.jml_ruang),
    })).filter(p => p.userId),
  }
}

export type DetailGeraiMinat = ReturnType<typeof keDetailGeraiMinat>
