import { computed, createSSRApp, h, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PERIODE_GERAI, keRingkasGerai } from '../../adapters/cashflowGerai'
import { GalatAdmin, petakanGalat } from '../../composables/cashflow/useCashflowAdmin'
import { KAMUS_CASHFLOW } from '../../composables/cashflow/useCashflowI18n'
import { adaMigrasi, fungsiTerakhir, parameterFungsi } from './migrasi'

const NAMA_RPC = 'admin_gerai_ringkas'
const jawaban = {
  hari_ini: '2026-11-28', dari: '2026-10-29', sampai: '2026-11-27', zona: 'Asia/Jakarta',
  gerai: {
    jumlah: '12', aktif: 10, berlaku: 8,
    ragam: [{ ragam: 'laundry', status: 'siap', jumlah: 12, aktif: 10, berlaku: 8 }],
    paket: [{ status: 'aktif', sumber: 'play', jumlah: 8, berlaku: 8 }],
  },
  minat: { orang: 4, ragam: [{ ragam: 'laundry', jumlah: 3 }] },
  pesanan: { jumlah: 21, batal: 2 }, lacak: { dibuka: 9 }, nilai: { jumlah: 6, rata: '4.75' },
  harian: [{ tanggal: '2026-11-27', pesanan: 2, lacak_dibuka: 1 }, { tanggal: '2026-11-26', pesanan: 0, lacak_dibuka: 0 }],
}

describe('laporan Gerai', () => {
  it('menyambungkan angka minat ke jenis yang sama dan memakai jumlah orang keseluruhan dari server', () => {
    const ringkas = keRingkasGerai(jawaban)
    expect(ringkas).toMatchObject({
      gerai: 12, aktif: 10, berlaku: 8, minat: 4, pesanan: 21, batal: 2, dibuka: 9, nilai: 6, rata: 4.75,
    })
    expect(ringkas.ragam).toHaveLength(8)
    expect(ringkas.ragam[0]).toEqual({ ragam: 'laundry', status: 'siap', jumlah: 12, aktif: 10, berlaku: 8, minat: 3 })
    expect(ringkas.harian[1]).toMatchObject({ pesanan: 0, dibuka: 0 })
  })

  it('membuang identitas yang tidak ada dalam kontrak, juga pada kode dan tanggal yang rusak', () => {
    const privat = 'nama pembeli sintetis'
    const ringkas = keRingkasGerai({
      ...jawaban,
      gerai: { ...jawaban.gerai, nama: privat, paket: [{ status: privat, sumber: privat, jumlah: -1 }] },
      nilai: { jumlah: '3.5', rata: 6 },
      harian: [{ tanggal: privat, nama: privat }],
    })
    expect(JSON.stringify(ringkas)).not.toContain(privat)
    expect(ringkas.paket).toEqual([{ status: 'lain', sumber: 'lain', jumlah: 0, berlaku: 0 }])
    expect(ringkas.harian).toEqual([])
    expect(ringkas).toMatchObject({ nilai: 0, rata: null })
  })

  it('membedakan RPC hilang dari izin kurang atau kegagalan di fungsi lain', () => {
    expect(petakanGalat({ code: 'PGRST202' }, NAMA_RPC).jenis).toBe('belum-aktif')
    expect(petakanGalat({ code: '42883', message: 'function public.admin_gerai_ringkas(integer) does not exist' }, NAMA_RPC).jenis).toBe('belum-aktif')
    expect(petakanGalat({ code: '42883', message: 'function public.fungsi_lain() does not exist' }, NAMA_RPC).jenis).toBe('lain')
    expect(petakanGalat({ code: '42501', hint: 'izin-kurang' }, NAMA_RPC).jenis).toBe('izin')
  })
})

const adaGerai = adaMigrasi && (() => { try { fungsiTerakhir(NAMA_RPC); return true } catch { return false } })()
it.skipIf(!adaGerai)('pilihan rentang, izin, dan argumen sesuai kontrak migrasi Gerai', () => {
  expect(parameterFungsi(NAMA_RPC)).toEqual([{ nama: 'p_hari', bawaan: true }])
  const { badan } = fungsiTerakhir(NAMA_RPC)
  expect(badan).toContain("konsol_boleh('cashflow:view')")
  const rentang = badan.match(/v_hari < (\d+) or v_hari > (\d+)/)
  expect(rentang).not.toBeNull()
  expect(PERIODE_GERAI.map(Number).every(n => n >= Number(rentang?.[1]) && n <= Number(rentang?.[2]))).toBe(true)
  expect(badan).toContain("'lacak_dibuka'")
  expect(badan).toContain("'Asia/Jakarta'")
})

