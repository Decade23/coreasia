# CoreAsia Download Manager (CAD / CADM) — Production Rollout & Failover Runbook

Dokumen ini menjadi panduan eksekusi produksi berurutan untuk perubahan Wave 1–3 CADM (Gateway Go, SQL Migrations, Landing & Console Nuxt, Webhook Gumroad/Mayar/Midtrans, Cloudflare R2/Redirect, dan Gate 2 Signing).

**Aturan Keras:** Urutan rilis selalu **Backup DB → SQL Migrations (`000022` & `000023`) → Gateway Go → External Webhooks/Env → Landing Vercel**. Jangan mengubah urutan ini.

---

## 1. Pre-Deploy Backup & Verifikasi Awal (VPS)

```bash
# 1. Backup penuh sebelum migrasi
docker exec coreasia-postgres pg_dump -U coreasia -d coreasia -Fc \
  > "/var/backups/coreasia/pre-cad-wave1-$(date -u +%Y%m%d-%H%M%S).dump"

# 2. Catat jumlah baris baseline sebelum backfill universal
docker exec coreasia-postgres psql -U coreasia -d coreasia -c "
  SELECT product, platform, device_limit, status, COUNT(*)
  FROM cad_licenses
  GROUP BY 1, 2, 3, 4
  ORDER BY 1, 2, 3, 4;
"
```

---

## 2. Jalankan SQL Migrations (`000022` & `000023`)

1. `000022_cad_universal_and_order_ref_idx.up.sql`:
   - Memperbarui seluruh baris `product = 'cad'` (termasuk pool Mayar yang belum terjual) ke `platform = 'universal'` dan `device_limit = 2` tanpa menyentuh baris `mounter`.
   - Membersihkan `cad_installations` yatim (`revoked = false` pada lisensi yang sudah `status = 'revoked'`).
   - Menambahkan partial index `idx_cad_licenses_order_ref` pada `cad_licenses(order_ref) WHERE order_ref IS NOT NULL`.
2. `000023_cad_download_stats.up.sql`:
   - Membuat tabel `cad_download_stats` untuk pencatatan harian unduhan dari Cloudflare GraphQL.

```bash
# Terapkan migrasi via runner migrasi gateway / psql
docker exec -i coreasia-postgres psql -v ON_ERROR_STOP=1 -U coreasia -d coreasia \
  < backend/gateway/migrations/000022_cad_universal_and_order_ref_idx.up.sql

docker exec -i coreasia-postgres psql -v ON_ERROR_STOP=1 -U coreasia -d coreasia \
  < backend/gateway/migrations/000023_cad_download_stats.up.sql

# Verifikasi pasca-migrasi: semua CAD harus universal/2, semua mounter tetap macos/1
docker exec coreasia-postgres psql -U coreasia -d coreasia -c "
  SELECT product, platform, device_limit, COUNT(*)
  FROM cad_licenses
  GROUP BY 1, 2, 3
  ORDER BY 1, 2, 3;
"
```

**Rollback SQL (bila perlu sebelum deploy gateway):**
```bash
docker exec -i coreasia-postgres psql -v ON_ERROR_STOP=1 -U coreasia -d coreasia \
  < backend/gateway/migrations/000023_cad_download_stats.down.sql
docker exec -i coreasia-postgres psql -v ON_ERROR_STOP=1 -U coreasia -d coreasia \
  < backend/gateway/migrations/000022_cad_universal_and_order_ref_idx.down.sql
```

---

## 3. Deploy Gateway Go & Aktivasi `MAYAR_VERIFY=true`

