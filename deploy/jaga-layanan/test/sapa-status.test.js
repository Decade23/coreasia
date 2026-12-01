import test from 'node:test'
import assert from 'node:assert/strict'
import {cocok,nilai,alasanJson,sebabJson,pilihLangkah,LABEL_SEBAB,MAKS_SEBAB} from '../src/logika.js'
import {putaran} from '../src/index.js'
import {TARGET,CADANGAN,PENTING} from '../src/target.js'
test('Sapa health reads the root status and cannot be fooled by a healthy child',()=>{
 const target=TARGET.find(x=>x.id==='sapa-whatsapp')
 assert.ok(target)
 for(const value of [{status:'bermasalah',backup:{status:'ok'}},{status:'bermasalah',pipeline:{status:'ok'}},{backup:{status:'ok'}}])assert.equal(cocok(target,200,JSON.stringify(value)),false)
 assert.equal(cocok(target,200,JSON.stringify({status:'ok',backup:{status:'ok'}})),true)
 assert.equal(cocok(target,200,'not json'),false)
 assert.equal(cocok(target,503,JSON.stringify({status:'ok'})),false)
 assert.equal(CADANGAN.find(x=>x.id==='cadangan-sapa').maksJam,0.25)
})

// 25 Nov 2026: disk server Sapa penuh, cadangan lokal gagal, status induk "bermasalah",
// padahal WhatsApp tersambung dan OTP CashFlow jalan. Email berjudul OTP tidak jalan.
const sehat={status:'ok',expected:1,connected:1,problem:0,statuses:{connected:1},masuk_cashflow:'ok',
 pipeline:{pending_inbound:0,pending_publish:0,oldest_pending_ms:0,media_archive_failed:0,rejected_inbound:0},
 backup:{status:'ok',age_seconds:3,free_bytes:8*1024**3}}
const cadanganGagal={...sehat,status:'bermasalah',backup:{status:'bermasalah',age_seconds:13841,free_bytes:1.9*1024**3}}
test('Alarm WhatsApp tidak berbunyi bila yang gagal hanya cadangan lokal',()=>{
 const wa=TARGET.find(x=>x.id==='sapa-whatsapp')
 assert.equal(cocok(wa,200,JSON.stringify(sehat)),true)
 assert.equal(cocok(wa,200,JSON.stringify(cadanganGagal)),true)
 for(const ubah of [{connected:0},{expected:0},{problem:1},{masuk_cashflow:'gagal'},{pipeline:{oldest_pending_ms:600000}},
   {pipeline:{media_archive_failed:2}},{pipeline:{rejected_inbound:1}},{connected:undefined}])
  assert.equal(cocok(wa,200,JSON.stringify({...cadanganGagal,...ubah})),false,JSON.stringify(ubah))
 // Status induk bermasalah dengan cadangan sehat: penyebab tak dikenal tetap MATI.
 assert.equal(cocok(wa,200,JSON.stringify({...sehat,status:'bermasalah'})),false)
 assert.equal(cocok(wa,503,JSON.stringify(sehat)),false)
 assert.match(alasanJson(wa,JSON.stringify({...sehat,status:'bermasalah',connected:0})),/WhatsApp 0\/1 tersambung/)
})
test('Sisa disk server Sapa di bawah 3 GB berbunyi lebih dulu',()=>{
 const disk=TARGET.find(x=>x.id==='sapa-disk')
 assert.ok(disk && disk.rahasia==='SAPA_MONITOR_TOKEN')
 assert.equal(cocok(disk,200,JSON.stringify(sehat)),true)
 assert.equal(cocok(disk,200,JSON.stringify(cadanganGagal)),false)
 assert.equal(cocok(disk,200,JSON.stringify({status:'ok'})),false)
 assert.equal(cocok(disk,200,'bukan json'),false)
 assert.match(alasanJson(disk,JSON.stringify(cadanganGagal)),/sisa disk 1\.9 GB \(batas 3 GB\), cadangan bermasalah/)
})

