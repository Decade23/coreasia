// Daftar yang dijaga. `harap` berupa kode HTTP persis, atau 'bukan5xx' untuk
// endpoint yang memang tidak punya halaman (cukup terbukti origin menjawab).
// `isi` opsional: potongan teks yang wajib ada di badan respons.
// `penyedia` dipakai untuk petunjuk di email saat beberapa server mati bersamaan.
// `rahasia` opsional: nama secret Worker yang dikirim sebagai `Authorization: Bearer`.
export const TARGET = [
  { id: 'leadku-web', nama: 'LeadKu (halaman)', url: 'https://leadku.coreasia.id/', harap: 200, penyedia: 'idcloudhost' },
  { id: 'leadku-bff', nama: 'LeadKu (login/BFF + gateway)', url: 'https://leadku.coreasia.id/bff/health', harap: 200, isi: '"status":"ok"', penyedia: 'idcloudhost' },
  { id: 'coreasia-api', nama: 'api.coreasia.id (lisensi CAD + console)', url: 'https://api.coreasia.id/readyz', harap: 200, isi: '"status":"ok"', penyedia: 'idcloudhost' },
  { id: 'pantau', nama: 'Pantau', url: 'https://pantau.coreasia.id/api/health', harap: 200, isi: 'healthy', penyedia: 'idcloudhost' },
  { id: 'tools-api', nama: 'API ebook (api.tools.coreasia.id)', url: 'https://api.tools.coreasia.id/readyz', harap: 200, penyedia: 'idcloudhost' },
  { id: 'tools-pay', nama: 'Webhook pembayaran (pay.coreasia.id)', url: 'https://pay.coreasia.id/', harap: 'bukan5xx', penyedia: 'idcloudhost' },
  { id: 'grafana', nama: 'Grafana', url: 'https://grafana.coreasia.id/api/health', harap: 200, penyedia: 'idcloudhost' },
  { id: 'otlp', nama: 'Penerima telemetri (otlp.coreasia.id)', url: 'https://otlp.coreasia.id/', harap: 'bukan5xx', penyedia: 'idcloudhost' },
  { id: 'primesotech-web', nama: 'primesotech.id', url: 'https://primesotech.id/', harap: 200, penyedia: 'idcloudhost' },
  { id: 'primesotech-api', nama: 'API primesotech', url: 'https://api.primesotech.id/health', harap: 200, isi: '"connected"', penyedia: 'idcloudhost' },
  { id: 'coreasia-landing', nama: 'coreasia.id', url: 'https://coreasia.id/', harap: 200, penyedia: 'vercel' },
  { id: 'afra-web', nama: 'afratraining.com', url: 'https://afratraining.com/', harap: 200 },
  { id: 'afra-api', nama: 'API Afra Training', url: 'https://api.afratraining.com/health', harap: 200, isi: '"connected"' },
  { id: 'garasiasia', nama: 'garasiasia.com', url: 'https://garasiasia.com/', harap: 200, penyedia: 'vercel' },
  // Sapa di VPS primesotech. Status WhatsApp hanya ok bila semua nomor tertaut yang
  // diharapkan tersambung (logout, diganti perangkat lain, atau putus >10 menit = MATI).
  { id: 'sapa-web', nama: 'Sapa (sapa.coreasia.id)', url: 'https://sapa.coreasia.id/login', harap: 200, penyedia: 'idcloudhost' },
  { id: 'sapa-whatsapp', nama: 'Sapa: koneksi WhatsApp 3395', url: 'https://sapa.coreasia.id/api/v1/health/whatsapp', harap: 200, jsonCek: 'sapaWhatsapp', rahasia: 'SAPA_MONITOR_TOKEN' },
  // Peringatan dini sebelum cadangan Sapa menolak jalan (butuh sisa 2 GiB).
  { id: 'sapa-disk', nama: 'Sapa: sisa disk server', url: 'https://sapa.coreasia.id/api/v1/health/whatsapp', harap: 200, jsonCek: 'sapaDisk', rahasia: 'SAPA_MONITOR_TOKEN' },
]

