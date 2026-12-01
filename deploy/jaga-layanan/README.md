# Jaga Layanan

Pemantau uptime CoreAsia yang berjalan di Cloudflare Workers, di luar semua VPS.
Tiap 5 menit memeriksa daftar di `src/target.js`, dan tiap jam juga memeriksa umur
cadangan DB di bucket R2 `coreasia-backup`. Email lewat Resend ke `EMAIL_KE`
saat status berubah: mati setelah 2 putaran gagal beruntun, pulih setelah 2
putaran sehat beruntun (cadangan cukup sekali karena diperiksa per jam). Selama
masih mati ada pengingat tiap 6 jam.

Dibuat setelah 2-3 Okt 2026: deposit IDCloudHost habis, empat VPS mati sampai
25 jam (iat-obs hampir 11 hari) dan tidak ada yang memberi tahu, karena semua
pemantau lama ikut berjalan di server yang mati.

Beberapa hal yang sengaja dibuat begitu:

- Paling banyak 5 pemeriksaan berjalan bersamaan, batas waktu 8 detik dihitung
  setelah giliran didapat. Workers mengantre koneksi ke-7 dengan jam batas
  waktu yang sudah berjalan, jadi tanpa ini situs sehat ikut "mati" saat VPS
  IDCloudHost menggantung.
- Target yang naik-turun 4 kali dalam 2 jam dikirimi satu kabar "naik-turun
  berulang", lalu kabarnya ditahan sampai 2 jam tanpa perubahan, baru status
  terakhirnya dikirim sekali.
- Laporan harian tiap pagi (putaran pertama setelah 07.00 WIB) sekaligus tanda
  hidup. Laporan pertama, berjudul `[Jaga] Aktif: ...`, datang di putaran
  pertama setelah deploy, jadi sekalian membuktikan jalur email. Kalau suatu
  pagi tidak ada email dari Jaga, berarti Jaga sendiri yang bermasalah.
- Bila keadaan di KV tidak terbaca, Jaga tidak menulis apa pun dan langsung
  mengabarkan yang gagal. Galat internal (Resend, KV, R2) membuat putaran
  ditandai gagal di Cron Events.
- `HC_PING_URL` (opsional, belum dipasang): URL ping healthchecks.io atau
  sejenisnya. Tiap akhir putaran Jaga melakukan ping ke URL itu, atau
  `URL/fail` bila ada galat internal. Pasang lewat
  `npx wrangler secret put HC_PING_URL` supaya tidak terhapus saat deploy.

Alarm WhatsApp Sapa:

Target `sapa-whatsapp` membaca `GET /api/v1/health/whatsapp` di Sapa. Kalau putus,
emailnya berjudul `[PENTING]`, menyebut akibatnya untuk OTP CashFlow, dan
pengingatnya datang tiap jam, bukan tiap 6 jam.

Langkah di email dipilih dari field `reasons` yang dikirim Sapa, isinya
`{alasan: jumlah}` untuk sesi yang mestinya tersambung tapi tidak. Kalau ada
beberapa alasan, yang dipakai yang paling atas di daftar ini:

- `logged_out`: tautkan ulang dari HP.
- `replaced` (kode 440): ada penghubung lain yang memakai sesi WhatsApp Sapa yang
  sama, misalnya adaptor kedua atau salinan uji dari cadangan. Perangkat tertaut
  lain di HP tidak memicunya. Matikan penghubung itu, lalu tekan Sambungkan lagi di
  Sapa. Tidak perlu tautkan ulang dari HP.
- `version_rejected` (kode 405): jangan tautkan ulang, karena tidak menolong dan
  malah menghapus sesi. Sapa mencoba versi WhatsApp Web terbaru sendiri. Kalau
  lewat 30 menit belum pulih, periksa log adaptor dan pertimbangkan menaikkan versi
  pustaka WhatsApp di adaptor.
- `wrong_number`: tautkan ulang dari HP yang memakai nomor yang benar.
- `network`, `restart_required`, `connecting`, `reconnecting`: periksa server dan
  jaringan Sapa, jangan tautkan ulang dulu. Kalau lewat 1 jam belum pulih, lihat
  kode putus di log adaptor. Sapa memasukkan kode 411 dan 500 ke `network` juga,
  dan untuk keduanya tautkan ulang biasanya perlu.

Alasan lain, kunci yang tidak dikenal, atau adaptor lama tanpa `reasons` memakai
langkah umum (tautkan ulang), sama seperti sebelum 1 Des 2026. Keputusan sehat
atau mati tidak berubah, yang berubah hanya isi email. Alasannya juga tertulis di
baris rincian, misalnya `WhatsApp 0/1 tersambung, alasan versi WhatsApp Web
ditolak`, termasuk di pengingat tiap jam dan laporan harian. Teks rincian itu
disimpan di KV seperti dulu. Objek `sebab` yang dipakai memilih langkah ikut
disimpan, tapi hanya bersama teks alasan, yaitu saat MATI dan saat pengingat.
Jadi jumlah tulis tidak bertambah, dan kabar STABIL memakai langkah yang sejalan
dengan rinciannya. Kunci yang bukan huruf kecil dan garis bawah dibuang, dan
paling banyak 16 yang dibaca, supaya nomor atau id tidak ikut ke email maupun KV.
Teks langkahnya ada di `PENTING` dalam `src/target.js`.

Perawatan:

- Tambah/ubah target: edit `src/target.js`, `pnpm test`, lalu `./siapkan.sh`.
- Seri cadangan baru: tambahkan ke `CADANGAN` dengan `mulai` = hari pertama
  cadangan diharapkan ada, supaya tidak langsung berbunyi.
- Keadaan tersimpan di satu kunci KV `keadaan`, ditulis hanya saat berubah
  (batas tulis KV paket gratis 1.000/hari). Target yang dihapus dari daftar
  ikut dibuang dari keadaan pada putaran berikutnya.
- `src/index.js` adalah titik masuk Worker. Jangan mengekspor konstanta dari
  sana, karena workerd menolak ekspor bernama yang bukan fungsi.
- Uji email: `wrangler dev --test-scheduled` dengan `.dev.vars` berisi
  `RESEND_API_KEY=...` dan `UJI_EMAIL=1`, lalu buka `/__scheduled`.