test('Cadangan Kreatif, assets staging, Feeds, dan primak3 ikut dipantau harian (25 Nov 2026)', () => {
  const harap = {
    'cadangan-kreatif': 'coreasia-kreatif/kreatif-',
    'cadangan-assets-staging': 'coreasia-assets-staging/assets-staging-',
    'cadangan-feeds': 'feeds/feeds-db-',
    'cadangan-primak3': 'primak3/primak3-db-',
  }
  for (const [id, prefix] of Object.entries(harap)) {
    const s = CADANGAN.find((x) => x.id === id)
    assert.ok(s, `${id} terdaftar`)
    assert.equal(s.prefix, prefix)
    assert.equal(s.maksJam, 27)
    assert.ok(!s.tiapPutaran, `${id} cukup diperiksa tiap jam`)
  }
  assert.equal(new Set(CADANGAN.map((x) => x.id)).size, CADANGAN.length, 'id seri unik')
})

// Field `reasons` dari Sapa: {alasan: jumlah} untuk sesi yang diharapkan tapi tidak tersambung.
const putus = (reasons) => ({ ...sehat, status: 'bermasalah', connected: 0, statuses: { reconnecting: 1 }, ...(reasons === undefined ? {} : { reasons }) })
const TEKS_LAMA = 'WhatsApp 0/1 tersambung, OTP CashFlow ok, status bermasalah'

test('Alasan putus dari Sapa masuk ke baris rincian, tanpa reasons teksnya tetap', () => {
  const wa = TARGET.find((x) => x.id === 'sapa-whatsapp')
  assert.equal(alasanJson(wa, JSON.stringify(putus())), TEKS_LAMA, 'adaptor lama')
  assert.equal(alasanJson(wa, JSON.stringify(putus({}))), TEKS_LAMA, 'reasons kosong')
  assert.equal(
    alasanJson(wa, JSON.stringify(putus({ version_rejected: 1 }))),
    'WhatsApp 0/1 tersambung, alasan versi WhatsApp Web ditolak, OTP CashFlow ok, status bermasalah',
  )
  for (const [kunci, label] of LABEL_SEBAB) {
    assert.ok(alasanJson(wa, JSON.stringify(putus({ [kunci]: 1 }))).includes(`, alasan ${label}, `), kunci)
  }
  assert.equal(
    alasanJson(wa, JSON.stringify({ ...putus({ reconnecting: 1, logged_out: 2 }), expected: 3 })),
    'WhatsApp 0/3 tersambung, alasan keluar dari perangkat tertaut (2 nomor) dan sedang menyambung ulang, OTP CashFlow ok, status bermasalah',
  )
  // Alasan baru yang belum dikenal Jaga tetap terlihat di rincian.
  assert.ok(alasanJson(wa, JSON.stringify(putus({ kunci_baru: 1 }))).includes(', alasan kunci baru, '))
  // Bentuk aneh tidak membuat rincian berubah.
  for (const aneh of [null, [], ['version_rejected'], 'version_rejected', 7, { Logged_Out: 1 }]) {
    assert.equal(alasanJson(wa, JSON.stringify(putus(aneh))), TEKS_LAMA, JSON.stringify(aneh))
  }
})

