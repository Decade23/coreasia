import test from 'node:test'
import assert from 'node:assert/strict'
import { LABEL_SEBAB, nilai, pilihLangkah, susunEmail } from '../src/logika.js'
import { TARGET, PENTING } from '../src/target.js'

const JAM = 60 * 60 * 1000
const T0 = Date.parse('2026-11-10T00:00:00Z')
const WA = { id: 'sapa-whatsapp', nama: 'Sapa: koneksi WhatsApp 3395', ok: false, alasan: 'status belum sehat' }
const LAIN = { id: 'a', nama: 'a', ok: false, alasan: 'x' }
const kosong = { mati: [], pulih: [], ingat: [], goyang: [], stabil: [] }

test('setiap target penting benar-benar ada di daftar', () => {
  for (const id of Object.keys(PENTING)) assert.ok(TARGET.find((t) => t.id === id), id)
})

test('WhatsApp putus: judul PENTING, isi menyebut akibat dan langkah', () => {
  const e = susunEmail({ ...kosong, mati: [WA] }, T0, {})
  assert.equal(e.subjek, '[PENTING] OTP CashFlow tidak jalan, WhatsApp Sapa putus')
  assert.match(e.teks, /^OTP CashFlow tidak jalan/)
  assert.match(e.teks, /tanpa OTP WhatsApp/)
  assert.match(e.teks, /tautkan ulang WhatsApp dari HP nomor 3395/)
  assert.match(e.teks, /Sapa: koneksi WhatsApp 3395: status belum sehat/)
})

test('pengingat, kabar stabil masih mati, dan gabungan dengan target lain', () => {
  assert.match(susunEmail({ ...kosong, ingat: [{ ...WA, lamaMs: JAM }] }, T0, {}).subjek, /^\[PENTING\] OTP CashFlow/)
  assert.match(susunEmail({ ...kosong, stabil: [{ ...WA, naik: false, lamaMs: JAM }] }, T0, {}).subjek, /^\[PENTING\] OTP CashFlow/)
  assert.equal(
    susunEmail({ ...kosong, mati: [WA, LAIN] }, T0, {}).subjek,
    '[PENTING] OTP CashFlow tidak jalan, WhatsApp Sapa putus | MATI: a',
  )
})

test('target biasa dan kabar pulih tetap seperti semula', () => {
  assert.equal(susunEmail({ ...kosong, mati: [LAIN] }, T0, {}).subjek, '[Jaga] MATI: a')
  const pulih = susunEmail({ ...kosong, pulih: [{ ...WA, ok: true, lamaMs: JAM }] }, T0, {})
  assert.equal(pulih.subjek, '[Jaga] PULIH: Sapa: koneksi WhatsApp 3395')
  assert.doesNotMatch(pulih.teks, /tautkan ulang/)
})

test('WhatsApp diingatkan tiap jam, target biasa tetap 6 jam', () => {
  const iso = new Date(T0).toISOString()
  const keadaan = {
    'sapa-whatsapp': { naik: false, gagal: 2, sejak: iso, alasan: 'x', diingatkan: iso },
    a: { naik: false, gagal: 2, sejak: iso, alasan: 'x', diingatkan: iso },
  }
  const sebentar = nilai(keadaan, [WA, LAIN], T0 + 59 * 60 * 1000)
  assert.deepEqual(sebentar.ingat.map((x) => x.id), [])
  const sejam = nilai(keadaan, [WA, LAIN], T0 + JAM)
  assert.deepEqual(sejam.ingat.map((x) => x.id), ['sapa-whatsapp'])
  const enam = nilai(keadaan, [WA, LAIN], T0 + 6 * JAM)
  assert.deepEqual(enam.ingat.map((x) => x.id).sort(), ['a', 'sapa-whatsapp'])
})

// 1 Des 2026: surel selalu menyuruh tautkan ulang, padahal penyebabnya kode 405
// (versi WhatsApp Web ditolak). Langkah sekarang dipilih dari alasan yang dilaporkan Sapa.
const P = PENTING['sapa-whatsapp']
const LANGKAH_UMUM = 'Yang perlu dilakukan: buka https://sapa.coreasia.id, lalu tautkan ulang WhatsApp dari HP nomor 3395.'
const blok = (langkah) => `${P.judul}.\n${P.dampak}\n${langkah}`
const langkahDari = (kunci) => P.langkahSebab.find((b) => b.sebab.includes(kunci)).langkah
const waSebab = (sebab, alasan = 'WhatsApp 0/1 tersambung, OTP CashFlow ok, status bermasalah') => ({ ...WA, alasan, sebab })

