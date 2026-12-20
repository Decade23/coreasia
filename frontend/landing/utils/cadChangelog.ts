export type CadPlatformTag = 'macOS' | 'Windows' | 'Android' | 'Extension'

export interface CadChangelogEntry {
    version: string
    date: string
    platforms: CadPlatformTag[]
    summary: {
        id: string
        en: string
    }
    highlights: {
        id: string[]
        en: string[]
    }
}

/**
 * Public release history for CoreAsia Download Manager (/downloader/changelog).
 * Mirrors public release milestones without disclosing internal engine or third-party platform names.
 */
export const CAD_CHANGELOG: CadChangelogEntry[] = [
    {
        version: '1.0.0',
        date: '2026-12-19',
        platforms: ['Android'],
        summary: {
            id: 'Peluncuran CoreAsia Download Manager untuk Android 8.0+ (Direct APK) dengan lisensi Android mandiri (1 perangkat Android) dan pembaruan otomatis terverifikasi SHA-256.',
            en: 'Launch of CoreAsia Download Manager for Android 8.0+ (Direct APK) with a standalone Android license (1 Android device) and SHA-256 verified self-updates.',
        },
        highlights: {
            id: [
                'Aplikasi Android 8.0+ (arm64-v8a) kini tersedia sebagai Direct APK di coreasia.id lengkap dengan Share Sheet instan, Quick Grab (Tile & Notifikasi), Media Grabber 4 kategori, dan pembaruan mandiri terverifikasi SHA-256 serta tanda tangan APK.',
                'Hadir dengan Lisensi Android mandiri (1 perangkat Android, sekali bayar tanpa langganan, dapat dipindah 1 kali per 30 hari), terpisah dari Lisensi Desktop (1 Mac + 1 Windows).',
                'Dukungan masa tenggang luring (offline grace) 14 hari pada perangkat Android beserta revalidasi latar belakang otomatis.',
                'Halaman produk dan konsol admin diperbarui dengan deteksi OS Android otomatis, panduan pemasangan Direct APK, dan analitik perangkat lintas platform.',
            ],
            en: [
                'Android 8.0+ (arm64-v8a) app now available as a Direct APK from coreasia.id with instant Share Sheet capture, Quick Grab shortcuts, 4-category Media Grabber, and built-in SHA-256 plus APK signature self-updater.',
                'Ships with a standalone Android License (1 Android device, one-time payment with no subscription, transferable once every 30 days), separate from the Desktop License (1 Mac + 1 Windows).',
                'Includes a 14-day offline grace window on Android with automatic background license revalidation.',
                'Updated product page and admin console with automatic Android detection, Direct APK install guide, and cross-platform device analytics.',
            ],
        },
    },
    {
        version: '1.9.2',
        date: '2026-12-18',
        platforms: ['macOS', 'Windows', 'Extension'],
        summary: {
            id: 'Pengikatan perangkat Windows lebih stabil saat ganti Wi-Fi/VPN, sinkronisasi lisensi lintas platform, dan perbaikan ekstensi peramban.',
            en: 'More stable Windows device binding across Wi-Fi/VPN changes, cross-platform license polish, and browser extension reliability fixes.',
        },
        highlights: {
            id: [
                'Pengenal perangkat Windows kini membaca identitas sistem yang stabil sehingga ganti Wi-Fi, Ethernet, atau VPN tidak memicu konflik aktivasi (migrasi otomatis untuk pengguna v1.9.1 tanpa memakan kuota pindah perangkat).',
                'Email pengiriman lisensi kini menyertakan tautan unduhan lengkap beserta panduan aktivasi cepat.',
                'Perbaikan deteksi media dan pembersihan izin ekstensi pada Chrome, Edge, dan Firefox.',
                'Halaman panduan (FAQ) dan catatan rilis (Changelog) kini dapat diakses langsung dari coreasia.id.',
            ],
            en: [
                'Windows device activation now binds to a stable system identifier so switching Wi-Fi, Ethernet, or VPN no longer triggers false device conflicts (existing v1.9.1 installs migrate automatically without using your transfer quota).',
                'Purchase confirmation emails now include direct installer links along with quick-start guidance.',
                'Improved media detection and tightened extension permissions across Chrome, Edge, and Firefox.',
                'Added dedicated FAQ and public Changelog pages on coreasia.id.',
            ],
        },
    },
    {
        version: '1.9.1',
        date: '2026-08-15',
        platforms: ['macOS', 'Windows'],
        summary: {
            id: 'Dukungan lisensi ganda lintas platform macOS dan Windows, perbaikan buka otomatis saat login di macOS, dan tampilan installer Windows yang diperbarui.',
            en: 'Cross-platform licensing for macOS and Windows, fixed Launch at Login on macOS, and a refreshed Windows installer.',
        },
        highlights: {
            id: [
                'Dukungan aktivasi lintas sistem operasi dengan slot perangkat terpisah untuk macOS (Apple Silicon) dan Windows.',
                'Perbaikan opsi jalankan otomatis saat login di macOS.',
                'Installer Windows diperbarui dengan ikon CoreAsia dan alur pemasangan per-pengguna tanpa hak administrator.',
            ],
            en: [
                'Cross-platform activation with independent device slots for macOS (Apple Silicon) and Windows.',
                'Fixed Launch at Login behavior on macOS.',
                'Redesigned Windows installer featuring the CoreAsia icon and per-user installation without admin privileges.',
            ],
        },
    },
    {
        version: '1.9.0',
        date: '2026-07-23',
        platforms: ['macOS', 'Windows', 'Extension'],
        summary: {
            id: 'Tangkap file ekspor langsung dari peramban (Excel/Word), deteksi video instan saat menempel tautan, hingga 32 unduhan bersamaan, dan dialog unduhan yang lebih informatif.',
            en: 'Capture in-browser exports (Excel/Word) straight into CoreAsia, instant link detection on paste, up to 32 simultaneous downloads, and a richer download dialog.',
        },
        highlights: {
            id: [
                'Ekspor dokumen berbasis peramban (seperti file Excel atau Word) kini dapat ditangkap langsung ke antrean CoreAsia.',
                'Deteksi media otomatis berjalan seketika saat tautan ditempel ke aplikasi.',
                'Dukungan hingga 32 unduhan berjalan paralel dengan dialog konfirmasi yang menampilkan ukuran berkas dan lokasi simpan lengkap.',
                'Notifikasi selesai kini langsung membuka folder berkas saat diklik.',
            ],
            en: [
                'Capture in-browser document exports (such as Excel and Word files) directly into CoreAsia.',
                'Instant media detection the moment you paste a link into the app.',
                'Support for up to 32 simultaneous downloads plus an upgraded download dialog showing file size and full destination path.',
                'Completion notifications now open the destination folder on click.',
            ],
        },
    },
    {
        version: '1.8.1',
        date: '2026-07-21',
        platforms: ['macOS', 'Extension'],
        summary: {
            id: 'Ekstensi Firefox resmi tersedia di Mozilla Add-ons, pesan yang lebih jelas saat situs tidak didukung, dan pengerasan keamanan ekstensi.',
            en: 'Firefox extension now installs from Mozilla Add-ons, clearer unsupported-site feedback, and extension security hardening.',
        },
        highlights: {
            id: [
                'Ekstensi pendamping untuk Firefox kini tersedia resmi melalui Mozilla Add-ons.',
                'Pesan pemberitahuan yang lebih jelas ketika suatu halaman tidak menyediakan media yang dapat diunduh.',
                'Pengerasan komunikasi lokal antara ekstensi peramban dan aplikasi desktop.',
            ],
            en: [
                'Companion Firefox extension is now officially distributed via Mozilla Add-ons.',
                'Clearer feedback when a page does not expose downloadable media.',
                'Hardened local-only communication between the browser extension and the desktop app.',
            ],
        },
    },
    {
        version: '1.8.0',
        date: '2026-07-21',
        platforms: ['macOS', 'Extension'],
        summary: {
            id: 'Tabel unduhan dengan kolom yang bisa diubah lebarnya dan panel Properti, ukuran & pratinjau media di ekstensi, serta perbaikan otomatis berkas video yang korup.',
            en: 'Resizable download table columns and Properties view, file sizes and thumbnails inside the extension, and automatic repair for broken video files.',
        },
        highlights: {
            id: [
                'Lebar kolom tabel unduhan kini dapat disesuaikan dan dilengkapi jendela Properti detail.',
                'Ekstensi menampilkan ukuran berkas dan pratinjau gambar sebelum unduhan dimulai.',
                'Perbaikan otomatis struktur berkas video agar siap diputar di pemutar media standar.',
            ],
            en: [
                'Resizable columns in the downloads table plus a detailed Properties view.',
                'Extension popup now displays estimated file sizes and thumbnails before download.',
                'Automatic container repair for incomplete or malformed video files.',
            ],
        },
    },
    {
        version: '1.7.0',
        date: '2026-07-17',
        platforms: ['macOS', 'Extension'],
        summary: {
            id: 'Desain ulang ekstensi peramban, halaman Pengaturan dua kolom, kontrol duplikat dan coba-ulang otomatis.',
            en: 'Redesigned browser extension, two-column Settings layout, and duplicate & auto-retry controls.',
        },
        highlights: {
            id: [
                'Tampilan ekstensi peramban dirancang ulang agar lebih ringkas dan mudah dipindai.',
                'Halaman Pengaturan dua kolom dengan pengaturan penamaan duplikat dan percobaan ulang otomatis.',
                'Berbagai perbaikan stabilitas antrean unduhan.',
            ],
            en: [
                'Redesigned browser extension popup for faster scanning and one-click capture.',
                'Two-column Settings screen with duplicate handling and automatic retry controls.',
                'Multiple queue stability and usability improvements.',
            ],
        },
    },
    {
        version: '1.6.9',
        date: '2026-07-09',
        platforms: ['macOS', 'Extension'],
        summary: {
            id: 'Peningkatan keandalan dan keamanan: coba-ulang dengan resume yang lebih aman, dialog tangkap yang persisten, dan koneksi ekstensi lebih cepat.',
            en: 'Reliability and security hardening: safer retry with resume, persistent capture prompts, and faster extension connection.',
        },
        highlights: {
            id: [
                'Mekanisme coba-ulang menjaga progres resume sehingga unduhan besar tidak mengulang dari awal.',
                'Koneksi antara ekstensi dan aplikasi desktop lebih cepat dengan pesan galat yang lebih jelas.',
            ],
            en: [
                'Safer retry behavior preserving resume progress on interrupted downloads.',
                'Faster local extension handshake and clearer error descriptions.',
            ],
        },
    },
    {
        version: '1.6.8',
        date: '2026-07-09',
        platforms: ['macOS'],
        summary: {
            id: 'Validasi input mencegah unduhan macet, penjaga single-instance, fallback unduhan langsung lebih pintar, dan log galat lebih jelas.',
            en: 'Input validation prevents stuck downloads, single-instance guard, smarter direct-download fallback, and clearer error logs.',
        },
        highlights: {
            id: [
                'Penjaga single-instance mencegah dua proses aplikasi berjalan bertabrakan.',
                'Fallback unduhan langsung otomatis ketika tautan tidak memerlukan ekstraksi media.',
            ],
            en: [
                'Single-instance guard prevents duplicate background instances.',
                'Smarter direct-download fallback and clearer diagnostic error logs.',
            ],
        },
    },
    {
        version: '1.6.7',
        date: '2026-07-09',
        platforms: ['macOS'],
        summary: {
            id: 'Perbaikan inisialisasi mesin unduhan, peluncuran aplikasi lebih cepat dengan skeleton pemuatan, dan notifikasi pembaruan di dalam aplikasi.',
            en: 'Download engine startup fix, faster app launch with loading skeleton, and in-app update notifications.',
        },
        highlights: {
            id: [
                'Perbaikan kendala inisialisasi yang menyebabkan unduhan terakselerasi terhenti di 0%.',
                'Peluncuran awal lebih cepat disertai notifikasi ketika versi baru tersedia.',
            ],
            en: [
                'Fixed engine startup edge case where accelerated downloads stalled at 0%.',
                'Faster startup with loading skeleton and in-app update notifications.',
            ],
        },
    },
]
