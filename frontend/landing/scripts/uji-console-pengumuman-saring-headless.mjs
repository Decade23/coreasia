// Uji tampilan dan kiriman kunci saring Pro, jatah catatan, dan Gerai
// (CashFlow 20261212090000) di halaman Pengumuman console:
//   - kartu rutin dukung yang sudah terbit membawa pro, jatah_habis, gerai
//     bernilai false. Ringkasan di daftar menyebutnya, bukan "saringan lain";
//   - Sunting lalu Simpan tanpa mengubah apa pun mengirim ketiga kunci itu
//     kembali persis (dulu terbuang);
//   - mengganti pilihan di panel saringan mengubah kiriman, "Semua" membuang
//     kuncinya;
//   - templat rutin: bawaan per topik tertulis di form dan berubah mengikuti
//     pilihan, daftar orang yang tidak punya isian di form tetap terkirim,
//     templat dengan saringan asing memperingatkan;
//   - daftar orang templat tertulis terang di Saring penerima. Tombol Lepas
//     membuangnya dari kiriman, Kembalikan memulihkannya;
//   - tidak ada kiriman dengan nilai bukan boolean untuk ketiga kunci.
// Tangkapan layar terang dan gelap, lebar 1440 dan 390, berawalan
// console-saring. Data sintetis (scripts/data-sintetis-console.mjs, ditambah
// di sini) lewat page.route, tanpa Supabase sungguhan. Chrome headless lewat
// CDP, tanpa jendela di layar.
//
// Jalankan server lokal TANPA .env (tidak ada kunci sungguhan):
//   NUXT_PUBLIC_CASHFLOW_SUPABASE_URL=http://127.0.0.1:4418 \
//   NUXT_PUBLIC_CASHFLOW_SUPABASE_ANON_KEY=anon-sintetis \
//   npx nuxi dev --port 4419 --host 127.0.0.1
// lalu:
//   PLAYWRIGHT_CORE_PATH=<playwright-core/index.mjs> CF_QA_ARTIFACTS=<folder> \
//   node scripts/uji-console-pengumuman-saring-headless.mjs
// CF_QA_APP dan CF_QA_SUPABASE mengganti alamat bawaan di atas. CF_QA_AWALAN
// mengganti awalan nama tangkapan layar (bawaan "console-saring").
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buatServer, uuid, jam, SAAT } from './data-sintetis-console.mjs'

const pwPath = process.env.PLAYWRIGHT_CORE_PATH
const { chromium } = await (pwPath ? import(pathToFileURL(pwPath).href) : import('playwright-core'))
const output = process.env.CF_QA_ARTIFACTS || join(tmpdir(), 'cf-pengumuman-saring-potret')
const AWALAN = process.env.CF_QA_AWALAN || 'console-saring'
const APP = process.env.CF_QA_APP || 'http://127.0.0.1:4419'
const SUPABASE = process.env.CF_QA_SUPABASE || 'http://127.0.0.1:4418'
const PORT_BOLEH = [new URL(APP).port, new URL(SUPABASE).port]
await mkdir(output, { recursive: true })
const portServer = createServer()
await new Promise(r => portServer.listen(0, '127.0.0.1', r))
const cdpPort = portServer.address().port
await new Promise(r => portServer.close(r))
const dir = await mkdtemp(join(process.env.CF_QA_TMP || tmpdir(), 'cf-pengumuman-saring-'))
const chrome = spawn(process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', `--user-data-dir=${dir}`, `--remote-debugging-port=${cdpPort}`, '--no-first-run', '--no-default-browser-check',
  '--window-size=1440,900', 'about:blank',
], { stdio: 'ignore' })
// Pengaman: apa pun yang macet, Chrome uji tetap mati.
const pengaman = setTimeout(() => { try { chrome.kill('SIGKILL') } catch { /* sudah mati */ } process.exit(3) }, Number(process.env.CF_QA_BATAS_MS || 300_000))

