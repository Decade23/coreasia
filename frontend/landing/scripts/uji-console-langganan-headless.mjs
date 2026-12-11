// Uji tampilan halaman Langganan Pro (pages/console/cashflow/langganan.vue)
// dengan data sintetis. Lima keadaan server:
//   - isi: rekap per alasan (termasuk kode Google yang belum dikenal), rekap
//     per jenis, dan daftar pembatalan dengan tulisan survei panjang, emoji,
//     tautan panjang tanpa spasi, dan teks berbentuk tag HTML; ada halaman
//     kedua lewat "Muat lebih banyak";
//   - kosong: belum ada pembatalan;
//   - izin: sesi tanpa cashflow:pii (42501 izin-kurang);
//   - belum-aktif: RPC belum ada di server (PGRST202);
//   - galat: server gagal dengan galat lain.
// Setiap tindakan (buka, muat lebih banyak, ganti rentang, Periksa lagi) harus
// tepat satu panggilan RPC, karena setiap panggilan menulis audit di server.
// Terang dan gelap, lebar 1440 dan 390. Juga: argumen RPC (p_hari, p_batas,
// p_sebelum), ganti rentang lewat pil, muat lebih banyak memakai `lanjut`,
// tanpa muat berkala, kode alasan dan jalur kamus tidak tampil mentah, tulisan
// survei tampil sebagai teks polos. Chrome headless lewat CDP, tanpa jendela.
//
// Jalankan server lokal TANPA .env (tidak ada kunci sungguhan):
//   NUXT_PUBLIC_CASHFLOW_SUPABASE_URL=http://127.0.0.1:4470 \
//   NUXT_PUBLIC_CASHFLOW_SUPABASE_ANON_KEY=anon-sintetis \
//   npx nuxi dev --port 4471 --host 127.0.0.1
// lalu:
//   PLAYWRIGHT_CORE_PATH=<playwright-core/index.mjs> CF_QA_ARTIFACTS=<folder> \
//   CF_QA_APP=http://127.0.0.1:4471 CF_QA_SUPABASE=http://127.0.0.1:4470 \
//   node scripts/uji-console-langganan-headless.mjs
// CF_QA_AWALAN memberi awalan nama tangkapan layar (bawaan "console-langganan").
// CF_QA_TMP boleh menunjuk folder profil Chrome sementara (bawaan tmpdir).
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:net'
import { tmpdir, homedir } from 'node:os'
import { join } from 'node:path'

const pwPath = process.env.PLAYWRIGHT_CORE_PATH
const { chromium } = await (pwPath ? import(pathToFileURL(pwPath).href) : import('playwright-core'))
const output = process.env.CF_QA_ARTIFACTS || join(homedir(), 'Codex', 'artifact', 'coreasia')
const AWALAN = process.env.CF_QA_AWALAN || 'console-langganan'
const APP = process.env.CF_QA_APP || 'http://127.0.0.1:4471'
const SUPABASE = process.env.CF_QA_SUPABASE || 'http://127.0.0.1:4470'
const PORT_BOLEH = [new URL(APP).port, new URL(SUPABASE).port]
const RPC = 'admin_pro_batal_daftar'
await mkdir(output, { recursive: true })
const portServer = createServer()
await new Promise(r => portServer.listen(0, '127.0.0.1', r))
const cdpPort = portServer.address().port
await new Promise(r => portServer.close(r))
const dir = await mkdtemp(join(process.env.CF_QA_TMP || tmpdir(), 'cf-langganan-'))
const chrome = spawn(process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', `--user-data-dir=${dir}`, `--remote-debugging-port=${cdpPort}`, '--no-first-run', '--no-default-browser-check',
  '--window-size=1440,900', 'about:blank',
], { stdio: 'ignore' })
// Pengaman: apa pun yang macet, Chrome uji tetap mati.
const pengaman = setTimeout(() => { try { chrome.kill() } catch { /* sudah mati */ } process.exit(3) }, Number(process.env.CF_QA_BATAS_MS || 240_000))