test('reasons dibaca gagal tertutup: kunci aneh dibuang, nomor dan id tidak ikut', () => {
  const wa = TARGET.find((x) => x.id === 'sapa-whatsapp')
  const disk = TARGET.find((x) => x.id === 'sapa-disk')
  const baca = (reasons) => sebabJson(wa, JSON.stringify(putus(reasons)))
  assert.equal(baca(), null, 'adaptor lama')
  assert.equal(baca({}), null, 'semua tersambung')
  for (const aneh of [null, [], ['version_rejected'], 'version_rejected', 3, true]) assert.equal(baca(aneh), null, JSON.stringify(aneh))
  assert.equal(sebabJson(wa, 'bukan json'), null)
  assert.equal(sebabJson(wa, 'null'), null)
  assert.equal(sebabJson(disk, JSON.stringify(putus({ version_rejected: 1 }))), null, 'hanya target WhatsApp yang membawa alasan')

  const kotor = {
    version_rejected: 1,
    Logged_Out: 1,
    'a-b': 1,
    '': 1,
    ['x'.repeat(33)]: 1,
    12345678: 1,
    inbox_9f2c: 1,
    'nomor 3395': 1,
    logged_out: 0,
    replaced: -1,
    network: 1.5,
    connecting: '2',
    reconnecting: null,
    stopped: true,
    wrong_number: 2 ** 60,
  }
  assert.deepEqual(baca(kotor), { version_rejected: 1 })
  assert.equal(alasanJson(wa, JSON.stringify(putus(kotor))), 'WhatsApp 0/1 tersambung, alasan versi WhatsApp Web ditolak, OTP CashFlow ok, status bermasalah')
  assert.doesNotMatch(alasanJson(wa, JSON.stringify(putus(kotor))), /\d{4,}|inbox/)

  // "__proto__" dan "constructor" lolos pola, tapi tidak mengubah prototipe atau memilih langkah.
  const s = sebabJson(wa, '{"status":"bermasalah","expected":1,"connected":0,"reasons":{"constructor":1,"__proto__":2,"version_rejected":1}}')
  assert.deepEqual(Object.keys(s), ['version_rejected', '__proto__', 'constructor'])
  assert.equal(Object.getPrototypeOf(s), Object.prototype)
  assert.equal(pilihLangkah(PENTING['sapa-whatsapp'], s), PENTING['sapa-whatsapp'].langkahSebab.find((b) => b.sebab.includes('version_rejected')).langkah)

  // Paling banyak 16 kunci, alasan yang dikenal didahulukan.
  const banyak = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`k_${'abcdefghijklmnopqrstuvwxyz'[i % 26].repeat(1 + Math.floor(i / 26))}`, 1]))
  const terbaca = baca({ ...banyak, reconnecting: 1, version_rejected: 1 })
  assert.equal(Object.keys(terbaca).length, MAKS_SEBAB)
  assert.deepEqual(Object.keys(terbaca).slice(0, 3), ['version_rejected', 'reconnecting', 'k_a'])
})

test('reasons tidak mengubah keputusan sehat atau mati', () => {
  const wa = TARGET.find((x) => x.id === 'sapa-whatsapp')
  assert.equal(cocok(wa, 200, JSON.stringify({ ...sehat, reasons: {} })), true)
  assert.equal(cocok(wa, 200, JSON.stringify({ ...cadanganGagal, reasons: {} })), true)
  assert.equal(cocok(wa, 200, JSON.stringify({ ...sehat, reasons: { version_rejected: 1 } })), true, 'status induk ok tetap sehat')
  assert.equal(cocok(wa, 200, JSON.stringify({ ...sehat, reasons: ['x'] })), true)
  for (const reasons of [undefined, {}, { version_rejected: 1 }, { 'aneh-sekali': 'x' }]) {
    assert.equal(cocok(wa, 200, JSON.stringify(putus(reasons))), false, JSON.stringify(reasons))
  }
})