test('tanpa alasan dari Sapa, surel persis seperti dulu', () => {
  assert.equal(P.langkah, LANGKAH_UMUM)
  const e = susunEmail({ ...kosong, mati: [WA] }, T0, {})
  assert.equal(
    e.teks,
    `${blok(LANGKAH_UMUM)}\n\nTidak menjawab sejak beberapa menit lalu:\n- Sapa: koneksi WhatsApp 3395: status belum sehat\n\nDicek 2026-11-10 07:00 WIB. Yang sedang mati saat ini: 0.`,
  )
  assert.equal(e.subjek, '[PENTING] OTP CashFlow tidak jalan, WhatsApp Sapa putus')
})

test('langkah di surel mengikuti alasan putus dari Sapa', () => {
  // Kelompok menyambung ulang punya batas waktu: kode 411 dan 500 juga masuk `network`,
  // dan untuk keduanya tautkan ulang justru perbaikannya.
  const menyambung = [/mencoba menyambung ulang/, /periksa server Sapa dan jaringannya/, /jangan tautkan ulang dulu/, /lewat 1 jam/, /411 atau 500/, /tautkan ulang dari HP nomor 3395/]
  const kasus = {
    logged_out: [/lalu tautkan ulang WhatsApp dari HP nomor 3395/],
    // 440: kredensial perangkat Sapa yang sama dipakai penghubung lain, bukan perangkat tertaut lain di HP.
    replaced: [/penghubung lain/, /sesi WhatsApp Sapa yang sama/, /tidak menyambung sendiri/, /Sambungkan lagi/, /Tidak perlu tautkan ulang dari HP/],
    version_rejected: [/menolak versi WhatsApp Web/, /kode 405/, /Jangan tautkan ulang/, /lewat 30 menit/, /versi pustaka WhatsApp/],
    wrong_number: [/bukan nomor 3395/, /dari HP yang memakai nomor 3395/],
    network: menyambung,
    restart_required: menyambung,
    connecting: menyambung,
    reconnecting: menyambung,
  }
  for (const [kunci, pola] of Object.entries(kasus)) {
    const e = susunEmail({ ...kosong, mati: [waSebab({ [kunci]: 1 })] }, T0, {})
    assert.equal(e.subjek, '[PENTING] OTP CashFlow tidak jalan, WhatsApp Sapa putus', kunci)
    assert.equal(e.teks.split('\n\n')[0], blok(langkahDari(kunci)), kunci)
    for (const p of pola) assert.match(e.teks, p, kunci)
  }
  assert.equal(langkahDari('logged_out'), LANGKAH_UMUM, 'keluar dari perangkat tertaut tetap disuruh tautkan ulang')
  // Kasus 1 Des: versi ditolak dan sedang menyambung tidak boleh menyuruh tautkan ulang.
  for (const kunci of ['replaced', 'version_rejected', 'network', 'restart_required', 'connecting', 'reconnecting']) {
    assert.doesNotMatch(susunEmail({ ...kosong, mati: [waSebab({ [kunci]: 1 })] }, T0, {}).teks, /lalu tautkan ulang WhatsApp dari HP/, kunci)
  }
  // replaced tidak menyuruh membereskan Perangkat tertaut di HP: perangkat lain di sana tidak memicu 440.
  assert.doesNotMatch(langkahDari('replaced'), /Perangkat tertaut|tutup sesi/)
  assert.equal(LABEL_SEBAB.get('replaced'), 'sesi yang sama dipakai penghubung lain')
})