// ── Data sintetis (karangan). Waktu relatif terhadap jam mesin, karena
//    halaman menghitung "masih berhak" dari jam peramban. ──────────────────
const KINI = Date.now()
const jam = (n) => new Date(KINI + n * 3_600_000).toISOString().replace('Z', '+00:00')
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
/* Id pengguna karangan dengan awalan berbeda, supaya samaran tiap baris berbeda. */
const uid = n => `${(0x3a7c10 + n * 0x1f3b).toString(16).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`
const samaran = n => `U-${uid(n).replace(/-/g, '').slice(0, 6).toUpperCase()}`
const PANJANG = `Aplikasinya bagus, tapi bulan ini pemasukan warung lagi sepi jadi saya hemat dulu. Nanti kalau ramai lagi saya langganan lagi. ${'Catatan stok dan utang pelanggan sudah sangat membantu. '.repeat(6)}Terima kasih 🙏`.slice(0, 480)
/* Tautan atau kata sangat panjang tanpa spasi: tidak boleh melebarkan kolom Alasan sampai kolom Status terdorong keluar. */
const TANPA_SPASI = `https://contoh.invalid/${'a'.repeat(280)}`
const baris = (n, isi) => ({
  user_id: uid(100 + n), samaran: samaran(100 + n), base_plan_id: 'bulanan', jenis: 'pengguna',
  alasan: null, alasan_teks: null, batal_pada: null, terlihat_pada: jam(-n * 20), berakhir_pada: jam(24 * 12 - n),
  status: 'batal', auto_renew: false, ...isi,
})
const HALAMAN_1 = [
  baris(1, { alasan: 'CANCEL_SURVEY_REASON_OTHERS', alasan_teks: PANJANG, batal_pada: jam(-21) }),
  baris(2, { alasan: 'CANCEL_SURVEY_REASON_COST_RELATED', batal_pada: jam(-41), base_plan_id: 'triwulan' }),
  baris(3, { alasan: 'CANCEL_SURVEY_REASON_OTHERS', alasan_teks: '<b>tebal</b> <script>alert(1)</script> & "kutip"', batal_pada: jam(-61) }),
  baris(4, { alasan: 'CANCEL_SURVEY_REASON_PRICE_SURPRISE', batal_pada: jam(-81), base_plan_id: 'tahunan' }),
  baris(5, { jenis: 'sistem', berakhir_pada: jam(-30), status: 'habis' }),
  baris(6, { alasan: 'CANCEL_SURVEY_REASON_NOT_ENOUGH_USAGE', alasan_teks: TANPA_SPASI, batal_pada: jam(-121), status: 'aktif', auto_renew: true }),
]
const HALAMAN_2 = [
  baris(7, { alasan: 'CANCEL_SURVEY_REASON_TECHNICAL_ISSUES', batal_pada: jam(-400), berakhir_pada: jam(-100), status: 'habis' }),
  baris(8, { jenis: 'developer', berakhir_pada: jam(-200), status: 'habis' }),
  baris(9, { batal_pada: jam(-430), berakhir_pada: jam(24 * 3) }),
]
/* Sesuai kontrak: per_alasan hanya menghitung pembatalan oleh pengguna (jumlahnya = per_jenis.pengguna),
   tanpa_survei selalu ada, user_id selalu terisi, auto_renew selalu boolean. */
