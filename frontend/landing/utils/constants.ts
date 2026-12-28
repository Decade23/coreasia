/**
 * CoreAsia - Centralized Constants
 * Single source of truth untuk semua contact info, social links, dan konfigurasi bisnis.
 */

// ──────────────────────────────────────
// Contact Information
// ──────────────────────────────────────
export const CONTACT = {
    // Satu-satunya tempat nomor WhatsApp ditulis di seluruh landing. Semua tautan
    // (LINKS.whatsapp, buildWhatsAppUrl, structured data JSON-LD, footer) diturunkan
    // dari sini supaya pergantian nomor berikutnya cukup mengubah dua baris ini.
    /** WhatsApp number in international format (tanpa +) */
    whatsapp: '6285121533395',
    /** Display format untuk UI */
    whatsappDisplay: '+62 851-2153-3395',
    /** Primary email */
    email: 'hello@coreasia.id',
    /** Office location */
    location: 'Jakarta, Indonesia',
    /** Jam kerja */
    businessHours: 'Senin - Jumat, 09.00 - 17.00 WIB',
} as const

const WHATSAPP_BASE_URL = `https://wa.me/${CONTACT.whatsapp}`
/** Pesan dasar WhatsApp. Diekspor agar composables/useWhatsAppLink.ts bisa
 *  menambahinya keterangan halaman asal tanpa menduplikasi teksnya. */
export const WHATSAPP_DEFAULT_MESSAGE = 'Halo CoreAsia, saya ingin mengetahui lebih lanjut tentang produk dan layanan Anda.'

// ──────────────────────────────────────
// Generated URLs
// ──────────────────────────────────────
export const LINKS = {
    whatsapp: `${WHATSAPP_BASE_URL}?text=${encodeURIComponent(WHATSAPP_DEFAULT_MESSAGE)}`,
    email: `mailto:${CONTACT.email}`,
    linkedin: '',
    instagram: 'https://www.instagram.com/coreasia.id/',
} as const

// ──────────────────────────────────────
// Company Info
// ──────────────────────────────────────
export const COMPANY = {
    name: 'CoreAsia Teknologi',
    legalName: 'PT Inti Asia Teknologi',
    shortName: 'CoreAsia',
    tagline: 'Strategic Technology Partner',
    domain: 'coreasia.id',
    url: 'https://coreasia.id',
    description:
        'Ekosistem produk digital dan mitra teknologi strategis untuk sertifikasi, monitoring web, CRM, dan model pertumbuhan berbasis SaaS maupun venture.',
} as const

// Merchant of Record (penjual sah) untuk pembelian CoreAsia Download Manager.
// Sumber-tunggal — dirujuk via token {mor}/{morStatement} di konten legal
// (privacy/terms/refund). Ganti penyedia? cukup ubah di sini.
export const MERCHANT = {
    name: 'Gumroad',
    // Cara tagihan ini muncul di rekening pembeli (untuk mengenali charge).
    // TODO(owner): verifikasi descriptor Gumroad sebenarnya pada statement nyata.
    statement: 'GUMROAD.COM',
    // Halaman checkout produk (Gumroad custom domain). App desktop pakai URL yang sama (BUY_URL).
    buyUrl: 'https://getcadm.coreasia.id',
} as const

// Merchant of Record (penjual sah) untuk pembelian CoreAsia Mounter.
// Checkout Gumroad — harga IDR muncul otomatis saat checkout.
export const MOUNTER = {
    buyUrl: 'https://coreasia.gumroad.com/l/mounter?utm_source=coreasia.id&utm_medium=landing&utm_campaign=mounter-launch',
    // Unduhan app GRATIS (baca NTFS gratis + trial tulis 1 hari mulai di dalam app).
    // Pembelian Gumroad mengirim license key, BUKAN file app — jadi tombol "unduh"
    // memakai URL ini, tombol "beli" memakai buyUrl.
    downloadUrl: 'https://assets.coreasia.id/CoreAsia-Mounter.dmg',
    supportEmail: 'mailto:support@coreasia.id',
} as const

// LeadKu adalah aplikasi terpisah di subdomainnya sendiri. Halaman produk di sini
// berperan sebagai etalase; setiap ajakan bertindak harus punya jalan langsung ke
// aplikasinya, bukan berhenti di formulir kontak.
export const LEADKU = {
    appUrl: 'https://leadku.coreasia.id',
    // #harga adalah id section paket di landing LeadKu — mendarat langsung di harga.
    pricingUrl: 'https://leadku.coreasia.id/#harga',
    trialUrl: 'https://leadku.coreasia.id/auth/register',
} as const

