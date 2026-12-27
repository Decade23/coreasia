/**
 * Uji unit Analitik Monetisasi, Pendapatan, Profit Bersih, Corong Paywall,
 * Pelanggan Pro Aktif & Risiko Churn, Prospek Kuota, dan Notifikasi Admin.
 *
 * Seluruh data di berkas ini sintetis generik (bebas data produksi/PII).
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  formatPersen,
  keAnalitikMonetisasi,
  keLaporanPendapatan,
  keProRingkas,
  pillJenisPesanan,
  pillStatusPesanan,
  saringDanUrutPesanan,
  urutPelangganPro,
  urutPercobaanBatal,
  urutProspekKuota,
  type AnalitikMonetisasiDTO,
  type LaporanPendapatanDTO,
} from '../../adapters/cashflowPendapatan'
import {
  keAdminNotifDaftar,
  keHasilUjiPushAdmin,
  kunciStatusPush,
  pillStatusPush,
  tujuanNotifAdmin,
} from '../../adapters/cashflowNotif'
import { KAMUS_CASHFLOW } from '../../composables/cashflow/useCashflowI18n'
import { adaMigrasi, fungsiTerakhir, parameterFungsi } from './migrasi'

const AKAR = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..')
const baca = (rel: string) => readFileSync(join(AKAR, rel), 'utf8')

const UID_A = '00000000-0000-4000-8000-000000000001'
const UID_B = '00000000-0000-4000-8000-000000000002'

const LAPORAN_CONTOH: LaporanPendapatanDTO = {
  hari_ini: {
    tanggal: '2026-05-12',
    pro_jml: 1, pro_kotor: '35000', pro_bersih: '29750',
    ai_jml: 0, ai_kotor: 0, ai_bersih: 0,
    dukungan_jml: 0, dukungan_kotor: 0, dukungan_bersih: 0,
    total_jml: 1, total_kotor: 35000, total_fee: 5250, total_ppn_est: 3850,
    total_bersih: 29750, biaya_ai_idr: 1200, profit_bersih_idr: 28550,
  },
  kemarin: {
    tanggal: '2026-05-11',
    pro_jml: 0, pro_kotor: 0, pro_bersih: 0,
    ai_jml: 1, ai_kotor: 29000, ai_bersih: 24560,
    dukungan_jml: 1, dukungan_kotor: 20000, dukungan_bersih: 19860,
    total_jml: 2, total_kotor: 49000, total_fee: 4580, total_ppn_est: 0,
    total_bersih: 44420, biaya_ai_idr: 2500, profit_bersih_idr: 41920,
  },
  periode: {
    pro_jml: 2, pro_kotor: 70000, pro_bersih: 59500,
    ai_jml: 1, ai_kotor: 29000, ai_bersih: 24560,
    dukungan_jml: 1, dukungan_kotor: 20000, dukungan_bersih: 19860,
    total_jml: 4, total_kotor: 119000, total_fee: 15080, total_ppn_est: 7700,
    total_bersih: 103920, biaya_ai_idr: 8400, profit_bersih_idr: 95520,
  },
  sepanjang_waktu: {
    pro_jml: 4, pro_kotor: 140000, pro_bersih: 119000,
    ai_jml: 2, ai_kotor: 58000, ai_bersih: 49120,
    dukungan_jml: 1, dukungan_kotor: 20000, dukungan_bersih: 19860,
    total_jml: 7, total_kotor: 218000, total_fee: 30020, total_ppn_est: 15400,
    total_bersih: 187980, biaya_ai_idr: 15000, profit_bersih_idr: 172980,
  },
  pro_aktif: {
    berbayar_aktif: 2, bulanan: 2, triwulan: 0, tahunan: 0,
    pelopor: 1, admin_manual: 0, risiko_churn: 1,
    mrr_idr: 70000, arr_idr: 840000, bersih_bulanan_idr: 59500,
  },
  harian: [
    { tanggal: '2026-05-12', is_live: true, total_kotor: 35000, total_bersih: 29750, biaya_ai_idr: 1200, profit_bersih_idr: 28550 },
    { tanggal: '2026-05-11', is_live: false, total_kotor: 49000, total_bersih: 44420, biaya_ai_idr: 2500, profit_bersih_idr: 41920 },
  ],
  pesanan: [
    {
      id: 'pro:GPA.0000-0000-0000-00001',
      jenis: 'pro',
      jalur: 'play',
      kode_pesanan: 'GPA.0000-0000-0000-00001',
      paket: 'bulanan',
      offer_id: 'promo-uji',
      status: 'aktif',
      user_id: UID_A,
      email: 'pengguna-a@contoh.test',
      nama: 'Pengguna Uji A',
      samaran: 'U-000001',
      internal: false,
      uji: false,
      harga_jual_idr: 35000,
      ppn_est_idr: 3850,
      fee_platform_est_idr: 5250,
      bersih_idr: 29750,
      waktu: '2026-05-12T04:10:00Z',
      berakhir_pada: '2026-06-12T04:10:00Z',
      auto_renew: true,
      perpanjangan: false,
    },
    {
      id: 'ai:101',
      jenis: 'kredit_ai',
      jalur: 'qris',
      kode_pesanan: 'QRIS-0001',
      paket: '50 kredit',
      status: 'lunas',
      user_id: UID_B,
      email: 'pengguna-b@contoh.test',
      nama: 'Pengguna Uji B',
      samaran: 'U-000002',
      internal: false,
      uji: false,
      harga_jual_idr: 29000,
      ppn_est_idr: 0,
      fee_platform_est_idr: 4440,
      bersih_idr: 24560,
      waktu: '2026-05-11T10:00:00Z',
      auto_renew: false,
      perpanjangan: false,
    },
  ],
  meta: {
    hari: 30,
    tanggal_wib: '2026-05-12',
    tanggal_kemarin_wib: '2026-05-11',
    tanpa_internal: true,
    jumlah_uji_diabaikan: 3,
  },
}

const ANALITIK_CONTOH: AnalitikMonetisasiDTO = {
  ringkas_profit: {
    hari_ini: LAPORAN_CONTOH.hari_ini,
    kemarin: LAPORAN_CONTOH.kemarin,
    periode: LAPORAN_CONTOH.periode,
    sepanjang_waktu: LAPORAN_CONTOH.sepanjang_waktu,
    pro_aktif: LAPORAN_CONTOH.pro_aktif,
    biaya_ai: {
      periode: { gemini_idr: 4200, openai_idr: 3000, claude_idr: 500, admin_domi_idr: 700, total_idr: 8400 },
      sepanjang_waktu: { gemini_idr: 8000, openai_idr: 5000, claude_idr: 1000, admin_domi_idr: 1000, total_idr: 15000 },
    },
    margin_periode_persen: '91.9',
    margin_sepanjang_persen: 92.0,
  },
  corong_paywall: {
    pembuka_layar_orang: 25,
    pembuka_layar_total: 40,
    pro_buka_orang: 20,
    pro_buka_total: 32,
    harga_muat_orang: 18,
    paket_pilih_orang: 10,
    beli_ketuk_orang: 5,
    beli_aktif_orang: 2,
    beli_batal_orang: 2,
    beli_gagal_orang: 1,
    konversi_persen: 8.0,
    per_asal: [{ asal: 'batas_kuota', orang: 12, total: 19 }],
    per_paket: [{ paket: 'bulanan', orang: 7, total: 9 }],
    percobaan_batal: [
      {
        user_id: UID_B,
        samaran: 'U-000002',
        nama: 'Pengguna Uji B',
        email: 'pengguna-b@contoh.test',
        paket: 'bulanan',
        hasil: 'batal',
        asal_terakhir: 'batas_kuota',
        waktu: '2026-05-11T09:00:00Z',
        jumlah_tx_total: 48,
        sudah_pro_kini: false,
      },
    ],
  },
  pelanggan_pro: {
    ringkas: {
      berbayar_aktif: 2,
      auto_renew_aktif: 1,
      risiko_churn: 1,
      habis_periode: 0,
      pelopor: 1,
      admin_manual: 0,
    },
    aktif: [
      {
        user_id: UID_A,
        samaran: 'U-000001',
        nama: 'Pengguna Uji A',
        email: 'pengguna-a@contoh.test',
        status: 'aktif',
        sumber: 'play',
        base_plan_id: 'bulanan',
        harga_idr: 35000,
        bersih_idr: 29750,
        mulai_pada: '2026-05-01T00:00:00Z',
        berakhir_pada: '2026-06-01T00:00:00Z',
        sisa_hari: 20,
        auto_renew: true,
        risiko_churn: false,
        jumlah_tx_total: 65,
      },
      {
        user_id: UID_B,
        samaran: 'U-000002',
        nama: 'Pengguna Uji B',
        email: 'pengguna-b@contoh.test',
        status: 'batal',
        sumber: 'play',
        base_plan_id: 'triwulan',
        harga_idr: 89000,
        bersih_idr: 75650,
        mulai_pada: '2026-04-01T00:00:00Z',
        berakhir_pada: '2026-05-16T00:00:00Z',
        sisa_hari: 4,
        auto_renew: false,
        risiko_churn: true,
        batal_alasan: 'CANCEL_SURVEY_REASON_COST_RELATED',
        jumlah_tx_total: 12,
      },
    ],
    risiko_churn: [],
    alasan_batal: [{ alasan: 'CANCEL_SURVEY_REASON_COST_RELATED', jumlah: 1 }],
  },
  prospek_kuota: {
    batas_tx: 50,
    batas_jadwal: 3,
    batas_rencana: 2,
    periode_awal: '2026-04-01T00:00:00Z',
    periode_reset: '2026-07-01T00:00:00Z',
    total_mendekati: 2,
    total_mentok: 1,
    sudah_buka_pro: 1,
    daftar: [
      {
        user_id: UID_A,
        samaran: 'U-000001',
        nama: 'Pengguna Uji A',
        email: 'pengguna-a@contoh.test',
        tx_periode_ini: 50,
        persen_kuota: 100,
        jadwal_aktif: 2,
        rencana_aktif: 1,
        pernah_buka_pro: true,
        terakhir_buka_pro: '2026-05-10T01:00:00Z',
        terakhir_catat: '2026-05-12T02:00:00Z',
      },
      {
        user_id: UID_B,
        samaran: 'U-000002',
        nama: 'Pengguna Uji B',
        email: 'pengguna-b@contoh.test',
        tx_periode_ini: 38,
        persen_kuota: 76,
        jadwal_aktif: 1,
        rencana_aktif: 0,
        pernah_buka_pro: false,
        terakhir_catat: '2026-05-11T02:00:00Z',
      },
    ],
  },
  meta: {
    hari: 30,
    tanggal_wib: '2026-05-12',
    tanggal_kemarin_wib: '2026-05-11',
    tanpa_internal: true,
    terbuka_pii: true,
  },
}

describe('adapter cashflowPendapatan', () => {
  it('keLaporanPendapatan menormalkan bucket, seri harian terurut naik, dan daftar pesanan', () => {
    const lap = keLaporanPendapatan(LAPORAN_CONTOH)
    expect(lap.hariIni.proKotor).toBe(35000)
    expect(lap.hariIni.profitBersihIdr).toBe(28550)
    expect(lap.kemarin.totalKotor).toBe(49000)
    expect(lap.periode.totalBersih).toBe(103920)
    expect(lap.proAktif.mrrIdr).toBe(70000)
    expect(lap.harian.map(h => h.tanggal)).toEqual(['2026-05-11', '2026-05-12'])
    expect(lap.pesanan).toHaveLength(2)
    expect(lap.pesanan[0]!.kodePesanan).toBe('GPA.0000-0000-0000-00001')
    expect(lap.meta.jumlahUjiDiabaikan).toBe(3)
  })

  it('keAnalitikMonetisasi menormalkan biaya AI, corong paywall, pelanggan aktif, dan prospek kuota', () => {
    const mon = keAnalitikMonetisasi(ANALITIK_CONTOH)
    expect(mon.ringkasProfit.marginPeriodePersen).toBe(91.9)
    expect(mon.ringkasProfit.biayaAi.periode.geminiIdr).toBe(4200)
    expect(mon.ringkasProfit.biayaAi.periode.adminDomiIdr).toBe(700)
    expect(mon.corongPaywall.pembukaLayarOrang).toBe(25)
    expect(mon.corongPaywall.percobaanBatal[0]!.asalTerakhir).toBe('batas_kuota')
    expect(mon.pelangganPro.ringkas.risikoChurn).toBe(1)
    expect(mon.pelangganPro.aktif[1]!.risikoChurn).toBe(true)
    expect(mon.prospekKuota.totalMentok).toBe(1)
    expect(mon.prospekKuota.daftar[0]!.persenKuota).toBe(100)
  })

  it('keProRingkas membaca MRR dan konversi dengan aman', () => {
    const r = keProRingkas({
      pendapatan: { mrr_idr: '70000', arr_idr: 840000, bersih_bulanan_idr: 59500 },
      jumlah: { berbayar_aktif: 2, gratis_mendekati_batas: 5 },
      paket: { pelopor: 3, admin_manual: 1 },
      konversi: { persen_konversi: '33.3' },
    })
    expect(r).toEqual({
      mrrIdr: 70000,
      arrIdr: 840000,
      bersihBulananIdr: 59500,
      berbayarAktif: 2,
      pelopor: 3,
      adminManual: 1,
      gratisMendekatiBatas: 5,
      konversiPeloporPersen: 33.3,
    })
  })

  it('saringDanUrutPesanan menyaring jenis, cari kode/pembeli, dan mengurutkan teks/angka secara akurat', () => {
    const lap = keLaporanPendapatan(LAPORAN_CONTOH)
    const hanyaPro = saringDanUrutPesanan(lap.pesanan, { jenis: 'pro', cari: '', kolom: 'waktu', arah: 'desc' })
    expect(hanyaPro.map(p => p.kodePesanan)).toEqual(['GPA.0000-0000-0000-00001'])

    const cariQris = saringDanUrutPesanan(lap.pesanan, { jenis: 'semua', cari: 'qris-0001', kolom: 'waktu', arah: 'desc' })
    expect(cariQris.map(p => p.id)).toEqual(['ai:101'])

    const urutHargaNaik = saringDanUrutPesanan(lap.pesanan, { jenis: 'semua', cari: '', kolom: 'harga', arah: 'asc' })
    expect(urutHargaNaik.map(p => p.hargaJualIdr)).toEqual([29000, 35000])

    const urutPembeliTurun = saringDanUrutPesanan(lap.pesanan, { jenis: 'semua', cari: '', kolom: 'pembeli', arah: 'desc', bahasa: 'id' })
    expect(urutPembeliTurun.map(p => p.labelPembeli)).toEqual(['Pengguna Uji B', 'Pengguna Uji A'])
  })

  it('urutPelangganPro, urutPercobaanBatal, urutProspekKuota, dan formatter bekerja benar', () => {
    const mon = keAnalitikMonetisasi(ANALITIK_CONTOH)
    expect(urutPelangganPro(mon.pelangganPro.aktif, 'sisa_hari', 'asc').map(x => x.sisaHari)).toEqual([4, 20])
    expect(urutPelangganPro(mon.pelangganPro.aktif, 'harga', 'desc').map(x => x.hargaIdr)).toEqual([89000, 35000])
    expect(urutPercobaanBatal(mon.corongPaywall.percobaanBatal, 'tx', 'desc')).toHaveLength(1)
    expect(urutProspekKuota(mon.prospekKuota.daftar, 'persen', 'asc').map(x => x.persenKuota)).toEqual([76, 100])
    expect(formatPersen(91.94, 'id')).toBe('91,9%')
    expect(formatPersen(91.94, 'en')).toBe('91.9%')
    expect(formatPersen(null)).toBe('-')
    expect(pillStatusPesanan('aktif')).toBe('ca-pill-emerald')
    expect(pillStatusPesanan('batal')).toBe('ca-pill-danger')
    expect(pillJenisPesanan('pro')).toBe('ca-pill-emerald')
    expect(pillJenisPesanan('kredit_ai')).toBe('ca-pill-info')
  })
})

describe('adapter cashflowNotif', () => {
  it('menormalkan daftar notifikasi, status kirim, dan tujuan klik baris', () => {
    const n = keAdminNotifDaftar({
      perangkat_saya: 1,
      perangkat_total: 2,
      perangkat_fcm: 2,
      belum_dibaca: 3,
      dibaca_sampai: '2026-05-11T00:00:00Z',
      baris: [
        {
          id: '00000000-0000-4000-8000-000000000010',
          jenis: 'pro_beli',
          judul: 'Pelanggan Baru CashFlow Pro',
          isi: 'Pengguna Uji A aktif Bulanan',
          user_pembeli: UID_A,
          nominal_kotor_idr: 35000,
          nominal_bersih_idr: 29750,
          jumlah_perangkat: 2,
          push_status: 'terkirim',
          push_jalur: 'fcm_v1',
          push_http: 200,
          sudah_dibaca: false,
          dibuat_pada: '2026-05-12T04:10:00Z',
        },
        {
          id: '00000000-0000-4000-8000-000000000011',
          jenis: 'pro_batal',
          judul: 'Pembatalan Auto-Renew Pro',
          isi: 'Pengguna Uji B mematikan perpanjangan',
          user_pembeli: UID_B,
          push_status: 'gagal',
          push_jalur: 'fcm_v1',
          push_error: 'UNREGISTERED',
          sudah_dibaca: true,
          dibuat_pada: '2026-05-11T05:00:00Z',
        },
      ],
    })
    expect(n.belumDibaca).toBe(3)
    expect(n.perangkatFcm).toBe(2)
    expect(kunciStatusPush(n.baris[0]!.pushStatus, n.baris[0]!.pushJalur)).toBe('terkirimFcm')
    expect(pillStatusPush(n.baris[0]!.pushStatus)).toBe('ca-pill-emerald')
    expect(pillStatusPush(n.baris[1]!.pushStatus)).toBe('ca-pill-danger')
    expect(tujuanNotifAdmin(n.baris[0]!)).toBe('/console/cashflow/pendapatan')
    expect(tujuanNotifAdmin(n.baris[1]!)).toBe(`/console/cashflow/pengguna/${UID_B}`)
  })

  it('menormalkan hasil uji push', () => {
    const h = keHasilUjiPushAdmin({
      ok: true,
      push_status: 'terkirim',
      push_jalur: 'fcm_v1',
      push_http: 200,
      jumlah_perangkat: 2,
      berhasil: 2,
      gagal: 0,
    })
    expect(h).toMatchObject({ ok: true, pushStatus: 'terkirim', pushJalur: 'fcm_v1', berhasil: 2 })
  })
})

describe('penjaga kualitas UI, kamus, dan higiene repo publik (Pendapatan & Notifikasi)', () => {
  const ambil = (b: 'id' | 'en', jalur: string): unknown =>
    jalur.split('.').reduce<unknown>((a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined), KAMUS_CASHFLOW[b])
  const kumpul = (v: unknown): string[] => {
    if (typeof v === 'string') return [v]
    if (typeof v === 'function') return [String((v as (...a: unknown[]) => unknown)('1', '2', '3', '4', '5', '6'))]
    if (v && typeof v === 'object') return Object.values(v).flatMap(kumpul)
    return []
  }

  it('kamus pendapatan, notif, dan langganan.aktif bebas em-dash, titik koma, dan emoji', () => {
    for (const b of ['id', 'en'] as const) {
      const semua = [
        ...kumpul(ambil(b, 'pendapatan')),
        ...kumpul(ambil(b, 'notif')),
        ...kumpul(ambil(b, 'langganan.aktif')),
        ...kumpul(ambil(b, 'ringkasan.monetisasi')),
      ]
      expect(semua.length).toBeGreaterThan(80)
      expect(semua.filter(t => /[—–;]|\p{Extended_Pictographic}/u.test(t)), b).toEqual([])
    }
  })

  it('halaman pendapatan dan komponen langganan aktif memakai semantic table + .table-wrapper + container query + aria-sort, tanpa v-html atau warna mentah', () => {
    const berkas = [
      'pages/console/cashflow/pendapatan.vue',
      'components/cashflow/CashflowLanggananAktif.vue',
      'components/cashflow/CashflowPendapatanGrafik.vue',
      'components/cashflow/CashflowNotifPopover.vue',
    ]
    for (const f of berkas) {
      const isi = baca(f)
      expect(isi, f).not.toMatch(/v-html|innerHTML|animate-spin|\/Users\/|@gmail\.|@coreasia\.id/)
      expect(isi, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|bg-white|text-black|bg-black|text-white|(?:bg|text|border)-(?:gray|slate|zinc|red|green|blue|amber|emerald|sky|rose)-\d/)
    }
    for (const f of ['pages/console/cashflow/pendapatan.vue', 'components/cashflow/CashflowLanggananAktif.vue']) {
      const isi = baca(f)
      expect(isi, f).toContain('class="table-wrapper')
      expect(isi, f).toContain('role="region"')
      expect(isi, f).toContain('@container (width < 640px)')
      expect(isi, f).toContain(':aria-sort=')
    }
  })

  const adaRpcBaru = adaMigrasi && (() => { try { fungsiTerakhir('admin_analitik_monetisasi'); return true } catch { return false } })()
  it.skipIf(!adaRpcBaru)('parameter RPC pendapatan, monetisasi, pro_ringkas, dan notif persis dengan migrasi SQL', () => {
    expect(parameterFungsi('admin_laporan_pendapatan').map(p => p.nama)).toEqual(['p_hari', 'p_tanpa_internal', 'p_terbuka'])
    expect(parameterFungsi('admin_analitik_monetisasi').map(p => p.nama)).toEqual(['p_hari', 'p_tanpa_internal', 'p_terbuka'])
    expect(parameterFungsi('admin_pro_ringkas').map(p => p.nama)).toEqual([])
    expect(parameterFungsi('admin_notif_daftar').map(p => p.nama)).toEqual(['p_batas'])
    expect(parameterFungsi('admin_notif_tandai_baca').map(p => p.nama)).toEqual(['p_sampai'])
  })
})
