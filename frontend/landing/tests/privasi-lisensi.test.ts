import { describe, expect, it } from 'vitest'
import {
    KEBIJAKAN_APLIKASI_DATA,
    cariKebijakanAplikasi,
    daftarKebijakanAplikasi,
} from '~/utils/kebijakan-aplikasi'
import {
    LISENSI_APLIKASI_DATA,
    cariLisensiAplikasi,
    daftarLisensiAplikasi,
} from '~/utils/lisensi-aplikasi'

describe('kebijakan privasi aplikasi Android', () => {
    it('memuat ketiga aplikasi kilat dengan paritas struktur ID dan EN', () => {
        const daftarId = daftarKebijakanAplikasi('id')
        const daftarEn = daftarKebijakanAplikasi('en')

        expect(daftarId.map((item) => item.slug)).toEqual(['rapikontak', 'berkaskilat', 'cetakkilat'])
        expect(daftarEn.map((item) => item.slug)).toEqual(['rapikontak', 'berkaskilat', 'cetakkilat'])

        for (const entry of KEBIJAKAN_APLIKASI_DATA) {
            expect(entry.lokal.id.bagian.length).toBe(entry.lokal.en.bagian.length)
            expect(entry.lokal.id.bagian.length).toBeGreaterThanOrEqual(7)
        }
    })

    it('menyeragamkan seksi Menghapus data, Data orang lain, dan Perubahan kebijakan pada ketiganya', () => {
        for (const slug of ['rapikontak', 'berkaskilat', 'cetakkilat'] as const) {
            const idPolicy = cariKebijakanAplikasi(slug, 'id')
            const enPolicy = cariKebijakanAplikasi(slug, 'en')

            expect(idPolicy).toBeDefined()
            expect(enPolicy).toBeDefined()

            const judulId = idPolicy!.bagian.map((b) => b.judul)
            const judulEn = enPolicy!.bagian.map((b) => b.judul)

            expect(judulId).toContain('Menghapus data')
            expect(judulId).toContain('Data orang lain')
            expect(judulId.some((j) => j.includes('Perubahan kebijakan'))).toBe(true)

            expect(judulEn).toContain('Deleting data')
            expect(judulEn).toContain('Other people data')
            expect(judulEn.some((j) => j.includes('Policy changes'))).toBe(true)

            const gabungId = idPolicy!.bagian.flatMap((b) => b.isi).join(' ')
            const gabungEn = enPolicy!.bagian.flatMap((b) => b.isi).join(' ')
            expect(gabungId).toContain('hello@coreasia.id')
            expect(gabungEn).toContain('hello@coreasia.id')
        }
    })

    it('menjaga istilah file untuk RapiKontak & CetakKilat serta berkas untuk BerkasKilat', () => {
        const rapi = cariKebijakanAplikasi('rapikontak', 'id')!
        const cetak = cariKebijakanAplikasi('cetakkilat', 'id')!
        const berkas = cariKebijakanAplikasi('berkaskilat', 'id')!

        const teksRapi = [rapi.judul, rapi.ringkasan, rapi.pembuka, ...rapi.bagian.flatMap((b) => [b.judul, ...b.isi])].join(' ')
        const teksCetak = [cetak.judul, cetak.ringkasan, cetak.pembuka, ...cetak.bagian.flatMap((b) => [b.judul, ...b.isi])].join(' ')
        const teksBerkas = [berkas.judul, berkas.ringkasan, berkas.pembuka, ...berkas.bagian.flatMap((b) => [b.judul, ...b.isi])].join(' ')

        expect(teksRapi.toLowerCase()).toContain('file')
        expect(teksRapi.toLowerCase()).not.toContain('berkas')

        expect(teksCetak.toLowerCase()).toContain('file')
        expect(teksCetak.toLowerCase()).not.toContain('berkas')

        expect(teksBerkas.toLowerCase()).toContain('berkas')
    })

    it('menjelaskan baris kaki versi gratis CetakKilat hanya untuk nota dan bukan resi kurir', () => {
        const cetakId = cariKebijakanAplikasi('cetakkilat', 'id')!
        const cetakEn = cariKebijakanAplikasi('cetakkilat', 'en')!

        const teksId = cetakId.bagian.flatMap((b) => b.isi).join(' ').toLowerCase()
        const teksEn = cetakEn.bagian.flatMap((b) => b.isi).join(' ').toLowerCase()

        expect(teksId).toContain('baris kaki')
        expect(teksId).toContain('hanya dipasang di bagian bawah nota')
        expect(teksId).toContain('resi kurir dicetak bersih tanpa baris kaki')

        expect(teksEn).toContain('footer line appears only at the bottom of store receipts')
        expect(teksEn).toContain('courier shipping labels print clean without any footer')
    })

    it('menghubungkan BerkasKilat ke halaman lisensi pihak ketiga', () => {
        const berkas = cariKebijakanAplikasi('berkaskilat', 'id')
        expect(berkas?.tautanLisensi).toBe('/lisensi/berkaskilat')
        expect(cariKebijakanAplikasi('tidak-ada', 'id')).toBeUndefined()
    })
})

describe('atribusi lisensi pihak ketiga aplikasi Android', () => {
    it('memuat seluruh 12 komponen OSS BerkasKilat beserta checksum model dan aset uji NASA', () => {
        expect(LISENSI_APLIKASI_DATA).toHaveLength(1)
        expect(daftarLisensiAplikasi('id')[0]?.slug).toBe('berkaskilat')

        const idData = cariLisensiAplikasi('berkaskilat', 'id')
        const enData = cariLisensiAplikasi('berkaskilat', 'en')

        expect(idData).toBeDefined()
        expect(enData).toBeDefined()
        expect(idData!.komponen).toHaveLength(12)
        expect(enData!.komponen).toHaveLength(12)

        const namaKomponen = idData!.komponen.map((k) => k.nama).join(' | ')
        expect(namaKomponen).toContain('MediaPipe')
        expect(namaKomponen).toContain('selfie_multiclass_256x256.tflite')
        expect(namaKomponen).toContain('PdfiumAndroidKt')
        expect(namaKomponen).toContain('PDFium')
        expect(namaKomponen).toContain('PdfBox-Android')
        expect(namaKomponen).toContain('Bouncy Castle')
        expect(namaKomponen).toContain('AndroidX')
        expect(namaKomponen).toContain('Compose Multiplatform')
        expect(namaKomponen).toContain('Kotlin')
        expect(namaKomponen).toContain('Google Play Billing')
        expect(namaKomponen).toContain('Guava')
        expect(namaKomponen).toContain('Protocol Buffers')

        expect(idData!.modelSha256).toBe('c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0')
        expect(idData!.asetPengujian).toHaveLength(3)
        expect(idData!.pemberitahuan.length).toBeGreaterThanOrEqual(6)
        expect(cariLisensiAplikasi('tidak-ada', 'id')).toBeUndefined()
    })
})