let bahasa: 'id' | 'en' = 'id'
const tcf = (jalur: string) => jalur.split('.').reduce<unknown>(
  (a, k) => a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined, KAMUS_CASHFLOW[bahasa],
)
const galat = ref<GalatAdmin | null>(null)
const pesanGalat = computed(() => galat.value ? 'Pesan galat' : null)
vi.stubGlobal('useCashflowI18n', () => ({ tcf, bahasa: computed(() => bahasa) }))
vi.stubGlobal('useConsoleI18n', () => ({ tc: () => 'CashFlow' }))
vi.stubGlobal('useCashflowAdmin', () => ({}))
vi.stubGlobal('useCashflowMuat', () => ({ galat, pesanGalat, memuat: ref(true), batal: () => {} }))
vi.stubGlobal('useCashflowQuery', () => ({ nilai: ref({ hari: '30' }) }))
vi.stubGlobal('useConsoleRemah', () => ({ pasang: () => {} }))
vi.stubGlobal('definePageMeta', () => {})
for (const [nama, hal] of Object.entries({ computed, shallowRef, watch, onMounted, onBeforeUnmount })) vi.stubGlobal(nama, hal)
const { default: Gerai } = await import('../../pages/console/cashflow/gerai.vue')
const { default: Isi } = await import('../../components/cashflow/CashflowGeraiRingkas.vue')
const { default: Tabel } = await import('../../components/cashflow/CashflowTabel.vue')
const render = (komponen: Component, props: Record<string, unknown> = {}) => {
  const app = createSSRApp({ render: () => h(komponen, props) })
  app.component('Icon', { render: () => h('i') })
  app.component('ConsolePageHeader', { render: () => h('header') })
  app.component('CashflowNav', { render: () => h('nav') })
  app.component('CashflowSegmen', { render: () => h('div') })
  app.component('CashflowIzinKurang', { render: () => h('div', { 'data-uji': 'izin-kurang' }) })
  app.component('CashflowKeadaan', {
    props: ['jenis'], render(this: { jenis: string }) { return h('div', { 'data-jenis': this.jenis }) },
  })
  app.component('CashflowKeadaanKosong', {
    props: ['pesan'], render(this: { pesan: string }) { return h('div', this.pesan) },
  })
  app.component('CashflowStatTile', {
    props: ['label', 'nilai'], render(this: { label: string; nilai: string }) { return h('div', `${this.label} ${this.nilai}`) },
  })
  app.component('CashflowGeraiRingkas', Isi)
  app.component('CashflowTabel', Tabel)
  return renderToString(app)
}

afterEach(() => { bahasa = 'id'; galat.value = null })

it('menampilkan ringkasan, tabel harian, dan paket dalam dua bahasa', async () => {
  const id = await render(Isi, { ringkas: keRingkasGerai(jawaban) })
  expect(id).toContain('Hari ini · WIB')
  expect(id).toContain('28 Nov 2026')
  expect(id).toContain('Paket berlaku 8')
  expect(id).toContain('Tautan dibuka pertama kali 9')
  expect(id).toContain('Nilai pembeli 4,75')
  expect(id).toContain('Google Play')
  expect(id).toContain('<summary')
  expect(id).not.toContain('gerai.kesiapan.')
  bahasa = 'en'
  expect(await render(Isi, { ringkas: keRingkasGerai(null) })).toContain('No subscriptions yet.')
})

it('memilih tampilan yang tepat untuk server lama, izin kurang, galat umum, dan permintaan yang masih berjalan', async () => {
  galat.value = petakanGalat({ code: 'PGRST202' }, NAMA_RPC)
  const lama = await render(Gerai)
  expect(lama).toContain('Laporan Gerai belum berlaku.')
  expect(lama).not.toContain('data-jenis="galat"')
  galat.value = new GalatAdmin('izin', 'Gagal', 'izin-kurang')
  expect(await render(Gerai)).toContain('data-uji="izin-kurang"')
  galat.value = new GalatAdmin('lain', 'Gagal')
  expect(await render(Gerai)).toContain('data-jenis="galat"')
  galat.value = null
  expect(await render(Gerai)).toContain('data-jenis="memuat"')
})