Pastikan variabel berikut terisi di `.env` produksi VPS (nilai rahasia tidak dicantumkan di sini):
- `GUMROAD_PING_TOKEN` (shared secret query `?token=`)
- `GUMROAD_SELLER_ID` (opsional, direkomendasikan aktif untuk verifikasi penjual sebelum branching)
- `MAYAR_WEBHOOK_TOKEN`
- `MAYAR_API_KEY`
- `MAYAR_VERIFY=true` (wajib aktif begitu `MAYAR_API_KEY` terisi; verifier kini otomatis retry 1× setelah 2 detik untuk lag read-replica Mayar dan mengembalikan 503 pada error sementara agar Mayar melakukan retry).
- `CAD_LICENSE_SIGNING_KEY` (dipakai untuk mint Gumroad, fallback pool-empty Mayar, dan Midtrans fallback)
- `MOUNTER_LICENSE_SIGNING_KEY` (keypair terpisah untuk CoreAsia Mounter)
- `CAD_MIDTRANS_NOTIFICATION_URL` (opsional — jika kosong, otomatis diturunkan ke `https://<host>/api/cad/purchase/midtrans` sehingga tidak pernah menimpa webhook SaaS onboarding)
- `RESEND_API_KEY` (mengirim email dual-platform macOS + Windows dengan `Reply-To: hello@coreasia.id`)

### Smoke Test Pasca-Deploy Gateway
```bash
# 1. Health endpoint
curl -fsS https://api.coreasia.id/api/health

# 2. Pastikan dormant Midtrans checkout menolak 503 bila belum diaktifkan (atau 400 bila aktif tapi payload kosong)
curl -i -X POST https://api.coreasia.id/api/cad/checkout/midtrans \
  -H "Content-Type: application/json" -d '{}'

# 3. Pastikan Gumroad webhook menolak token salah (401)
curl -i -X POST "https://api.coreasia.id/api/cad/purchase/gumroad?token=invalid" \
  -d "sale_id=smoke"

# 4. Pastikan event telemetry baru paywall_shown diterima (200)
curl -i -X POST https://api.coreasia.id/api/cad/telemetry \
  -H "Content-Type: application/json" \
  -d '{"install_id":"smoke-test-0001","event_type":"paywall_shown"}'

# 5. Cek log pasca-reload tanpa error fatal
docker logs --tail 60 coreasia-gateway
```

---

## 4. Daftarkan Gumroad Resource Subscriptions (Auto-Revoke Refund & Dispute)

Gumroad Settings Ping hanya mengirim event `sale`. Agar auto-revoke berjalan otomatis saat terjadi `refund`, `dispute`, atau `dispute_won`, daftarkan 3 Resource Subscription berikut menggunakan Gumroad Access Token (dari Gumroad Settings → Advanced → Applications):

```bash
export GUMROAD_ACCESS_TOKEN="<isi-dari-vault>"
export GUMROAD_PING_TOKEN="<isi-dari-env-gateway>"
POST_URL="https://api.coreasia.id/api/cad/purchase/gumroad?token=${GUMROAD_PING_TOKEN}"

for RESOURCE in refund dispute dispute_won; do
  curl -fsS -X PUT "https://api.gumroad.com/v2/resource_subscriptions" \
    --data-urlencode "access_token=${GUMROAD_ACCESS_TOKEN}" \
    --data-urlencode "resource_name=${RESOURCE}" \
    --data-urlencode "post_url=${POST_URL}"
  echo ""
done

# Verifikasi daftar subscription aktif
for RESOURCE in refund dispute dispute_won; do
  echo "=== ${RESOURCE} ==="
  curl -fsS "https://api.gumroad.com/v2/resource_subscriptions?access_token=${GUMROAD_ACCESS_TOKEN}&resource_name=${RESOURCE}"
  echo ""
done
```

---

## 5. Pembaruan Listing Gumroad (`getcadm.coreasia.id`)

Perbarui copy produk di Gumroad Dashboard (jangan menyebut nama engine internal, kompetitor, atau riwayat penolakan MoR; pastikan email dukungan `hello@coreasia.id`):

