/**
 * Atribusi lisensi perangkat lunak pihak ketiga (OSS) untuk aplikasi Android CoreAsia.
 * Disinkronkan dari dokumen lisensi resmi repo aplikasi agar layar Pengaturan di dalam
 * aplikasi tetap minimalis sementara kepatuhan atribusi terbuka penuh di web.
 */

import type { BahasaKebijakan } from './kebijakan-aplikasi'

export interface TautanSumber {
    label: string
    url: string
}

export interface KomponenLisensi {
    nama: Record<BahasaKebijakan, string>
    versi: Record<BahasaKebijakan, string>
    lisensi: string
    sumber: TautanSumber[]
    catatan?: Record<BahasaKebijakan, string>
}

export interface PemberitahuanLisensi {
    id: string
    judul: string
    ringkas: Record<BahasaKebijakan, string>
    teks: string
    referensiUrl?: string
}

export interface AsetPengujian {
    berkas: string
    atribusi: string
}

export interface DataLisensiAplikasi {
    slug: 'berkaskilat'
    nama: string
    packageId: string
    tautanPrivasi: string
    diperbarui: Record<BahasaKebijakan, string>
    lokal: Record<
        BahasaKebijakan,
        {
            judul: string
            ringkasan: string
            pembuka: string
            judulKomponen: string
            pengantarKomponen: string
            judulModelDanTeknis: string
            catatanTeknis: string[]
            judulSubKomponenPdfium: string
            pengantarSubKomponenPdfium: string
            judulPemberitahuan: string
            pengantarPemberitahuan: string
            judulPengujian: string
            pengantarPengujian: string
            catatanPengujianTambahan: string
        }
    >
    modelCardUrl: string
    modelSha256: string
    komponen: KomponenLisensi[]
    subKomponenPdfium: string[]
    pemberitahuan: PemberitahuanLisensi[]
    asetPengujian: AsetPengujian[]
    sumberPengujianUrl: string
}