// Cadangan DB di bucket coreasia-backup. Dianggap basi bila objek terbaru
// lebih tua dari `maksJam`. `mulai`: sebelum tanggal ini seri belum diperiksa
// (dipakai saat seri baru dipasang supaya tidak langsung berbunyi).
// Target yang putusnya langsung terasa pengguna. Judul emailnya memakai [PENTING],
// isinya menyebut akibat dan langkah perbaikan, dan pengingatnya lebih sering.
export const PENTING = {
  'sapa-whatsapp': {
    judul: 'OTP CashFlow tidak jalan, WhatsApp Sapa putus',
    dampak: 'Selama putus, pengguna baru CashFlow mendaftar tanpa OTP WhatsApp, dan pesan ke nomor 3395 tidak masuk ke Sapa.',
    langkah: 'Yang perlu dilakukan: buka https://sapa.coreasia.id, lalu tautkan ulang WhatsApp dari HP nomor 3395.',
    // Langkah menurut alasan putus yang dilaporkan Sapa (field `reasons`). Baris dibaca
    // dari atas, yang pertama cocok dipakai, jadi urutannya juga prioritas bila ada
    // beberapa alasan. Alasan lain atau tanpa alasan memakai `langkah` di atas.
    // 1 Des 2026: kode 405 (versi ditolak) ikut disuruh tautkan ulang, padahal itu
    // tidak menolong dan malah menghapus sesi yang masih sah.
    langkahSebab: [
      { sebab: ['logged_out'], langkah: 'Yang perlu dilakukan: buka https://sapa.coreasia.id, lalu tautkan ulang WhatsApp dari HP nomor 3395.' },
      {
        // Kode 440 datang dari koneksi lain yang memakai kredensial perangkat Sapa yang
        // sama. Perangkat tertaut lain di HP tidak memicunya. Sapa lalu tidak menyambung
        // sendiri sampai operator menekan Sambungkan lagi.
        sebab: ['replaced'],
        langkah: 'Ada penghubung lain yang memakai sesi WhatsApp Sapa yang sama, misalnya adaptor kedua di server atau salinan uji dari cadangan. Sapa berhenti supaya keduanya tidak saling menendang, dan tidak menyambung sendiri. Yang perlu dilakukan: matikan penghubung yang lain, lalu tekan Sambungkan lagi di https://sapa.coreasia.id. Tidak perlu tautkan ulang dari HP.',
      },
      {
        sebab: ['version_rejected'],
        langkah: 'WhatsApp menolak versi WhatsApp Web yang dipakai Sapa (kode 405). Jangan tautkan ulang, karena tidak menolong dan malah menghapus sesi yang masih sah. Sapa mencoba versi terbaru sendiri. Kalau lewat 30 menit belum pulih, periksa log adaptor WhatsApp di server Sapa dan pertimbangkan menaikkan versi pustaka WhatsApp di adaptor.',
      },
      {
        sebab: ['wrong_number'],
        langkah: 'WhatsApp yang menautkan ke Sapa bukan nomor 3395. Yang perlu dilakukan: buka https://sapa.coreasia.id, lalu tautkan ulang dari HP yang memakai nomor 3395.',
      },
      {
        // Sapa memasukkan semua kode putus lain ke `network`, termasuk 411 dan 500.
        // Untuk dua kode itu tautkan ulang justru perbaikannya, jadi larangannya diberi batas waktu.
        sebab: ['network', 'restart_required', 'connecting', 'reconnecting'],
        langkah: 'Sapa sedang mencoba menyambung ulang ke WhatsApp. Yang perlu dilakukan: periksa server Sapa dan jaringannya, dan jangan tautkan ulang dulu. Kalau lewat 1 jam belum pulih padahal server dan jaringan sehat, lihat kode putus di log adaptor WhatsApp. Kode 411 atau 500 yang berulang biasanya perlu tautkan ulang dari HP nomor 3395 lewat https://sapa.coreasia.id.',
      },
    ],
    ingatkanMs: 60 * 60 * 1000,
  },
}

export const CADANGAN = [
  { id: 'cadangan-cad', nama: 'Cadangan DB lisensi CAD', prefix: 'coreasia-cad/coreasia-cad-db-', maksJam: 27 },
  { id: 'cadangan-pantau', nama: 'Cadangan DB Pantau', prefix: 'coreasia-cad/pantau-db-', maksJam: 27 },
  { id: 'cadangan-primesotech', nama: 'Cadangan DB primesotech', prefix: 'primesotech/primesotech-prod-db-', maksJam: 27 },
  { id: 'cadangan-leadku', nama: 'Cadangan DB LeadKu', prefix: 'leadku/leadku-postgres-', maksJam: 27, mulai: '2026-10-06T00:00:00Z' },
  // Supabase CashFlow, dibuat di VPS coreasia-cad (coreasia-cadangan-supabase@cashflow.timer, 03:15 WIB).
  { id: 'cadangan-cashflow', nama: 'Cadangan DB CashFlow (Supabase)', prefix: 'cashflow/cashflow-supabase-', maksJam: 27, mulai: '2026-10-13T00:00:00Z' },
  // Sapa: cadangan tiap 10 menit; endpoint WhatsApp memeriksa umur setiap putaran.
  { id: 'cadangan-sapa', nama: 'Cadangan Sapa (DB + sesi WhatsApp)', prefix: 'sapa/primesotech/', tiapPutaran: true, maksJam: 0.25, mulai: '2026-10-30T00:00:00Z' },
  // Seri harian yang ditambahkan 25 Nov 2026 supaya kegagalannya ikut terlihat.
  { id: 'cadangan-kreatif', nama: 'Cadangan CoreAsia Kreatif', prefix: 'coreasia-kreatif/kreatif-', maksJam: 27, mulai: '2026-11-25T08:00:00Z' },
  { id: 'cadangan-assets-staging', nama: 'Cadangan assets staging', prefix: 'coreasia-assets-staging/assets-staging-', maksJam: 27, mulai: '2026-11-25T08:00:00Z' },
  { id: 'cadangan-feeds', nama: 'Cadangan DB Feeds', prefix: 'feeds/feeds-db-', maksJam: 27, mulai: '2026-11-25T08:00:00Z' },
  { id: 'cadangan-primak3', nama: 'Cadangan primak3 (DB + berkas)', prefix: 'primak3/primak3-db-', maksJam: 27, mulai: '2026-11-25T08:00:00Z' },
]