```text
CoreAsia Download Manager — Lifetime License (1 Mac + 1 Windows)

One-time payment. No subscription. Instant license delivery to your email.

What you get:
- 1 License = 1 Mac (Apple Silicon M1–M5, macOS 14+) AND 1 Windows PC (Windows 10/11 64-bit, Beta)
- Fast multi-connection downloads with automatic resume on interrupted connections
- Quality picker & MP3 audio extraction
- Persistent download queue & local history (everything stays on your machine)
- Companion browser extension for Chrome, Edge, and Firefox (100% local loopback communication — zero browsing data sent to our servers)
- Self-service device transfer (Settings -> License -> Deactivate)
- All v1.x updates included
- 14-day no-questions-asked money-back guarantee

Try it free for 3 days first at https://coreasia.id/products/downloader
Support & license recovery: hello@coreasia.id
FAQ: https://coreasia.id/downloader/faq
```

---

## 6. Deploy Landing & Console (Vercel)

Atur environment variables di Vercel Project (`coreasia-landing`) sebelum promote ke Production:
- `NUXT_PUBLIC_CAD_MAYAR_BUY_URL` = URL payment link Mayar (`https://...`) untuk harga peluncuran Indonesia (`Rp249.000`, 50 lisensi pertama). Kosongkan bila belum siap tayang — otomatis fallback ke `$29` Gumroad tanpa mengubah tampilan EN.
- `NUXT_PUBLIC_GTM_ID` = Container ID GTM (untuk menangkap event `cta_click` download & checkout).
- `NUXT_PUBLIC_CAD_MIDTRANS_ENABLED` = `false` (biarkan dormant sampai failover diperlukan).

### Verifikasi Pasca-Deploy Vercel
1. `https://coreasia.id/products/downloader` (ID): verifikasi 2 kartu pricing, tidak ada `1-Day Pass` / `$9.90`, tombol Mayar IDR muncul hanya jika `NUXT_PUBLIC_CAD_MAYAR_BUY_URL` terisi.
2. `https://coreasia.id/products/downloader?lang=en` (EN): verifikasi **0 kata** `Rp`, `IDR`, `Mayar`, `9.90`, `1-Day`; hanya menampilkan `$29` Gumroad.
3. `https://coreasia.id/downloader/faq` & `https://coreasia.id/downloader/changelog`: status HTTP 200, JSON-LD `FAQPage` & `SoftwareApplication` valid, masuk `sitemap.xml`.
4. `https://coreasia.id/downloader/checkout`: meta `noindex`, menampilkan mode standby menuju Gumroad saat dormant.
5. `/console/cad`: verifikasi kartu `Stok Pool Mayar`, grafik `Funnel App (30 hari)` & `Penjualan per Kanal / Ref`, kolom `Order / Ref`, dan modal konfirmasi Revoke.

---

## 7. Cloudflare Redirect & Cron Harvest Unduhan

### A. Redirect `cadm-firefox.xpi` ke AMO (WAJIB SEBELUM menghapus objek R2)
1. Di Cloudflare Dashboard → Zone `coreasia.id` → **Rules → Redirect Rules**, buat rule:
   - **When incoming requests match:** Hostname equals `assets.coreasia.id` AND URI Path equals `/cadm-firefox.xpi`
   - **Then:** Dynamic/Static Redirect `301` → `https://addons.mozilla.org/en-US/firefox/addon/coreasia-download-manager/` (verifikasi URL AMO final yang aktif).
2. Uji `curl -I https://assets.coreasia.id/cadm-firefox.xpi` harus mengembalikan `HTTP/2 301` ke `addons.mozilla.org`.
3. Baru setelah rule 301 terverifikasi aktif, hapus file lama `cadm-firefox.xpi` dari bucket R2.