// ── Data sintetis tambahan (karangan) ──────────────────────────────────────
const JUDUL_KARTU = 'Suka mencatat pakai CashFlow?'
/** Saring kartu dukung sesudah terbit: aturan terbit + bawaan topik dukung. */
const SARING_KARTU = { daftar_lebih_dari_hari: 3, versi_min: 26111903, versi_tak_diketahui: 'tidak', pro: false, jatah_habis: false, gerai: false }
const aturan = saring => ({ v: 1, segmen_id: null, saring, kecuali_internal: true, kecuali_pengguna: [], kecuali_kelompok: [] })
const KARTU_DUKUNG = {
  id: uuid(1290), title: JUDUL_KARTU, body: 'Kalau CashFlow membantu kamu tahu ke mana uangmu pergi, kamu bisa ikut menjaganya tetap jalan. Dukungannya sukarela.',
  level: 'info', starts_at: jam(14), ends_at: jam(-3), created_by: null, created_at: jam(14), updated_at: jam(14), action_label: 'Dukung CashFlow',
  action_url: 'cashflow://dukung', audience_type: 'aturan', audience_rules: aturan(SARING_KARTU), user_ids: [], group_ids: [], group_names: [],
  recipient_count: 38_204, segmen_nama: null, gaya: 'kartu', rutin_id: uuid(1302),
}
const ORANG = [uuid(1401), uuid(1402)]
/** Templat tambahan: daftar orang (tanpa isian di form rutin) dan saringan yang belum dikenal console. */
const TEMPLAT_TAMBAH = [
  { id: uuid(1305), topik: 'lain', judul: 'Uji kartu untuk dua akun', isi: 'Kartu uji untuk dua akun karangan.', tombol: null, url: null,
    aturan: aturan({ pengguna: ORANG, jatah_habis: true }), jeda_hari: 3, jam_mulai: 9, jam_akhir: 20, bobot: 1, aktif: false,
    dibuat: jam(80), versi: jam(40), terbit: 0, terakhir_terbit: null },
  { id: uuid(1306), topik: 'domi', judul: 'Templat dengan saringan baru', isi: 'Templat karangan dengan kunci yang belum dikenal console.', tombol: null, url: null,
    aturan: aturan({ nanti_saja: true }), jeda_hari: 3, jam_mulai: 9, jam_akhir: 20, bobot: 1, aktif: false,
    dibuat: jam(81), versi: jam(41), terbit: 0, terakhir_terbit: null },
]