export const LISENSI_APLIKASI_DATA: readonly DataLisensiAplikasi[] = [
    {
        slug: 'berkaskilat',
        nama: 'BerkasKilat',
        packageId: 'id.coreasia.berkaskilat',
        tautanPrivasi: '/privasi/berkaskilat',
        diperbarui: {
            id: 'Diperbarui 29 Desember 2026',
            en: 'Updated December 29, 2026',
        },
        lokal: {
            id: {
                judul: 'Lisensi pihak ketiga BerkasKilat',
                ringkasan: 'Daftar pustaka sumber terbuka, model segmentasi pas foto, dan pemberitahuan hak cipta yang digunakan oleh aplikasi BerkasKilat.',
                pembuka: 'Halaman ini memuat atribusi perangkat lunak pihak ketiga dan model yang dibundel di dalam aplikasi BerkasKilat buatan PT Inti Asia Teknologi (CoreAsia).',
                judulKomponen: 'Komponen di dalam aplikasi',
                pengantarKomponen: 'Seluruh pustaka dan model di bawah ikut didistribusikan bersama paket aplikasi Android BerkasKilat dan berjalan lokal di perangkat tanpa izin internet.',
                judulModelDanTeknis: 'Verifikasi model dan catatan teknis',
                catatanTeknis: [
                    'Model segmentasi selfie_multiclass_256x256.tflite (float32) diunduh saat pengembangan dan dibundel di dalam paket aplikasi. Aplikasi tidak pernah mengunduh model dari internet.',
                    'MediaPipe sengaja ditahan di versi 1.0.0 karena sejak versi 1.1 pustakanya membawa mesin LLM yang tidak dipakai. Versi 1.0.0 mendukung halaman memori 16 KB dan membutuhkan Android 9 (API 28) ke atas karena memakai aligned_alloc.',
                    'PDFium dibundel karena pembaca PDF bawaan Android tidak menggambar cap dan tanda tangan, serta pada Android 14 ke bawah isian formulir juga hilang. PdfBox-Android dipakai untuk menggabung halaman PDF apa adanya tanpa merender ulang bila ukurannya sudah memenuhi batas.',
                ],
                judulSubKomponenPdfium: 'Bagian pihak ketiga di dalam PDFium dan MediaPipe',
                pengantarSubKomponenPdfium: 'PDFium dan MediaPipe turut memuat beberapa pustaka penyusun yang lisensi serta pemberitahuan hak ciptanya dihormati di halaman ini.',
                judulPemberitahuan: 'Teks pemberitahuan lisensi',
                pengantarPemberitahuan: 'Buka tiap bagian untuk membaca teks pemberitahuan hak cipta dan ketentuan lisensi utama.',
                judulPengujian: 'Bahan pengujian (tidak ikut di dalam aplikasi)',
                pengantarPengujian: 'Foto contoh berikut hanya dipakai pada pengujian otomatis selama pengembangan dan tidak dibundel ke dalam aplikasi rilis. Seluruhnya berasal dari arsip resmi NASA (domain publik di Amerika Serikat).',
                catatanPengujianTambahan: 'Berkas uji lainnya dibuat sendiri oleh tim CoreAsia, termasuk contoh formulir PDF uji. Pengujian otomatis menggunakan JUnit (EPL 1.0) dan AndroidX Test (Apache License 2.0).',
            },
            en: {
                judul: 'BerkasKilat Third-Party Licenses',
                ringkasan: 'Open-source libraries, portrait segmentation model, and copyright notices used in the BerkasKilat Android app.',
                pembuka: 'This page lists the third-party software components, machine learning model, and license notices bundled in BerkasKilat by PT Inti Asia Teknologi (CoreAsia).',
                judulKomponen: 'Bundled components',
                pengantarKomponen: 'Every library and model listed below is packaged with the BerkasKilat Android app and runs locally on your phone with no internet permission.',
                judulModelDanTeknis: 'Model verification and technical notes',
                catatanTeknis: [
                    'The selfie_multiclass_256x256.tflite (float32) segmentation model is downloaded during development and bundled inside the app package. The app never downloads models from the internet.',
                    'MediaPipe is intentionally pinned at 1.0.0 because version 1.1 and later bundle an unused LLM engine. Version 1.0.0 supports 16 KB memory pages and requires Android 9 (API 28) or newer because it uses aligned_alloc.',
                    'PDFium is bundled because Android built-in PDF rendering skips stamps and signatures, and on Android 14 and earlier it also drops form field values. PdfBox-Android is used to merge PDF pages as is when they already fit the target file size.',
                ],
                judulSubKomponenPdfium: 'Embedded components inside PDFium and MediaPipe',
                pengantarSubKomponenPdfium: 'PDFium and MediaPipe include upstream third-party libraries whose copyright and license notices are credited here.',
                judulPemberitahuan: 'License notices',
                pengantarPemberitahuan: 'Expand any entry below to view the upstream copyright notice and applicable license terms.',
                judulPengujian: 'Test assets only (not bundled in the app)',
                pengantarPengujian: 'The sample photos below are used strictly in automated tests during development and are excluded from the release app. All three come from official NASA archives (US public domain).',
                catatanPengujianTambahan: 'Other test documents are authored internally by CoreAsia, including sample PDF forms. Automated tests rely on JUnit (EPL 1.0) and AndroidX Test (Apache License 2.0).',
            },
        },
        modelCardUrl: 'https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Multiclass%20Segmentation.pdf',
        modelSha256: 'c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0',
        komponen: [
            {
                nama: {
                    id: 'MediaPipe Tasks Vision dan Tasks Core',
                    en: 'MediaPipe Tasks Vision and Tasks Core',
                },
                versi: { id: '1.0.0', en: '1.0.0' },
                lisensi: 'Apache License 2.0',
                sumber: [{ label: 'github.com/google-ai-edge/mediapipe', url: 'https://github.com/google-ai-edge/mediapipe' }],
            },
            {
                nama: {
                    id: 'Model selfie_multiclass_256x256.tflite (float32)',
                    en: 'Model selfie_multiclass_256x256.tflite (float32)',
                },
                versi: { id: '10 Mei 2023', en: 'May 10, 2023' },
                lisensi: 'Apache License 2.0',
                sumber: [
                    {
                        label: 'storage.googleapis.com/mediapipe-models',
                        url: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
                    },
                ],
            },
            {
                nama: {
                    id: 'PdfiumAndroidKt',
                    en: 'PdfiumAndroidKt',
                },
                versi: { id: '2.0.3', en: '2.0.3' },
                lisensi: 'Apache License 2.0',
                sumber: [{ label: 'github.com/johngray1965/PdfiumAndroidKt', url: 'https://github.com/johngray1965/PdfiumAndroidKt' }],
            },
            {
                nama: {
                    id: 'PDFium (dibawa PdfiumAndroidKt)',
                    en: 'PDFium (bundled via PdfiumAndroidKt)',
                },
                versi: { id: 'Mengikuti PdfiumAndroidKt 2.0.3', en: 'Bundled with PdfiumAndroidKt 2.0.3' },
                lisensi: 'BSD 3-Clause & Apache License 2.0',
                sumber: [{ label: 'pdfium.googlesource.com/pdfium', url: 'https://pdfium.googlesource.com/pdfium' }],
            },
            {
                nama: {
                    id: 'PdfBox-Android',
                    en: 'PdfBox-Android',
                },
                versi: { id: '2.0.27.0', en: '2.0.27.0' },
                lisensi: 'Apache License 2.0',
                sumber: [{ label: 'github.com/TomRoush/PdfBox-Android', url: 'https://github.com/TomRoush/PdfBox-Android' }],
            },
            {
                nama: {
                    id: 'Bouncy Castle (dibawa PdfBox-Android)',
                    en: 'Bouncy Castle (bundled via PdfBox-Android)',
                },
                versi: { id: '1.72', en: '1.72' },
                lisensi: 'MIT License',
                sumber: [{ label: 'bouncycastle.org', url: 'https://www.bouncycastle.org' }],
            },
            {
                nama: {
                    id: 'AndroidX (Core, Activity, Lifecycle, ExifInterface)',
                    en: 'AndroidX (Core, Activity, Lifecycle, ExifInterface)',
                },
                versi: {
                    id: 'Core 1.16.0, Activity 1.10.1, Lifecycle 2.11.0, ExifInterface 1.4.2',
                    en: 'Core 1.16.0, Activity 1.10.1, Lifecycle 2.11.0, ExifInterface 1.4.2',
                },
                lisensi: 'Apache License 2.0',
                sumber: [{ label: 'developer.android.com/jetpack/androidx', url: 'https://developer.android.com/jetpack/androidx' }],
            },
            {
                nama: {
                    id: 'Compose Multiplatform',
                    en: 'Compose Multiplatform',
                },
                versi: { id: '1.13.0', en: '1.13.0' },
                lisensi: 'Apache License 2.0',
                sumber: [{ label: 'github.com/JetBrains/compose-multiplatform', url: 'https://github.com/JetBrains/compose-multiplatform' }],
            },
            {
                nama: {
                    id: 'Kotlin, kotlinx.coroutines, kotlinx.serialization',
                    en: 'Kotlin, kotlinx.coroutines, kotlinx.serialization',
                },
                versi: {
                    id: 'Kotlin 2.5.0, Coroutines 1.11.0, Serialization 1.13.0',
                    en: 'Kotlin 2.5.0, Coroutines 1.11.0, Serialization 1.13.0',
                },
                lisensi: 'Apache License 2.0',
                sumber: [{ label: 'github.com/Kotlin', url: 'https://github.com/Kotlin' }],
            },
            {
                nama: {
                    id: 'Google Play Billing',
                    en: 'Google Play Billing',
                },
                versi: { id: '9.1.0', en: '9.1.0' },
                lisensi: 'Android SDK License',
                sumber: [{ label: 'developer.android.com/google/play/billing', url: 'https://developer.android.com/google/play/billing' }],
            },
            {
                nama: {
                    id: 'Guava dan Flogger (dibawa MediaPipe)',
                    en: 'Guava and Flogger (bundled via MediaPipe)',
                },
                versi: { id: '27.0.1 dan 0.6', en: '27.0.1 and 0.6' },
                lisensi: 'Apache License 2.0',
                sumber: [
                    { label: 'github.com/google/guava', url: 'https://github.com/google/guava' },
                    { label: 'github.com/google/flogger', url: 'https://github.com/google/flogger' },
                ],
            },
            {
                nama: {
                    id: 'Protocol Buffers javalite (dibawa MediaPipe)',
                    en: 'Protocol Buffers javalite (bundled via MediaPipe)',
                },
                versi: { id: '4.26.1', en: '4.26.1' },
                lisensi: 'BSD 3-Clause License',
                sumber: [{ label: 'github.com/protocolbuffers/protobuf', url: 'https://github.com/protocolbuffers/protobuf' }],
            },
        ],
        subKomponenPdfium: [
            'FreeType (FreeType Project License)',
            'libjpeg-turbo & Independent JPEG Group (BSD 3-Clause / IJG / zlib)',
            'OpenJPEG (BSD 2-Clause)',
            'Little CMS (MIT License)',
            'ICU / ICU4C (Unicode License)',
            'zlib (zlib License)',
            'Anti-Grain Geometry 2.3 (Permissive Notice)',
            'fast_float (MIT License)',
            'simdutf (Apache License 2.0 / MIT)',
            'Abseil, BoringSSL, Brotli, Eigen 3, FlatBuffers, HighwayHash, TensorFlow Lite (MediaPipe upstream)',
        ],
        pemberitahuan: [
            {
                id: 'apache-2',
                judul: 'Apache License 2.0',
                ringkas: {
                    id: 'Berlaku untuk MediaPipe, model segmentasi, PdfiumAndroidKt, PdfBox-Android, AndroidX, Compose Multiplatform, Kotlin, Guava, dan Flogger.',
                    en: 'Applies to MediaPipe, segmentation model, PdfiumAndroidKt, PdfBox-Android, AndroidX, Compose Multiplatform, Kotlin, Guava, and Flogger.',
                },
                referensiUrl: 'https://www.apache.org/licenses/LICENSE-2.0',
                teks: `Apache License, Version 2.0, January 2004
http://www.apache.org/licenses/

Licensed under the Apache License, Version 2.0 (the "License"). You may not use these components except in compliance with the License. You may obtain a copy of the License at:

https://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for the specific language governing permissions and limitations under the License.`,
            },
            {
                id: 'pdfium',
                judul: 'PDFium (BSD 3-Clause)',
                ringkas: {
                    id: 'Hak cipta 2014 The PDFium Authors, dibundel melalui PdfiumAndroidKt.',
                    en: 'Copyright 2014 The PDFium Authors, bundled via PdfiumAndroidKt.',
                },
                referensiUrl: 'https://pdfium.googlesource.com/pdfium/+/refs/heads/main/LICENSE',
                teks: `Copyright 2014 The PDFium Authors

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
3. Neither the name of Google Inc. nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES, LOSS OF USE, DATA, OR PROFITS, OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`,
            },
            {
                id: 'bouncycastle',
                judul: 'Bouncy Castle (MIT License)',
                ringkas: {
                    id: 'Hak cipta 2000-2022 The Legion of the Bouncy Castle Inc., dibundel melalui PdfBox-Android.',
                    en: 'Copyright 2000-2022 The Legion of the Bouncy Castle Inc., bundled via PdfBox-Android.',
                },
                referensiUrl: 'https://www.bouncycastle.org/about/license/',
                teks: `Copyright (c) 2000-2022 The Legion of the Bouncy Castle Inc. (https://www.bouncycastle.org)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`,
            },
            {
                id: 'protobuf',
                judul: 'Protocol Buffers (BSD 3-Clause)',
                ringkas: {
                    id: 'Hak cipta 2008 Google Inc., dibawa oleh MediaPipe.',
                    en: 'Copyright 2008 Google Inc., bundled via MediaPipe.',
                },
                referensiUrl: 'https://github.com/protocolbuffers/protobuf/blob/main/LICENSE',
                teks: `Copyright 2008 Google Inc. All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
3. Neither the name of Google Inc. nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES, LOSS OF USE, DATA, OR PROFITS, OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`,
            },
            {
                id: 'pdfium-sub',
                judul: 'FreeType, OpenJPEG, zlib, Anti-Grain Geometry, Little CMS, libjpeg-turbo',
                ringkas: {
                    id: 'Pemberitahuan komponen inti di dalam PDFium (termasuk FreeType, OpenJPEG, zlib, AGG, Little CMS, dan libjpeg-turbo).',
                    en: 'Core third-party notices embedded inside PDFium (including FreeType, OpenJPEG, zlib, AGG, Little CMS, and libjpeg-turbo).',
                },
                teks: `Portions of this software are copyright (C) 1996-2002, 2006 The FreeType Project (www.freetype.org). All rights reserved.

Anti-Grain Geometry - Version 2.3
Copyright (C) 2002-2005 Maxim Shemanarev. Permission to copy, use, modify, sell and distribute this software is granted provided this copyright notice appears in all copies.

zlib
Copyright (C) 1995-2026 Jean-loup Gailly and Mark Adler. Provided as-is without any express or implied warranty.

OpenJPEG
Copyright (c) 2002-2014, Universite catholique de Louvain (UCL), Belgium. Copyright (c) 2008, 2011-2012, Centre National d'Etudes Spatiales (CNES), France. Licensed under BSD 2-Clause.

Little CMS
Copyright (c) 1998-2024 Marti Maria Saguer. Licensed under the MIT License.

libjpeg-turbo & Independent JPEG Group
Includes software based in part on the work of the Independent JPEG Group (IJG), BSD 3-Clause, and zlib licenses.

fast_float
Copyright (c) 2021 The fast_float authors. Licensed under the MIT License.`,
            },
            {
                id: 'android-sdk',
                judul: 'Android SDK License (Google Play Billing)',
                ringkas: {
                    id: 'Berlaku untuk pustaka Google Play Billing yang menangani pembelian Pro melalui Google Play.',
                    en: 'Applies to the Google Play Billing library used to process Pro purchases through Google Play.',
                },
                referensiUrl: 'https://developer.android.com/studio/terms',
                teks: `Google Play Billing Library is governed by the Android Software Development Kit License Agreement published by Google LLC at https://developer.android.com/studio/terms.`,
            },
        ],
        asetPengujian: [
            { berkas: 'orang-rambut-lurus.jpg', atribusi: 'NASA ID: jsc2019e026848_alt' },
            { berkas: 'orang-rambut-ikal.jpg', atribusi: 'NASA ID: jsc2009e031388' },
            { berkas: 'orang-seluruh-badan.jpg', atribusi: 'NASA ID: jsc2026e035015_alt' },
        ],
        sumberPengujianUrl: 'https://images.nasa.gov',
    },
]