test('putaran: alasan dari Sapa terbawa sampai surel MATI dan pengingat tiap jam', async (t) => {
  t.mock.method(console, 'log', () => {})
  t.mock.method(console, 'error', () => {})
  const wa = TARGET.find((x) => x.id === 'sapa-whatsapp')
  const P = PENTING['sapa-whatsapp']
  const langkahDari = (kunci) => P.langkahSebab.find((b) => b.sebab.includes(kunci)).langkah
  let badan = putus({ reconnecting: 1 })
  const surel = []
  // Semua jaringan tiruan. Alamat lain dilempar, jadi uji ini tidak pernah keluar ke internet.
  const fetchAsli = globalThis.fetch
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url)
    if (u === 'https://api.resend.com/emails') {
      const b = JSON.parse(init.body)
      surel.push({ subjek: b.subject, teks: b.text })
      return new Response('{"id":"x"}')
    }
    if (u.startsWith(`${wa.url}?`) && init.headers?.authorization === 'Bearer token-uji') return new Response(JSON.stringify(badan), { status: 200 })
    throw new Error(`fetch tak terduga: ${u}`)
  }
  try {
    const m = new Map([['keadaan', JSON.stringify({ _meta: { laporan: '2026-12-01T00:00:00.000Z', harian: '2026-12-01T00:00:00.000Z' } })]])
    let tulis = 0
    const kv = {
      async get(k) { return m.has(k) ? JSON.parse(m.get(k)) : null },
      async put(k, v) {
        tulis++
        m.set(k, v)
      },
    }
    const env = { JAGA_KV: kv, CADANGAN: null, RESEND_API_KEY: 're_uji', EMAIL_DARI: 'a', EMAIL_KE: 'b', SAPA_MONITOR_TOKEN: 'token-uji' }
    const T = Date.parse('2026-12-01T03:00:00Z')
    const jalan = (ms) => putaran(env, ms, false, { target: [wa], cadangan: [], jedaMs: 0 })

    let r = await jalan(T)
    assert.equal(r.hasil[0].ok, false)
    assert.deepEqual(r.hasil[0].sebab, { reconnecting: 1 })
    assert.equal(surel.length, 0, 'baru satu putaran gagal')

    badan = putus({ version_rejected: 1 })
    r = await jalan(T + 5 * 60_000)
    assert.equal(surel.length, 1)
    assert.equal(surel[0].subjek, '[PENTING] OTP CashFlow tidak jalan, WhatsApp Sapa putus')
    assert.ok(surel[0].teks.startsWith(`${P.judul}.\n${P.dampak}\n${langkahDari('version_rejected')}\n\n`))
    assert.ok(surel[0].teks.includes('- Sapa: koneksi WhatsApp 3395: WhatsApp 0/1 tersambung, alasan versi WhatsApp Web ditolak, OTP CashFlow ok, status bermasalah'))
    assert.doesNotMatch(surel[0].teks, /lalu tautkan ulang WhatsApp dari HP/)
    // Sebab ikut tersimpan bersama teks alasan, untuk kabar STABIL nanti.
    assert.deepEqual(JSON.parse(m.get('keadaan'))['sapa-whatsapp'].sebab, { version_rejected: 1 })
    assert.equal(tulis, 2, 'tulis hanya saat gagal pertama dan saat MATI')

    // Alasan berganti sebelum waktu pengingat: tidak ada surel dan tidak ada tulis tambahan.
    badan = putus({ reconnecting: 1 })
    r = await jalan(T + 10 * 60_000)
    assert.deepEqual(r.hasil[0].sebab, { reconnecting: 1 })
    assert.equal(surel.length, 1)
    assert.equal(tulis, 2)

    badan = putus({ logged_out: 1 })
    r = await jalan(T + 5 * 60_000 + 60 * 60_000)
    assert.equal(surel.length, 2)
    assert.equal(surel[1].subjek, '[PENTING] OTP CashFlow tidak jalan, WhatsApp Sapa putus')
    assert.ok(surel[1].teks.startsWith(`${P.judul}.\n${P.dampak}\n${P.langkah}\n\n`))
    assert.match(surel[1].teks, /Masih belum pulih:\n- Sapa: koneksi WhatsApp 3395, sudah 1 jam 5 menit: WhatsApp 0\/1 tersambung, alasan keluar dari perangkat tertaut,/)

    // Adaptor lama tanpa reasons: hasilnya tidak membawa field baru.
    badan = putus()
    r = await jalan(T + 2 * 60 * 60_000)
    assert.deepEqual(Object.keys(r.hasil[0]).sort(), ['alasan', 'id', 'nama', 'ok', 'penyedia'])
    assert.equal(r.hasil[0].alasan, TEKS_LAMA)
  } finally {
    globalThis.fetch = fetchAsli
  }
})