const MENTAH = /pengumuman\.(saring|rutin|ringkas|form)\.|\bundefined\b|\bNaN\b|\[object/
const hasil = { potret: [], cek: [], kiriman: {} }
const cek = (nama, ok, rinci = '') => { if (!ok) throw new Error(`${nama}${rinci ? `: ${rinci}` : ''}`); hasil.cek.push(nama) }
let browser
try {
  for (let i = 0; i < 100; i++) { try { const r = await fetch(`http://127.0.0.1:${cdpPort}/json/version`); if (r.ok) break } catch { /* belum siap */ } await new Promise(r => setTimeout(r, 100)) }
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${cdpPort}`)
  const ctx = browser.contexts()[0]
  const page = ctx.pages()[0]
  const masa = Math.floor(SAAT / 1000) + 86_400
  const jwt = ['eyJhbGciOiJub25lIn0', Buffer.from(JSON.stringify({ sub: uuid(900), role: 'authenticated', exp: masa })).toString('base64url'), 'test'].join('.')
  const session = { access_token: jwt, refresh_token: 'test-refresh', expires_at: masa, expires_in: 86_400, token_type: 'bearer', user: { id: uuid(900), aud: 'authenticated', role: 'authenticated', email: 'admin@contoh.invalid' } }
  const IZIN_PII = ['cashflow:view', 'cashflow:pii', 'cashflow:investigasi', 'cashflow:tindak', 'cashflow:ekspor']
  await ctx.addInitScript(({ session, izin, saat }) => {
    if (location.protocol !== 'http:') return
    const Asli = Date
    function Beku(...a) { if (!new.target) return new Asli(saat).toString(); return a.length ? new Asli(...a) : new Asli(saat) }
    Beku.prototype = Asli.prototype; Beku.now = () => saat; Beku.parse = Asli.parse; Beku.UTC = Asli.UTC
    window.Date = Beku
    sessionStorage.setItem('cf-console-sesi', JSON.stringify(session))
    sessionStorage.setItem('cf_izin', JSON.stringify(izin))
    addEventListener('DOMContentLoaded', () => {
      const gaya = document.createElement('style')
      gaya.textContent = '[id^="nuxt-devtools"]{display:none!important}*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}'
      document.head.append(gaya)
    })
  }, { session, izin: IZIN_PII, saat: SAAT })
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url())
    return u.hostname === '127.0.0.1' && PORT_BOLEH.includes(u.port) ? route.continue() : route.abort()
  })
  const saatIso = new Date(SAAT - 60_000).toISOString()
  await page.route('**/api/gw/**', r => r.fulfill({ status: 404, json: { error: 'gateway sintetis' } }))
  await page.route('**/api/gw/admin/auth/me', r => r.fulfill({ json: { data: {
    id: 'admin-test', email: 'admin@contoh.invalid', full_name: 'Admin Contoh', role: 'super_admin', is_active: true, created_at: '2026-01-01T00:00:00Z',
    mfa: true, mfa_at: saatIso, totp_enabled_at: '2026-01-01T00:00:00Z', totp_enabled: true,
  } } }))
  const server = buatServer()
  const mode = { kosong: false, izin: true, belumAda: null, tanpaGaya: false }
  const kiriman = []
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const cors = { 'access-control-allow-origin': '*' }
  await page.route(`${SUPABASE}/**`, async (r) => {
    const req = r.request()
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' } })
    const nama = new URL(req.url()).pathname.split('/').pop()
    let p = {}
    try { p = req.postDataJSON() || {} } catch { /* bukan JSON */ }
    kiriman.push({ nama, p })
    const j = server.jawab(nama, p, mode)
    let json = j.json
    if (nama === 'admin_daftar_pengumuman_v4' && Array.isArray(json)) json = [KARTU_DUKUNG, ...json]
    if (nama === 'admin_daftar_pengumuman_rutin' && json?.templat) json = { ...json, sakelar: true, templat: [...json.templat, ...TEMPLAT_TAMBAH] }
    return r.fulfill({ status: j.status ?? 200, json, headers: cors })
  })

  const tema = async (t) => {
    await ctx.clearCookies()
    await ctx.addCookies([
      { name: 'coreasia-theme', value: t === 'terang' ? 'light' : 'dark', domain: '127.0.0.1', path: '/' },
      { name: 'coreasia-locale', value: 'id', domain: '127.0.0.1', path: '/' },
    ])
  }
  const lebar = async (w) => { await page.setViewportSize({ width: w, height: w > 500 ? 900 : 844 }); await page.waitForTimeout(200) }
  const meluber = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  const buka = async () => {
    await page.goto(`${APP}/console/cashflow/pengumuman`, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Buat pengumuman', exact: true }).waitFor({ timeout: 90_000 })
    await page.locator('[data-uji="bagian-rutin"]').waitFor({ timeout: 30_000 })
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    await page.waitForTimeout(400)
  }
  /** Tanpa sasaran: seluruh halaman. Dengan sasaran: gulir sasaran ke tengah layar lalu potret layar (yang dilihat orang di modal). */
  const potret = async (nama, sasaran = null) => {
    if (sasaran) await sasaran.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(250)
    const berkas = `${AWALAN}-${nama}.png`
    await page.screenshot({ path: join(output, berkas), fullPage: !sasaran })
    hasil.potret.push(berkas)
  }
  const bersih = async (di) => {
    const teks = await page.evaluate(() => document.body.innerText)
    const m = teks.match(MENTAH)
    cek(`${di}: tanpa kode kamus mentah`, !m, m?.[0])
  }
  const modal = () => page.locator('[role="dialog"]').last()
  const terakhir = nama => [...kiriman].reverse().find(k => k.nama === nama)
  /** Baris pengumuman (tabel di layar lebar, kartu di ponsel). */
  const baris = w => (w > 640 ? page.locator('tr', { hasText: JUDUL_KARTU }) : page.locator('[data-uji="pengumuman-kartu"] li', { hasText: JUDUL_KARTU }))
  const pilihan = async (uji) => modal().locator(`[data-uji="${uji}"]`).inputValue()
  const bukaSuntingKartu = async (w) => {
    await baris(w).getByRole('button', { name: 'Sunting', exact: true }).first().click()
    await modal().locator('[data-uji="form-pengumuman"]').waitFor()
    await modal().locator('[data-uji="saring-jatah"]').waitFor()
  }
  const bukaSuntingTemplat = async (id) => {
    await page.locator(`[data-uji="rutin-${id}"]`).getByRole('button', { name: 'Sunting', exact: true }).click()
    await modal().locator('[data-uji="form-rutin"]').waitFor()
  }
  const tutupModal = async () => {
    await modal().getByRole('button', { name: 'Batal', exact: true }).last().click()
    await modal().waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {})
  }
  const RINGKAS_KARTU = 'bukan pelanggan Pro, jatah catatnya belum habis, bukan pemilik atau anggota Gerai'

  // ── 1. Terang dan gelap, 1440 dan 390 ─────────────────────────────────
  for (const t of ['terang', 'gelap']) {
    await tema(t)
    for (const w of [1440, 390]) {
      await lebar(w)
      await buka()
      const di = `${t} ${w}`
      const teksBaris = (await baris(w).first().innerText()).replace(/\s+/g, ' ')
      cek(`${di}: ringkasan kartu menyebut ketiga saringan`, teksBaris.includes(RINGKAS_KARTU), teksBaris)
      cek(`${di}: tanpa "saringan lain" di baris kartu`, !teksBaris.includes('saringan lain'))
      cek(`${di}: bagian rutin menulis bawaan per topik`, (await page.locator('[data-uji="rutin-bawaan-topik"]').innerText())
        .includes('Kartu Dukung CashFlow tidak sampai ke pelanggan Pro, akun yang jatah catatnya habis, dan pemilik atau anggota Gerai.'))
      cek(`${di}: halaman tanpa luber samping`, !(await meluber()))
      await bersih(`halaman ${di}`)
      await potret(`halaman-${t}-${w}`)

      // Sunting kartu yang sudah terbit.
      await bukaSuntingKartu(w)
      cek(`${di}: sunting kartu tetap mode aturan`, (await page.locator('#cf-p-penerima').inputValue()) === 'aturan')
      cek(`${di}: sunting kartu tanpa peringatan saringan asing`, !(await modal().getByText('memuat saringan yang belum dikenal console').count()))
      for (const k of ['pro', 'jatahHabis', 'gerai']) cek(`${di}: pilihan ${k} terbaca Bukan`, (await pilihan(`saring-${k}`)) === 'tidak')
      cek(`${di}: modal tanpa luber samping`, !(await meluber()))
      await bersih(`sunting kartu ${di}`)
      const panel = modal().locator('[data-uji="saring-jatah"]')
      await panel.scrollIntoViewIfNeeded()
      const kotak = await panel.boundingBox()
      cek(`${di}: panel saringan muat di lebar layar`, !!kotak && kotak.x >= 0 && kotak.x + kotak.width <= w + 1, JSON.stringify(kotak))
      await potret(`sunting-kartu-${t}-${w}`, panel)
      await tutupModal()

      // Templat dukung: bawaan berubah mengikuti pilihan.
      await bukaSuntingTemplat(uuid(1302))
      const bawaan = modal().locator('[data-uji="rutin-bawaan"]')
      cek(`${di}: templat dukung menulis tiga bawaan`, (await bawaan.innerText())
        .includes('tidak dikirim ke pelanggan Pro, akun yang jatah catatnya habis, dan pemilik atau anggota Gerai'))
      await modal().locator('[data-uji="saring-pro"]').selectOption('ya')
      cek(`${di}: pilihan Pro mengganti bawaan Pro`, (await bawaan.innerText())
        .includes('tidak dikirim ke akun yang jatah catatnya habis dan pemilik atau anggota Gerai.'))
      await bersih(`templat ${di}`)
      await potret(`templat-saring-${t}-${w}`, modal().locator('[data-uji="saring-jatah"]'))
      await potret(`templat-bawaan-${t}-${w}`, modal().locator('[data-uji="rutin-otomatis"]'))
      await tutupModal()

      // Templat dua akun: daftar orangnya tertulis di Saring penerima, bukan terbawa diam-diam.
      await bukaSuntingTemplat(uuid(1305))
      const tetap = modal().locator('[data-uji="rutin-tetap"]')
      cek(`${di}: templat dua akun menulis daftar orangnya`, (await tetap.innerText()).includes('Templat ini hanya dikirim ke 2 pengguna terpilih.'))
      cek(`${di}: tombol lepas daftar tampil`, await tetap.locator('[data-uji="rutin-tetap-lepas"]').isVisible())
      await tetap.scrollIntoViewIfNeeded()
      const kotakTetap = await tetap.boundingBox()
      cek(`${di}: baris daftar muat di lebar layar`, !!kotakTetap && kotakTetap.x >= 0 && kotakTetap.x + kotakTetap.width <= w + 1, JSON.stringify(kotakTetap))
      cek(`${di}: modal templat dua akun tanpa luber samping`, !(await meluber()))
      await bersih(`templat dua akun ${di}`)
      await potret(`templat-tetap-${t}-${w}`, tetap)
      await tutupModal()
    }
  }

  // ── 2. Kiriman: simpan ulang kartu tanpa perubahan ────────────────────
  await tema('terang'); await lebar(1440); await buka()
  await bukaSuntingKartu(1440)
  await page.locator('#cf-p-alasan').fill('Uji simpan ulang kartu rutin')
  await modal().getByRole('button', { name: 'Simpan perubahan', exact: true }).click()
  await modal().locator('[data-uji="form-pengumuman"]').waitFor({ state: 'detached', timeout: 15_000 })
  const ulang = terakhir('admin_simpan_pengumuman_v5')
  hasil.kiriman.simpanUlangKartu = ulang?.p.p_aturan
  cek('simpan ulang kartu: saring kembali persis, termasuk pro, jatah_habis, gerai',
    JSON.stringify(Object.entries(ulang?.p.p_aturan?.saring ?? {}).sort()) === JSON.stringify(Object.entries(SARING_KARTU).sort()), JSON.stringify(ulang?.p.p_aturan))
  cek('simpan ulang kartu: tetap penerima aturan, akun internal tetap dikecualikan', ulang?.p.p_penerima === 'aturan' && ulang?.p.p_aturan?.kecuali_internal === true)

  // ── 3. Kiriman: ganti pilihan ─────────────────────────────────────────
  await bukaSuntingKartu(1440)
  await modal().locator('[data-uji="saring-jatahHabis"]').selectOption('semua')
  await modal().locator('[data-uji="saring-gerai"]').selectOption('ya')
  await page.locator('#cf-p-alasan').fill('Uji ganti saringan kartu rutin')
  await modal().getByRole('button', { name: 'Simpan perubahan', exact: true }).click()
  await modal().locator('[data-uji="form-pengumuman"]').waitFor({ state: 'detached', timeout: 15_000 })
  const ganti = terakhir('admin_simpan_pengumuman_v5')?.p.p_aturan?.saring ?? {}
  hasil.kiriman.gantiPilihan = ganti
  cek('ganti pilihan: Semua membuang jatah_habis, Hanya menjadi true, pro tetap false',
    !('jatah_habis' in ganti) && ganti.gerai === true && ganti.pro === false, JSON.stringify(ganti))

  // ── 4. Kiriman: templat ───────────────────────────────────────────────
  await bukaSuntingTemplat(uuid(1302))
  await modal().locator('[data-uji="saring-pro"]').selectOption('ya')
  await modal().getByRole('button', { name: 'Simpan templat', exact: true }).click()
  await modal().locator('[data-uji="form-rutin"]').waitFor({ state: 'detached', timeout: 15_000 })
  const t1 = terakhir('admin_simpan_pengumuman_rutin')?.p
  hasil.kiriman.templatDukung = t1?.p_aturan
  cek('templat dukung: pilihan Pro terkirim sebagai true', JSON.stringify(t1?.p_aturan?.saring) === JSON.stringify({ pro: true }), JSON.stringify(t1?.p_aturan))

  await bukaSuntingTemplat(uuid(1305))
  cek('templat dua akun: pilihan jatah terbaca Hanya', (await pilihan('saring-jatahHabis')) === 'ya')
  await modal().getByRole('button', { name: 'Simpan templat', exact: true }).click()
  await modal().locator('[data-uji="form-rutin"]').waitFor({ state: 'detached', timeout: 15_000 })
  const t2 = terakhir('admin_simpan_pengumuman_rutin')?.p
  hasil.kiriman.templatDuaAkun = t2?.p_aturan
  cek('templat dua akun: daftar orang tanpa isian di form tetap terkirim bersama jatah_habis',
    JSON.stringify(t2?.p_aturan?.saring?.pengguna) === JSON.stringify(ORANG) && t2?.p_aturan?.saring?.jatah_habis === true, JSON.stringify(t2?.p_aturan))

  // Lepas daftar orang: Kembalikan memulihkannya, Lepas lalu Simpan mengirim tanpa daftar.
  await bukaSuntingTemplat(uuid(1305))
  await modal().locator('[data-uji="rutin-tetap-lepas"]').click()
  cek('lepas daftar: status dilepas tampil', (await modal().locator('[data-uji="rutin-tetap-dilepas"]').innerText())
    .includes('Daftar pengguna dan kelompok dilepas. Simpan templat supaya berlaku.'))
  await bersih('templat dua akun dilepas')
  await potret('templat-tetap-dilepas-terang-1440', modal().locator('[data-uji="rutin-tetap"]'))
  await modal().locator('[data-uji="rutin-tetap-kembalikan"]').click()
  cek('kembalikan daftar: kalimat dua pengguna tampil lagi', (await modal().locator('[data-uji="rutin-tetap"]').innerText())
    .includes('Templat ini hanya dikirim ke 2 pengguna terpilih.'))
  await modal().locator('[data-uji="rutin-tetap-lepas"]').click()
  const sebelumLepas = kiriman.length
  await modal().getByRole('button', { name: 'Simpan templat', exact: true }).click()
  await modal().locator('[data-uji="form-rutin"]').waitFor({ state: 'detached', timeout: 15_000 })
  const t3 = kiriman.slice(sebelumLepas).reverse().find(k => k.nama === 'admin_simpan_pengumuman_rutin')?.p
  hasil.kiriman.templatDuaAkunDilepas = t3?.p_aturan
  const saringLepas = t3?.p_aturan?.saring ?? {}
  cek('lepas daftar: kiriman tanpa pengguna dan kelompok, jatah_habis tetap true',
    !!t3 && !('pengguna' in saringLepas) && !('kelompok' in saringLepas) && saringLepas.jatah_habis === true, JSON.stringify(t3?.p_aturan))

  await bukaSuntingTemplat(uuid(1306))
  cek('templat bersaringan asing: peringatan tampil', await modal().locator('[data-uji="rutin-asing"]').isVisible())
  await potret('templat-asing-terang-1440', modal().locator('[data-uji="rutin-asing"]'))
  await tutupModal()

  // ── 5. Semua kiriman: ketiga kunci hanya boolean ──────────────────────
  const semuaSaring = kiriman.flatMap(k => [k.p?.p_aturan?.saring, k.p?.p_saring]).filter(s => s && typeof s === 'object')
  const salah = semuaSaring.flatMap(s => ['pro', 'jatah_habis', 'gerai'].filter(k => k in s && typeof s[k] !== 'boolean'))
  cek('tidak ada kiriman dengan nilai bukan boolean untuk pro, jatah_habis, gerai', salah.length === 0, salah.join(', '))
  cek('tanpa galat halaman', errors.length === 0, errors.join(' | '))
  hasil.takDikenal = [...server.takDikenal]
  await writeFile(join(output, `${AWALAN}-hasil.json`), JSON.stringify(hasil, null, 2))
  console.log(`LULUS ${hasil.cek.length} cek, ${hasil.potret.length} potret di ${output}`)
} catch (e) {
  console.error(`GAGAL: ${e.message}`)
  console.error(`cek lulus sebelum gagal: ${hasil.cek.length}`)
  try { const p = browser?.contexts()[0]?.pages()[0]; if (p) await p.screenshot({ path: join(output, `${AWALAN}-gagal.png`), fullPage: true }) } catch { /* abaikan */ }
  process.exitCode = 1
} finally {
  clearTimeout(pengaman)
  try {
    if (browser) {
      const s = await browser.newBrowserCDPSession()
      await s.send('Browser.close').catch(() => {})
    }
  } catch { /* abaikan */ }
  chrome.kill('SIGKILL')
  await rm(dir, { recursive: true, force: true }).catch(() => {})
}