test('beberapa alasan sekaligus dipilih menurut prioritas', () => {
  const pilih = (sebab) => pilihLangkah(P, sebab)
  assert.equal(pilih({ network: 1, wrong_number: 1, version_rejected: 1, replaced: 1, logged_out: 1 }), langkahDari('logged_out'))
  assert.equal(pilih({ version_rejected: 2, replaced: 1 }), langkahDari('replaced'))
  assert.equal(pilih({ reconnecting: 1, wrong_number: 1, version_rejected: 1 }), langkahDari('version_rejected'))
  assert.equal(pilih({ network: 1, wrong_number: 1 }), langkahDari('wrong_number'))
  assert.equal(pilih({ capacity: 1, reconnecting: 1 }), langkahDari('reconnecting'))
  assert.equal(pilih({ stopped: 1, version_rejected: 1 }), langkahDari('version_rejected'))
  // Urutan baris langkah sama dengan urutan tampil alasan, dan semuanya punya label.
  const kunciLangkah = P.langkahSebab.flatMap((b) => b.sebab)
  assert.deepEqual(kunciLangkah, [...LABEL_SEBAB.keys()].slice(0, kunciLangkah.length))
})

test('alasan kosong, tak dikenal, atau kunci aneh memakai langkah umum', () => {
  const aneh = [
    undefined,
    null,
    {},
    { capacity: 1 },
    { stopped: 1 },
    { pairing: 1 },
    { kunci_baru: 3 },
    JSON.parse('{"__proto__":1,"constructor":2}'),
  ]
  for (const sebab of aneh) {
    assert.equal(pilihLangkah(P, sebab), LANGKAH_UMUM, JSON.stringify(sebab))
    const e = susunEmail({ ...kosong, mati: [waSebab(sebab)] }, T0, {})
    assert.equal(e.teks.split('\n\n')[0], blok(LANGKAH_UMUM), JSON.stringify(sebab))
  }
})

test('pengingat tiap jam membawa alasan dan langkah terbaru, sebab disimpan bersama teks alasan', () => {
  const iso = new Date(T0).toISOString()
  const keadaan = {
    'sapa-whatsapp': {
      naik: false,
      gagal: 2,
      sejak: iso,
      alasan: 'WhatsApp 0/1 tersambung, alasan sedang menyambung ulang, OTP CashFlow ok, status bermasalah',
      sebab: { reconnecting: 1 },
      diingatkan: iso,
    },
  }
  const kini = waSebab({ version_rejected: 1 }, 'WhatsApp 0/1 tersambung, alasan versi WhatsApp Web ditolak, OTP CashFlow ok, status bermasalah')
  const r = nilai(keadaan, [kini], T0 + JAM)
  assert.deepEqual(r.ingat.map((x) => x.id), ['sapa-whatsapp'])
  assert.deepEqual(r.ingat[0].sebab, { version_rejected: 1 })
  assert.equal(r.keadaan['sapa-whatsapp'].alasan, kini.alasan)
  assert.deepEqual(r.keadaan['sapa-whatsapp'].sebab, { version_rejected: 1 }, 'sebab ikut diganti bersama alasan')
  const e = susunEmail(r, T0 + JAM, r.keadaan)
  assert.equal(e.subjek, '[PENTING] OTP CashFlow tidak jalan, WhatsApp Sapa putus')
  assert.equal(e.teks.split('\n\n')[0], blok(langkahDari('version_rejected')))
  assert.match(e.teks, /Masih belum pulih:\n- Sapa: koneksi WhatsApp 3395, sudah 1 jam: WhatsApp 0\/1 tersambung, alasan versi WhatsApp Web ditolak,/)
  assert.doesNotMatch(e.teks, /lalu tautkan ulang WhatsApp dari HP/)

  // Pengingat dari adaptor lama tanpa reasons: langkah umum seperti dulu, sebab lama dibuang.
  const lama = nilai(keadaan, [WA], T0 + JAM)
  assert.equal(susunEmail(lama, T0 + JAM, lama.keadaan).teks.split('\n\n')[0], blok(LANGKAH_UMUM))
  assert.equal(lama.keadaan['sapa-whatsapp'].alasan, WA.alasan)
  assert.equal('sebab' in lama.keadaan['sapa-whatsapp'], false)
})