### B. Cron Harvest Harian Statistik Unduhan Cloudflare GraphQL
Karena retensi GraphQL Cloudflare hanya ±8 hari, pasang cron harian di VPS memakai `deploy/cadangan/harvest-cad-downloads.sh`:
```bash
chmod +x /opt/coreasia/deploy/cadangan/harvest-cad-downloads.sh
# Uji dry-run dulu
CF_API_TOKEN="<token>" CF_ZONE_ID="<zone_id>" DRY_RUN=1 \
  /opt/coreasia/deploy/cadangan/harvest-cad-downloads.sh

# Jadwalkan di crontab root/deploy (01:30 UTC tiap hari)
30 1 * * * . /opt/coreasia/.env.cf && /opt/coreasia/deploy/cadangan/harvest-cad-downloads.sh >> /var/log/cad-harvest.log 2>&1
```

---

## 8. Runbook Failover Pembayaran (< 1 Jam Jika Gumroad Dibatasi)

Jika akun Gumroad mengalami pembatasan mendadak:
1. **Gateway VPS**: pastikan `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, dan `CAD_LICENSE_SIGNING_KEY` aktif di `.env` gateway. **JANGAN mengubah global Payment Notification URL di Midtrans Dashboard** karena URL global tersebut dipakai oleh SaaS onboarding (`/api/onboarding/webhook`). Checkout CAD otomatis mengirim header `X-Override-Notification: https://api.coreasia.id/api/cad/purchase/midtrans` per transaksi (atau mengikuti `CAD_MIDTRANS_NOTIFICATION_URL` bila di-set eksplisit), dan endpoint `/api/cad/purchase/midtrans` otomatis mengabaikan order non-`cad-` (`reg-*`) untuk isolasi lintas produk.
2. **Vercel Landing**: set `NUXT_PUBLIC_CAD_MIDTRANS_ENABLED=true` lalu redeploy landing (`< 3 menit`).
3. **Cloudflare Redirect**: arahkan `getcadm.coreasia.id/*` → `302 Temporary Redirect` ke `https://coreasia.id/downloader/checkout` (agar tombol `BUY_URL` di dalam aplikasi desktop v1.9.x yang sudah terpasang langsung mendarat di checkout aktif tanpa perlu rilis ulang aplikasi).
4. **Verifikasi**: lakukan 1 transaksi uji QRIS/VA → pastikan webhook `midtrans:cad-<uuid>` menerbitkan lisensi `universal/2`, mengirim email dual-platform, tidak mengganggu SaaS onboarding, dan refund uji mencabut lisensi secara otomatis.

---

## 9. Checklist Gate 2 (Syarat Wajib Sebelum Global Launch: Product Hunt / Show HN / r/macapps)

Jangan mulai peluncuran global Wave 3 sebelum seluruh syarat berikut tercentang hijau:
- [ ] **macOS Developer ID & Notarization** aktif (PT Inti Asia Teknologi DUNS → Apple Developer Organization → `notarytool` lulus, zero Gatekeeper warning) + Sparkle feed live di `https://assets.coreasia.id/cadm-appcast.xml`.
- [ ] **Windows Code Signing** (Azure Trusted Signing) aktif pada `CoreAsia-Download-Manager-Setup.exe` → baru ubah `DOWNLOADS.windowsBeta = false` di `utils/constants.ts`.
- [ ] **Auto-revoke Gumroad** (`refund`/`dispute`) & `MAYAR_VERIFY=true` sudah teruji di produksi.
- [ ] **Zero 404** pada seluruh tautan di `/products/downloader`, `/downloader/faq`, `/downloader/changelog`, `/downloader/recover`, `/downloader/privacy`, `/downloader/terms`, `/downloader/refund`, dan R2 assets.
- [ ] **Minimal 1 video demo produk** (16:9 untuk landing/PH + 9:16 untuk Shorts/Reels) dan **>= 3 testimoni nyata** dari pengguna soft-launch Indonesia.
- [ ] **Kepatuhan lokal**: status pendaftaran PSE Kominfo & pencatatan merek CoreAsia di DJKI terdokumentasi rapi.