// Unduhan installer CoreAsia Download Manager per-OS (di-host di R2/assets.coreasia.id).
// Halaman produk memilih otomatis via useOS().
export const DOWNLOADS = {
    mac: 'https://assets.coreasia.id/CoreAsia-Download-Manager.dmg',
    windows: 'https://assets.coreasia.id/CoreAsia-Download-Manager-Setup.exe',
    android: 'https://assets.coreasia.id/CoreAsia-Download-Manager.apk',
    androidPlayStore: 'https://play.google.com/store/apps/details?id=id.coreasia.downloader',
    windowsBeta: false,
    androidDirectApk: true,
} as const

// Harga lokal Indonesia (Mayar: QRIS, VA, E-Wallet) untuk CoreAsia Download Manager Desktop
// (1 Mac + 1 Windows). Hanya ditampilkan pada locale Bahasa Indonesia saat NUXT_PUBLIC_CAD_MAYAR_BUY_URL aktif.
export const CAD_CHECKOUT_ID = {
    launchPriceIdr: 249_000,
    launchPriceDisplay: 'Rp249.000',
    launchQuota: 50,
    normalPriceIdr: 299_000,
    normalPriceDisplay: 'Rp299.000',
    globalPriceUsd: 29,
    globalPriceDisplay: '$29',
} as const

// Harga terpisah khusus SKU Android standalone (`cad_android`: 1 perangkat Android).
// Terpusat di sini agar mudah disesuaikan sebelum publikasi live.
export const CAD_ANDROID_PRICING = {
    launchPriceIdr: 99_000,
    launchPriceDisplay: 'Rp99.000',
    launchQuota: 100,
    normalPriceIdr: 149_000,
    normalPriceDisplay: 'Rp149.000',
    globalPriceUsd: 12,
    globalPriceDisplay: '$12',
} as const

// Tautan halaman pendukung CoreAsia Download Manager.
export const CAD_LINKS = {
    product: '/products/downloader',
    faq: '/downloader/faq',
    changelog: '/downloader/changelog',
    recover: '/downloader/recover',
    checkout: '/downloader/checkout',
    privacy: '/downloader/privacy',
    terms: '/downloader/terms',
    refund: '/downloader/refund',
} as const

export const BRAND_ASSETS = {
    logo: '/logos/logo-512.png',
    logoWebp: '/logos/logo-512.webp',
    favicon: '/favicons/favicon-48.png',
    socialImage: '/social/og-image.webp',
    twitterImage: '/social/twitter-card.webp',
} as const

export const STRUCTURED_SAME_AS = [LINKS.instagram] as const

export const PRIMARY_SITE_LINKS = [
    { name: 'Portofolio', path: '/portfolio' },
    { name: 'Aplikasi Web Custom', path: '/layanan/jasa-pembuatan-aplikasi-web' },
    { name: 'Produk CoreAsia', path: '/products' },
    { name: 'Layanan Website', path: '/layanan/jasa-pembuatan-website' },
    { name: 'Pantau', path: '/products/pantau' },
    { name: 'LeadKu', path: '/products/leadku' },
    { name: 'Harga', path: '/pricing' },
    { name: 'Artikel', path: '/artikel' },
    { name: 'Tentang CoreAsia', path: '/about' },
    { name: 'Kontak', path: '/contact' },
    { name: 'FAQ', path: '/faq' },
] as const

// ──────────────────────────────────────
// Navigation Items (moved to navigation.ts for i18n support)
// ──────────────────────────────────────
// Note: NAV_ITEMS now imported from utils/navigation.ts

// ──────────────────────────────────────
// Helpers
// ──────────────────────────────────────

/** Build WhatsApp URL with pre-filled message */
export const buildWhatsAppUrl = (message?: string): string => {
    const cleanMessage = message?.trim()
    return cleanMessage ? `${WHATSAPP_BASE_URL}?text=${encodeURIComponent(cleanMessage)}` : LINKS.whatsapp
}

/** Build mailto URL with optional subject and body */
export const buildMailtoUrl = (subject?: string, body?: string): string => {
    const params = new URLSearchParams()
    if (subject) params.set('subject', subject)
    if (body) params.set('body', body)
    const qs = params.toString()
    return qs ? `${LINKS.email}?${qs}` : LINKS.email
}