// Kabar STABIL memakai teks alasan dari KV. Langkahnya harus dari sebab yang
// tersimpan bersama teks itu, bukan dari putaran ini yang bisa sehat sekali atau timeout.
test('kabar stabil yang masih mati: rincian dan langkah tidak saling bertentangan', () => {
  const T = Date.parse('2026-12-01T03:00:00Z')
  const ALASAN_405 = 'WhatsApp 0/1 tersambung, alasan versi WhatsApp Web ditolak, OTP CashFlow ok, status bermasalah'
  const gagal405 = waSebab({ version_rejected: 1 }, ALASAN_405)
  let k = nilai({}, [gagal405], T).keadaan
  const mati = nilai(k, [gagal405], T + 5 * 60_000)
  assert.deepEqual(mati.mati.map((m) => m.id), ['sapa-whatsapp'])
  assert.deepEqual(mati.keadaan['sapa-whatsapp'].sebab, { version_rejected: 1 })
  // Sesudah naik-turun: penahan goyang aktif, transisi terakhir lewat 2 jam lalu.
  k = { ...mati.keadaan, 'sapa-whatsapp': { ...mati.keadaan['sapa-whatsapp'], goyang: true, transisi: [new Date(T + 5 * 60_000).toISOString()] } }
  const nanti = T + 5 * 60_000 + 2 * JAM + 60_000
  const putaranIni = {
    'sehat sekali': { ...WA, ok: true, alasan: '' },
    timeout: { ...WA, alasan: 'tidak menjawab dalam 10 detik' },
    'alasan lain': waSebab({ reconnecting: 1 }, 'WhatsApp 0/1 tersambung, alasan sedang menyambung ulang, OTP CashFlow ok, status bermasalah'),
  }
  for (const [nama, h] of Object.entries(putaranIni)) {
    const r = nilai(k, [h], nanti)
    assert.equal(r.stabil.length, 1, nama)
    assert.equal(r.stabil[0].naik, false, nama)
    const e = susunEmail(r, nanti, r.keadaan)
    assert.ok(e.teks.includes(`: mati, sudah 2 jam 6 menit: ${ALASAN_405}`), nama)
    assert.equal(e.teks.split('\n\n')[0], blok(langkahDari('version_rejected')), nama)
    assert.doesNotMatch(e.teks, /lalu tautkan ulang WhatsApp dari HP/, nama)
  }

  // KV dari sebelum perubahan ini: tanpa sebab dan teks alasan lama, jadi langkah umum seperti dulu.
  const kvLama = { 'sapa-whatsapp': { ...tanpaSebab(k['sapa-whatsapp']), alasan: 'WhatsApp 0/1 tersambung, OTP CashFlow ok, status bermasalah' } }
  const r = nilai(kvLama, [putaranIni['sehat sekali']], nanti)
  assert.equal(susunEmail(r, nanti, r.keadaan).teks.split('\n\n')[0], blok(LANGKAH_UMUM))
})

function tanpaSebab({ sebab, ...sisa }) {
  return sisa
}

test('sebab di KV tidak menambah jumlah tulis', () => {
  const T = Date.parse('2026-12-01T03:00:00Z')
  const iso = new Date(T).toISOString()
  const keadaan = {
    'sapa-whatsapp': { naik: false, gagal: 2, sejak: iso, alasan: 'x', sebab: { version_rejected: 1 }, diingatkan: iso },
  }
  // Masih mati dengan alasan lain sebelum waktu pengingat: keadaan persis sama, jadi KV tidak ditulis.
  const r = nilai(keadaan, [waSebab({ reconnecting: 2, logged_out: 1 })], T + 30 * 60_000)
  assert.deepEqual(r.ingat, [])
  assert.equal(JSON.stringify(r.keadaan), JSON.stringify(keadaan))
  // Target tanpa sebab (semua target lain) tidak mendapat field baru.
  const biasa = nilai({}, [LAIN, LAIN], T)
  assert.equal('sebab' in biasa.keadaan.a, false)
})

test('kabar stabil yang masih mati juga memakai langkah menurut alasan', () => {
  const e = susunEmail({ ...kosong, stabil: [{ ...waSebab({ replaced: 1 }), naik: false, lamaMs: JAM }] }, T0, {})
  assert.match(e.subjek, /^\[PENTING\] OTP CashFlow/)
  assert.equal(e.teks.split('\n\n')[0], blok(langkahDari('replaced')))
})

test('teks langkah ditulis pendek tanpa em-dash, titik koma, atau panah', () => {
  for (const { langkah } of [P, ...P.langkahSebab]) {
    assert.doesNotMatch(langkah, /[\u2014;\u2192]|->/)
    assert.ok(langkah.length <= 400, langkah)
  }
  // Repo ini publik, jadi pustaka di adaptor Sapa disebut umum saja.
  assert.match(langkahDari('version_rejected'), /menaikkan versi pustaka WhatsApp di adaptor\.$/)
})