const normalisasiBahasa = (bahasa?: string): BahasaKebijakan => (bahasa === 'en' ? 'en' : 'id')

export const daftarLisensiAplikasi = (bahasa?: string) => {
    const lang = normalisasiBahasa(bahasa)
    return LISENSI_APLIKASI_DATA.map((item) => ({
        slug: item.slug,
        nama: item.nama,
        packageId: item.packageId,
        tautanPrivasi: item.tautanPrivasi,
        diperbarui: item.diperbarui[lang],
        ...item.lokal[lang],
        jumlahKomponen: item.komponen.length,
    }))
}

export const cariLisensiAplikasi = (slug: string, bahasa?: string) => {
    const lang = normalisasiBahasa(bahasa)
    const item = LISENSI_APLIKASI_DATA.find((entry) => entry.slug === slug)
    if (!item) return undefined

    return {
        slug: item.slug,
        nama: item.nama,
        packageId: item.packageId,
        tautanPrivasi: item.tautanPrivasi,
        diperbarui: item.diperbarui[lang],
        ...item.lokal[lang],
        modelCardUrl: item.modelCardUrl,
        modelSha256: item.modelSha256,
        komponen: item.komponen.map((k) => ({
            nama: k.nama[lang],
            versi: k.versi[lang],
            lisensi: k.lisensi,
            sumber: k.sumber,
            catatan: k.catatan?.[lang],
        })),
        subKomponenPdfium: item.subKomponenPdfium,
        pemberitahuan: item.pemberitahuan.map((p) => ({
            id: p.id,
            judul: p.judul,
            ringkas: p.ringkas[lang],
            teks: p.teks,
            referensiUrl: p.referensiUrl,
        })),
        asetPengujian: item.asetPengujian,
        sumberPengujianUrl: item.sumberPengujianUrl,
    }
}