const REKAP = {
  total: 9,
  per_jenis: { pengguna: 7, sistem: 1, developer: 1 },
  per_alasan: {
    CANCEL_SURVEY_REASON_OTHERS: 2, CANCEL_SURVEY_REASON_COST_RELATED: 1, CANCEL_SURVEY_REASON_NOT_ENOUGH_USAGE: 1,
    CANCEL_SURVEY_REASON_TECHNICAL_ISSUES: 1, CANCEL_SURVEY_REASON_PRICE_SURPRISE: 1, tanpa_survei: 1,
  },
  masih_berhak: 5,
  dipulihkan: 1,
}
const LANJUT = HALAMAN_1.at(-1).terlihat_pada
const REKAP_NOL = { total: 0, per_jenis: { pengguna: 0, sistem: 0, developer: 0 }, per_alasan: { tanpa_survei: 0 }, masih_berhak: 0, dipulihkan: 0 }
const JAWAB = {
  isi: p => (p.p_sebelum ? { rekap: REKAP, baris: HALAMAN_2, lanjut: null } : { rekap: REKAP, baris: HALAMAN_1, lanjut: LANJUT }),
  kosong: () => ({ rekap: REKAP_NOL, baris: [], lanjut: null }),
  izin: () => ({ status: 403, json: { code: '42501', details: null, hint: 'izin-kurang', message: 'Butuh izin cashflow:pii.' } }),
  'belum-aktif': () => ({ status: 404, json: { code: 'PGRST202', details: null, hint: null, message: `Could not find the function public.${RPC}(p_batas, p_hari, p_sebelum) in the schema cache` } }),
  galat: () => ({ status: 500, json: { code: 'XX000', details: null, hint: null, message: 'galat sintetis' } }),
}
const PENANDA = {
  isi: 'langganan-ringkas', kosong: 'langganan-kosong', izin: 'izin-kurang', 'belum-aktif': 'langganan-belum-aktif', galat: 'langganan-galat',
}
const TEKS = {
  isi: ['Dibatalkan', 'Masih berhak', 'Aktif lagi', 'Alasan dari survei Google', 'Soal biaya', 'Alasan lain (kode baru)', 'Tidak mengisi survei', 'Dari 7 pembatalan oleh pengguna sendiri', 'Tidak ada survei', 'Siapa yang membatalkan', 'Masih bisa dipakai sampai', 'Muat lebih banyak', 'Bulanan', '3 bulan'],
  kosong: ['Belum ada pembatalan', 'Belum ada langganan Pro yang dibatalkan di rentang ini.'],
  izin: ['Isi survei pembatalan termasuk data pribadi'],
  'belum-aktif': ['Belum tersedia di server', 'Periksa lagi'],
  galat: ['Daftar ini belum bisa diambil', 'Coba lagi'],
}
/** Kode server dan jalur kamus yang tidak boleh terbaca di layar. */
const MENTAH = /CANCEL_SURVEY_REASON|\btanpa_survei\b|\bkode_baru\b|\bPGRST\d|langganan\.\w|undefined|\bNaN\b|\[object/

let browser
const hasil = {}
try {
  for (let i = 0; i < 100; i++) { try { const r = await fetch(`http://127.0.0.1:${cdpPort}/json/version`); if (r.ok) break } catch { /* Chrome belum siap. */ } await new Promise(r => setTimeout(r, 100)) }
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${cdpPort}`)
  const ctx = browser.contexts()[0]
  const page = ctx.pages()[0]
  const jwt = ['eyJhbGciOiJub25lIn0', Buffer.from(JSON.stringify({ sub: uuid(1), role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'), 'test'].join('.')
  const session = { access_token: jwt, refresh_token: 'test-refresh', expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: 'bearer', user: { id: uuid(1), aud: 'authenticated', role: 'authenticated', email: 'admin@contoh.invalid' } }
  const izin = ['cashflow:view', 'cashflow:pii', 'cashflow:investigasi', 'cashflow:tindak', 'cashflow:ekspor']
  await ctx.addInitScript(({ session, izin }) => {
    if (location.protocol !== 'http:') return
    sessionStorage.setItem('cf-console-sesi', JSON.stringify(session))
    sessionStorage.setItem('cf_izin', JSON.stringify(izin))
    addEventListener('DOMContentLoaded', () => {
      const gaya = document.createElement('style')
      gaya.textContent = '[id^="nuxt-devtools"]{display:none!important}'
      document.head.append(gaya)
    })
  }, { session, izin })
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url())
    return u.hostname === '127.0.0.1' && PORT_BOLEH.includes(u.port) ? route.continue() : route.abort()
  })
  await page.route('**/api/gw/**', r => r.fulfill({ status: 404, json: { error: 'gateway sintetis' } }))
  await page.route('**/api/gw/admin/auth/me', r => r.fulfill({ json: { data: { id: 'admin-test', email: 'admin@contoh.invalid', full_name: 'Admin Contoh', role: 'super_admin', is_active: true, mfa: true, mfa_at: new Date().toISOString(), totp_enabled_at: '2026-01-01T00:00:00Z' } } }))

  let keadaan = 'isi'
  const seen = []
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const cors = { 'access-control-allow-origin': '*' }
  await page.route(`${SUPABASE}/**`, async (r) => {
    const req = r.request()
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' } })
    const name = new URL(req.url()).pathname.split('/').pop()
    const p = req.postDataJSON() || {}
    if (name !== RPC) return r.fulfill({ json: {}, headers: cors })
    seen.push({ ...p, keadaan, t: Date.now() })
    const isi = JAWAB[keadaan](p)
    if (isi.status) return r.fulfill({ status: isi.status, headers: cors, json: isi.json })
    return r.fulfill({ json: isi, headers: cors })
  })

  const tema = async (t) => {
    await ctx.clearCookies()
    await ctx.addCookies([{ name: 'coreasia-theme', value: t, domain: '127.0.0.1', path: '/' }])
  }
  const lebar = async (w) => { await page.setViewportSize({ width: w, height: w > 500 ? 900 : 844 }); await page.waitForTimeout(250) }
  const meluber = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  /** Lebar isi dan lebar wadah gulir tabel. Tabel boleh menggulir di layar sempit, tidak di 1440. */
  const lebarTabel = () => page.evaluate(() => {
    const g = document.querySelector('[data-uji="langganan-tabel"]')?.closest('.cf-tabel-gulir')
    return g ? [g.scrollWidth, g.clientWidth] : null
  })
  const potret = async (nama) => {
    await page.evaluate(() => scrollTo(0, 0))
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(output, `${AWALAN}-${nama}.png`), fullPage: true })
  }
  const gagal = (pesan) => { throw new Error(pesan) }
  /* Setiap panggilan menulis satu baris audit di server, jadi satu tindakan admin harus tepat satu
     panggilan. Jeda 2 detik menangkap panggilan kedua yang datang belakangan. */
  const tepatSatu = async (sebelum, di) => {
    await page.waitForTimeout(2000)
    const baru = seen.slice(sebelum)
    if (baru.length !== 1) gagal(`${di}: ${baru.length} panggilan RPC, seharusnya 1 ${JSON.stringify(baru.map(s => [s.p_hari, s.p_sebelum]))}`)
  }
  const uji = id => page.locator(`[data-uji="${id}"]`)
  const buka = async (hari, penanda) => {
    await page.goto(`${APP}/console/cashflow/langganan${hari ? `?hari=${hari}` : ''}`, { waitUntil: 'domcontentloaded' })
    if (penanda === 'izin-kurang') await page.locator('[data-keadaan="terbatas"]').first().waitFor({ timeout: 60000 })
    else await uji(penanda).first().waitFor({ timeout: 60000 })
  }
  const tampil = async (teks, di) => {
    for (const t of teks) {
      const semua = await page.getByText(t, { exact: false }).all()
      let ada = false
      for (const l of semua) if (await l.isVisible()) { ada = true; break }
      if (!ada) gagal(`${di}: "${t}" tidak tampil`)
    }
  }
  const bersih = async (di, bolehAlert = false) => {
    const teks = await page.evaluate(() => document.querySelector('main')?.innerText ?? document.body.innerText)
    const m = teks.match(MENTAH)
    if (m) gagal(`${di}: kode mentah atau teks rusak terbaca: "${m[0]}"`)
    if (!bolehAlert && await page.getByRole('alert').count()) gagal(`${di}: ada galat merah`)
  }

  // 1. Lima keadaan, terang dan gelap, 1440 dan 390.
  for (const k of ['isi', 'kosong', 'izin', 'belum-aktif', 'galat']) {
    for (const t of ['terang', 'gelap']) {
      keadaan = k
      await tema(t === 'terang' ? 'light' : 'dark')
      await lebar(1440)
      await buka(null, PENANDA[k])
      await page.waitForTimeout(300)
      await tampil(TEKS[k], `${k} ${t} 1440`)
      await bersih(`${k} ${t} 1440`, k === 'galat')
      if (await meluber()) gagal(`${k} ${t}: meluber di 1440`)
      if (k === 'kosong' && await uji('langganan-per-alasan').count()) gagal(`${k} ${t}: rekap kosong tetap tampil`)
      if (k === 'isi') {
        if (!(await uji('langganan-tabel').isVisible())) gagal(`${k} ${t}: tabel tidak tampil di 1440`)
        // Tulisan survei: teks polos, tag tidak menjadi elemen.
        const tag = await page.evaluate(() => [...document.querySelectorAll('[data-uji="langganan-teks"]')].some(e => e.querySelector('b, script')))
        if (tag) gagal(`${k} ${t}: tulisan survei dirender sebagai HTML`)
        await tampil(['<b>tebal</b>', 'Terima kasih 🙏'], `${k} ${t} teks polos`)
        const lt = await lebarTabel()
        if (!lt || lt[0] > lt[1] + 1) gagal(`${k} ${t}: tabel lebih lebar dari wadahnya di 1440, kolom Status tergeser ${JSON.stringify(lt)}`)
      }
      await potret(`${k}-${t}-1440`)
      await lebar(390)
      if (await meluber()) gagal(`${k} ${t}: meluber di 390`)
      if (k === 'isi') {
        await uji('langganan-kartu').waitFor({ state: 'visible', timeout: 5000 }).catch(() => gagal(`${k} ${t}: kartu ponsel tidak tampil di 390`))
        if (await uji('langganan-tabel').isVisible()) gagal(`${k} ${t}: tabel tetap tampil di 390`)
        const lewat = await page.evaluate(() => [...document.querySelectorAll('[data-uji="langganan-kartu"] > li')]
          .some(li => li.getBoundingClientRect().right > document.documentElement.clientWidth + 1))
        if (lewat) gagal(`${k} ${t}: kartu melewati tepi di 390`)
      }
      await bersih(`${k} ${t} 390`, k === 'galat')
      await potret(`${k}-${t}-390`)
    }
  }
  hasil.limaKeadaan = 'lulus'

  // 2. Argumen RPC, muat lebih banyak memakai lanjut, ganti rentang lewat pil.
  keadaan = 'isi'
  await tema('light')
  await lebar(1440)
  seen.length = 0
  await buka(null, 'langganan-ringkas')
  await uji('langganan-tabel').waitFor()
  await tepatSatu(0, 'Buka halaman')
  const awal = seen.at(-1)
  if (awal?.p_hari !== 90 || awal?.p_batas !== 50 || awal?.p_sebelum !== null) gagal(`Argumen halaman pertama salah: ${JSON.stringify(awal)}`)
  let sebelum = seen.length
  await uji('langganan-muat-lagi').click()
  await page.getByText('9 pembatalan ditampilkan').waitFor({ timeout: 10000 })
  await tepatSatu(sebelum, 'Muat lebih banyak')
  const lagi = seen.at(-1)
  if (lagi?.p_sebelum !== LANJUT || lagi?.p_hari !== 90) gagal(`Muat lebih banyak tidak memakai lanjut: ${JSON.stringify(lagi)}`)
  await tampil(['Sudah semua.', 'Ada masalah teknis', 'CashFlow'], 'sesudah muat lagi')
  if (await uji('langganan-muat-lagi').count()) gagal('Tombol Muat lebih banyak masih ada sesudah habis')
  await bersih('sesudah muat lagi')
  await potret('isi-muat-lagi-terang-1440')
  sebelum = seen.length
  await page.locator('[role="group"] button[data-seg="365"]').click()
  await page.waitForURL(/hari=365/)
  await uji('langganan-tabel').waitFor()
  await tepatSatu(sebelum, 'Ganti rentang')
  if (seen.at(-1)?.p_hari !== 365 || seen.at(-1)?.p_sebelum !== null) gagal(`Ganti rentang: argumen salah ${JSON.stringify(seen.at(-1))}`)
  await tampil(['Dalam 365 hari terakhir'], 'rentang 365')
  hasil.argumenDanHalaman = 'lulus'

  // 3. Tautan pengguna menuju Pengguna 360 dengan id utuh.
  const href = await page.locator('[data-uji="langganan-tabel"] a').first().getAttribute('href')
  if (href !== `/console/cashflow/pengguna/${uid(101)}`) gagal(`Tautan pengguna salah: ${href}`)
  hasil.tautanPengguna = 'lulus'

  // 4. Tanpa muat berkala: 6 detik diam tidak memanggil server lagi.
  const jumlah = seen.length
  await page.waitForTimeout(6000)
  if (seen.length !== jumlah) gagal(`Halaman memanggil server sendiri (${seen.length - jumlah} kali) tanpa tindakan admin`)
  hasil.tanpaMuatBerkala = 'lulus'

  // 5. Belum aktif: Periksa lagi memanggil lagi, lalu isi tampil begitu RPC ada.
  keadaan = 'belum-aktif'
  sebelum = seen.length
  await buka(null, 'langganan-belum-aktif')
  await tepatSatu(sebelum, 'Buka saat belum aktif')
  keadaan = 'isi'
  sebelum = seen.length
  await uji('langganan-belum-aktif').locator('[data-uji="keadaan-ulang"]').click()
  await uji('langganan-ringkas').waitFor({ timeout: 10000 })
  await tepatSatu(sebelum, 'Periksa lagi')
  hasil.belumAktifLaluAktif = 'lulus'

  if (errors.length) gagal(`Galat browser: ${errors.join('; ')}`)
  console.log(JSON.stringify({ ...hasil, panggilan: seen.length, errors }))
} finally {
  clearTimeout(pengaman)
  if (browser) try { const s = await browser.newBrowserCDPSession(); await s.send('Browser.close') } catch { /* Chrome sudah tertutup. */ }
  chrome.kill()
  await rm(dir, { recursive: true, force: true }).catch(() => {})
}
