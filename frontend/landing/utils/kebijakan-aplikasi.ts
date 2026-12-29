/**
 * Kebijakan privasi aplikasi Android CoreAsia (BerkasKilat, RapiKontak, CetakKilat).
 * Disinkronkan dari dokumen kebijakan resmi tiap repo aplikasi dengan struktur seragam
 * dan dukungan Bahasa Indonesia serta Bahasa Inggris.
 */

export type BahasaKebijakan = 'id' | 'en'

export interface BagianKebijakan {
    judul: string
    isi: string[]
}

export interface KontenKebijakanLokal {
    judul: string
    ringkasan: string
    pembuka: string
    bagian: BagianKebijakan[]
}

export interface DataKebijakanAplikasi {
    slug: 'rapikontak' | 'berkaskilat' | 'cetakkilat'
    nama: string
    packageId: string
    tautanLisensi?: string
    lokal: Record<BahasaKebijakan, KontenKebijakanLokal>
}

export interface KebijakanAplikasiTerjemahan {
    slug: DataKebijakanAplikasi['slug']
    nama: string
    packageId: string
    tautanLisensi?: string
    judul: string
    ringkasan: string
    pembuka: string
    bagian: BagianKebijakan[]
}

export const KEBIJAKAN_APLIKASI_DATA: readonly DataKebijakanAplikasi[] = [
    {
        slug: 'rapikontak',
        nama: 'RapiKontak',
        packageId: 'id.coreasia.rapikontak',
        lokal: {
            id: {
                judul: 'Kebijakan privasi RapiKontak',
                ringkasan: 'Rapikan daftar nomor telepon dan ekspor file VCF atau CSV tanpa izin internet.',
                pembuka: 'Berlaku sejak 29 Desember 2026 untuk aplikasi RapiKontak buatan PT Inti Asia Teknologi (CoreAsia).',
                bagian: [
                    {
                        judul: 'Data yang dipakai',
                        isi: [
                            'Aplikasi membaca file yang kamu pilih, teks yang kamu tempel, dan isi yang kamu kirim dari aplikasi lain. Isinya biasanya nama dan nomor telepon. Aplikasi tidak meminta izin membaca buku kontak, lokasi, kamera, atau mikrofon.',
                        ],
                    },
                    {
                        judul: 'Tempat data disimpan',
                        isi: [
                            'Daftar terakhir beserta perubahannya disimpan di HP kamu sampai kamu mengosongkannya, supaya pekerjaanmu tidak hilang saat aplikasi tertutup. Saat daftar diganti dengan yang baru, satu daftar sebelumnya ikut disimpan sampai kamu menghapusnya, mengekspor daftar yang baru, atau mengganti daftar lagi. Aplikasi lain tidak bisa membaca keduanya, dan keduanya tidak ikut cadangan HP. Aplikasi tidak punya izin internet, jadi isinya tidak dikirim ke kami atau ke pihak lain. Yang juga disimpan di HP hanya pilihan tampilan, pilihan bahasa, awalan nama, dan status Pro.',
                        ],
                    },
                    {
                        judul: 'File hasil',
                        isi: [
                            'File hasil dibuat saat kamu mengekspor. Salinan sementaranya dihapus saat aplikasi dibuka lagi atau saat daftar dikosongkan. File yang kamu simpan sendiri tetap ada sampai kamu hapus.',
                        ],
                    },
                    {
                        judul: 'Berbagi ke aplikasi lain',
                        isi: [
                            'Data keluar dari aplikasi hanya saat kamu memilih Bagikan, Simpan ke HP, Tambahkan ke Kontak, atau Ganti teks asal. Sesudah itu berlaku kebijakan privasi aplikasi tujuan.',
                        ],
                    },
                    {
                        judul: 'Pembelian',
                        isi: [
                            'Pembayaran Pro diproses Google Play. Kami tidak menerima nomor kartu atau data rekening kamu. Aplikasi hanya menerima bukti pembelian dari Google Play untuk membuka Pro.',
                        ],
                    },
                    {
                        judul: 'Menghapus data',
                        isi: [
                            'Hapus file dan kosongkan kolom teks di dalam aplikasi untuk menghapus daftar yang tersimpan. Ketuk Hapus di samping Buka daftar sebelumnya untuk menghapus daftar sebelumnya. Hapus aplikasinya untuk menghapus semuanya.',
                        ],
                    },
                    {
                        judul: 'Data orang lain',
                        isi: [
                            'Daftar yang kamu olah bisa berisi nomor orang lain. Pastikan kamu berhak memakainya.',
                        ],
                    },
                    {
                        judul: 'Perubahan kebijakan dan kontak',
                        isi: [
                            'Perubahan kebijakan ditulis di halaman ini dengan tanggal baru. Pertanyaan dapat dikirim ke hello@coreasia.id.',
                        ],
                    },
                ],
            },
            en: {
                judul: 'RapiKontak Privacy Policy',
                ringkasan: 'Clean up phone number lists and export VCF or CSV files with no internet permission.',
                pembuka: 'Effective December 29, 2026 for the RapiKontak Android app by PT Inti Asia Teknologi (CoreAsia).',
                bagian: [
                    {
                        judul: 'Data the app reads',
                        isi: [
                            'The app reads files you pick, text you paste, and content you send from other apps. These usually contain names and phone numbers. The app does not request permission to read your contacts, location, camera, or microphone.',
                        ],
                    },
                    {
                        judul: 'Where data is stored',
                        isi: [
                            'Your latest list and edits stay on your phone until you clear them, so your work is not lost if the app closes. When you replace it with a new list, one previous list stays saved until you delete it, export the new list, or replace it again. Other apps cannot read either list, and neither is included in phone backups. The app has no internet permission, so none of this content is sent to us or anyone else. The only other items stored on your phone are display theme, language choice, name prefix, and Pro status.',
                        ],
                    },
                    {
                        judul: 'Exported files',
                        isi: [
                            'Output files are created when you export. Temporary copies are deleted when you reopen the app or clear the list. Any file you save to your phone stays until you delete it.',
                        ],
                    },
                    {
                        judul: 'Sharing with other apps',
                        isi: [
                            'Data leaves the app only when you choose Share, Save to phone, Add to Contacts, or Replace original text. After that, the receiving app privacy policy applies.',
                        ],
                    },
                    {
                        judul: 'Purchases',
                        isi: [
                            'Pro purchases are processed by Google Play. We never receive your card number or bank details. The app only receives purchase proof from Google Play to unlock Pro.',
                        ],
                    },
                    {
                        judul: 'Deleting data',
                        isi: [
                            'Remove the loaded file and clear the text box inside the app to delete the saved list. Tap Delete next to Open previous list to erase the earlier list. Uninstall the app to remove everything stored inside it.',
                        ],
                    },
                    {
                        judul: 'Other people data',
                        isi: [
                            'Lists you process may include phone numbers belonging to other people. Make sure you have the right to use them.',
                        ],
                    },
                    {
                        judul: 'Policy changes and contact',
                        isi: [
                            'Policy changes are posted on this page with a new effective date. Send questions to hello@coreasia.id.',
                        ],
                    },
                ],
            },
        },
    },
    {
        slug: 'berkaskilat',
        nama: 'BerkasKilat',
        packageId: 'id.coreasia.berkaskilat',
        tautanLisensi: '/lisensi/berkaskilat',
        lokal: {
            id: {
                judul: 'Kebijakan privasi BerkasKilat',
                ringkasan: 'Kompres foto dan PDF, beri watermark KTP, serta ganti latar pas foto di HP tanpa izin internet.',
                pembuka: 'Berlaku sejak 29 Desember 2026 untuk aplikasi BerkasKilat buatan PT Inti Asia Teknologi (CoreAsia).',
                bagian: [
                    {
                        judul: 'Data yang dipakai',
                        isi: [
                            'Aplikasi membaca foto dan PDF yang kamu pilih atau kamu kirim dari aplikasi lain. Isinya bisa berupa KTP, ijazah, atau pas foto. Aplikasi tidak meminta izin membaca galeri, lokasi, kamera, kontak, atau mikrofon.',
                        ],
                    },
                    {
                        judul: 'Tempat data diproses',
                        isi: [
                            'Semua berkas diolah di HP kamu. Aplikasi tidak punya izin internet, jadi berkas itu tidak dikirim ke kami atau ke pihak lain.',
                        ],
                    },
                    {
                        judul: 'Mengganti latar pas foto',
                        isi: [
                            'Aplikasi mencari letak kepala dan memisahkan orang dari latar memakai MediaPipe buatan Google, yang berjalan di HP. Aplikasi tidak mengenali siapa orangnya dan tidak menyimpan ciri wajah. MediaPipe punya pencatat pemakaian bawaan, tetapi tanpa izin internet catatan itu tidak bisa dikirim lewat aplikasi ini.',
                        ],
                    },
                    {
                        judul: 'Data yang disimpan',
                        isi: [
                            'Salinan kerja dan hasil disimpan sementara di dalam aplikasi. Keduanya tetap ada saat kamu pindah ke aplikasi lain, juga bila Android menutup aplikasi ini di latar, supaya pekerjaanmu tidak hilang. Semuanya dihapus saat kamu mengosongkan daftar dan hasil. Bila kamu menutup layarnya, sisanya dihapus begitu aplikasi dibuka lagi. Sisa yang tertinggal tanpa ditutup dihapus saat aplikasi dibuka lagi sesudah 24 jam. Berkas yang kamu simpan ke HP tetap ada sampai kamu hapus. Pilihan tampilan, pilihan bahasa, tulisan watermark terakhir, profil watermark, dan status Pro tersimpan di HP ini.',
                        ],
                    },
                    {
                        judul: 'Keterangan di dalam foto',
                        isi: [
                            'Lokasi, waktu, dan jenis kamera yang menempel pada foto asal tidak ikut ke foto hasil. PDF yang ukurannya sudah di bawah batas, dan PDF yang digabung tanpa dijadikan gambar, disalin apa adanya termasuk keterangan di dalamnya.',
                        ],
                    },
                    {
                        judul: 'Berbagi ke aplikasi lain',
                        isi: [
                            'Berkas keluar dari aplikasi hanya saat kamu memilih Buka, Simpan, atau Bagikan. Sesudah itu berlaku kebijakan privasi aplikasi tujuan.',
                        ],
                    },
                    {
                        judul: 'Pembelian',
                        isi: [
                            'Pembayaran Pro diproses Google Play. Kami tidak menerima nomor kartu atau data rekening kamu. Aplikasi hanya menerima bukti pembelian dari Google Play untuk membuka Pro.',
                        ],
                    },
                    {
                        judul: 'Menghapus data',
                        isi: [
                            'Kosongkan daftar dan hasil di dalam aplikasi, atau hapus aplikasinya untuk menghapus semua yang tersimpan di dalamnya.',
                        ],
                    },
                    {
                        judul: 'Data orang lain',
                        isi: [
                            'Berkas yang kamu olah bisa berisi data orang lain. Pastikan kamu berhak memakainya.',
                        ],
                    },
                    {
                        judul: 'Perubahan kebijakan dan kontak',
                        isi: [
                            'Perubahan kebijakan ditulis di halaman ini dengan tanggal baru. Pertanyaan dapat dikirim ke hello@coreasia.id.',
                        ],
                    },
                ],
            },
            en: {
                judul: 'BerkasKilat Privacy Policy',
                ringkasan: 'Compress photos and PDFs, watermark ID cards, and change portrait photo backgrounds on your phone with no internet permission.',
                pembuka: 'Effective December 29, 2026 for the BerkasKilat Android app by PT Inti Asia Teknologi (CoreAsia).',
                bagian: [
                    {
                        judul: 'Data the app reads',
                        isi: [
                            'The app reads photos and PDFs you pick or share from other apps. These may include ID cards, diplomas, or portrait photos. The app does not request permission to access your gallery, location, camera, contacts, or microphone.',
                        ],
                    },
                    {
                        judul: 'Where data is processed',
                        isi: [
                            'All files are processed locally on your phone. The app has no internet permission, so your files are never sent to us or to any third party.',
                        ],
                    },
                    {
                        judul: 'Replacing ID photo backgrounds',
                        isi: [
                            'The app locates the head and separates the person from the background using Google MediaPipe running on your phone. The app does not identify who the person is and does not save facial features. MediaPipe includes built-in usage logging, but without internet permission those logs cannot leave this app.',
                        ],
                    },
                    {
                        judul: 'Data stored on your phone',
                        isi: [
                            'Working copies and output files are stored temporarily inside the app. Both stay available when you switch apps or when Android stops the app in the background, so your work is not lost. Everything is deleted when you clear the list and results. If you close the screen, leftovers are removed the next time you open the app. Any unclosed leftovers are deleted when the app opens again after 24 hours. Files you save to your phone stay until you delete them. Display theme, language choice, last watermark text, watermark profiles, and Pro status are stored on this phone.',
                        ],
                    },
                    {
                        judul: 'Metadata inside photos and PDFs',
                        isi: [
                            'Location, timestamp, and camera details embedded in the original photo are stripped from output photos. PDFs already under the target size, and PDFs merged without turning pages into images, are copied as is along with their embedded metadata.',
                        ],
                    },
                    {
                        judul: 'Sharing with other apps',
                        isi: [
                            'Files leave the app only when you choose Open, Save, or Share. After that, the receiving app privacy policy applies.',
                        ],
                    },
                    {
                        judul: 'Purchases',
                        isi: [
                            'Pro purchases are processed by Google Play. We never receive your card number or bank details. The app only receives purchase proof from Google Play to unlock Pro.',
                        ],
                    },
                    {
                        judul: 'Deleting data',
                        isi: [
                            'Clear the list and results inside the app, or uninstall the app to erase everything stored inside it.',
                        ],
                    },
                    {
                        judul: 'Other people data',
                        isi: [
                            'Files you process may contain personal data belonging to other people. Make sure you have the right to use them.',
                        ],
                    },
                    {
                        judul: 'Policy changes and contact',
                        isi: [
                            'Policy changes are posted on this page with a new effective date. Send questions to hello@coreasia.id.',
                        ],
                    },
                ],
            },
        },
    },
    {
        slug: 'cetakkilat',
        nama: 'CetakKilat',
        packageId: 'id.coreasia.cetakkilat',
        lokal: {
            id: {
                judul: 'Kebijakan privasi CetakKilat',
                ringkasan: 'Cetak resi kurir dan nota toko ke printer thermal Bluetooth tanpa izin internet.',
                pembuka: 'Berlaku sejak 29 Desember 2026 untuk aplikasi CetakKilat buatan PT Inti Asia Teknologi (CoreAsia).',
                bagian: [
                    {
                        judul: 'File dan nota',
                        isi: [
                            'Aplikasi hanya membaca file yang kamu pilih atau bagikan dari aplikasi lain. Salinannya disimpan sementara di dalam aplikasi selama belum selesai dicetak, lalu dihapus. Resi bisa memuat nama, alamat, dan nomor telepon pembeli, dan semuanya tetap di HP kamu.',
                            'Aplikasi tidak punya izin internet, jadi isi resi, nota, dan data toko tidak bisa dikirim ke mana pun dari aplikasi ini selain ke printer pilihan kamu.',
                        ],
                    },
                    {
                        judul: 'Data yang disimpan di HP',
                        isi: [
                            'Isi nota terakhir, nama toko, alamat, kalimat penutup, logo, daftar printer, pilihan tampilan, pilihan bahasa, setelan cetak, dan jumlah cetakan hari ini disimpan di dalam aplikasi. Semuanya tidak ikut dicadangkan ke akun Google.',
                        ],
                    },
                    {
                        judul: 'Bluetooth',
                        isi: [
                            'Izin Bluetooth dipakai untuk melihat perangkat yang sudah dipasangkan dan menyambung ke printer thermal yang kamu pilih. Aplikasi tidak mencari lokasi dan tidak memindai perangkat di sekitar.',
                        ],
                    },
                    {
                        judul: 'Pembelian',
                        isi: [
                            'Pembayaran Pro diproses Google Play. Kami tidak menerima nomor kartu atau data rekening kamu. Aplikasi hanya menerima bukti pembelian dari Google Play untuk membuka Pro.',
                            'Pada versi gratis, baris kaki CetakKilat hanya dipasang di bagian bawah nota, sedangkan resi kurir dicetak bersih tanpa baris kaki. Dengan Pro, nota ikut tercetak tanpa baris kaki tersebut.',
                        ],
                    },
                    {
                        judul: 'Menghapus data',
                        isi: [
                            'Kosongkan isi nota di dalam aplikasi untuk menghapus draf nota terakhir, atau hapus profil printer yang tidak lagi dipakai. Hapus aplikasinya untuk menghapus seluruh data toko, logo, daftar printer, dan setelan yang tersimpan di dalamnya.',
                        ],
                    },
                    {
                        judul: 'Data orang lain',
                        isi: [
                            'File resi dan nota yang kamu cetak bisa berisi nama, alamat, serta nomor telepon pembeli atau pihak lain. Pastikan kamu berhak memakainya.',
                        ],
                    },
                    {
                        judul: 'Perubahan kebijakan dan kontak',
                        isi: [
                            'Perubahan kebijakan ditulis di halaman ini dengan tanggal baru. Pertanyaan dapat dikirim ke hello@coreasia.id.',
                        ],
                    },
                ],
            },
            en: {
                judul: 'CetakKilat Privacy Policy',
                ringkasan: 'Print courier shipping labels and store receipts to Bluetooth thermal printers with no internet permission.',
                pembuka: 'Effective December 29, 2026 for the CetakKilat Android app by PT Inti Asia Teknologi (CoreAsia).',
                bagian: [
                    {
                        judul: 'Files and receipts',
                        isi: [
                            'The app only reads files you pick or share from other apps. Working copies stay inside the app until printing finishes, then are deleted. Shipping labels may contain buyer names, addresses, and phone numbers, and all of that stays on your phone.',
                            'The app has no internet permission, so shipping labels, receipts, and store details cannot be sent anywhere from this app other than to the printer you choose.',
                        ],
                    },
                    {
                        judul: 'Data stored on your phone',
                        isi: [
                            'Your latest receipt draft, store name, address, closing line, logo, printer list, display theme, language choice, print settings, and daily print count are stored inside the app. None of this data is backed up to a Google account.',
                        ],
                    },
                    {
                        judul: 'Bluetooth',
                        isi: [
                            'Bluetooth permission is used only to list already paired devices and connect to the thermal printer you choose. The app does not access your location and does not scan nearby devices.',
                        ],
                    },
                    {
                        judul: 'Purchases',
                        isi: [
                            'Pro purchases are processed by Google Play. We never receive your card number or bank details. The app only receives purchase proof from Google Play to unlock Pro.',
                            'In the free version, the CetakKilat footer line appears only at the bottom of store receipts, while courier shipping labels print clean without any footer. Pro removes that footer from store receipts as well.',
                        ],
                    },
                    {
                        judul: 'Deleting data',
                        isi: [
                            'Clear the receipt box inside the app to erase the latest draft, or remove any saved printer profile you no longer use. Uninstall the app to erase all stored shop details, logos, printer lists, and settings.',
                        ],
                    },
                    {
                        judul: 'Other people data',
                        isi: [
                            'Shipping label files and receipts you print may contain customer names, addresses, and phone numbers. Make sure you have the right to use them.',
                        ],
                    },
                    {
                        judul: 'Policy changes and contact',
                        isi: [
                            'Policy changes are posted on this page with a new effective date. Send questions to hello@coreasia.id.',
                        ],
                    },
                ],
            },
        },
    },
]

const normalisasiBahasa = (bahasa?: string): BahasaKebijakan => (bahasa === 'en' ? 'en' : 'id')

export const daftarKebijakanAplikasi = (bahasa?: string): KebijakanAplikasiTerjemahan[] => {
    const lang = normalisasiBahasa(bahasa)
    return KEBIJAKAN_APLIKASI_DATA.map((item) => ({
        slug: item.slug,
        nama: item.nama,
        packageId: item.packageId,
        tautanLisensi: item.tautanLisensi,
        ...item.lokal[lang],
    }))
}

export const cariKebijakanAplikasi = (
    slug: string,
    bahasa?: string,
): KebijakanAplikasiTerjemahan | undefined => {
    const lang = normalisasiBahasa(bahasa)
    const item = KEBIJAKAN_APLIKASI_DATA.find((entry) => entry.slug === slug)
    if (!item) return undefined
    return {
        slug: item.slug,
        nama: item.nama,
        packageId: item.packageId,
        tautanLisensi: item.tautanLisensi,
        ...item.lokal[lang],
    }
}

/** Ekspor kompatibilitas Bahasa Indonesia default. */
export const KEBIJAKAN_APLIKASI = daftarKebijakanAplikasi('id')
