// https://nuxt.com/docs/api/configuration/nuxt-config
/* Header keamanan dasar + header console (X-Frame-Options DENY, COOP
   same-origin, noindex). Alasannya ada di berkas itu; diuji di
   tests/konsol/csp.test.ts. */
import { HEADER_KEAMANAN_DASAR, HEADER_KONSOL } from './server/lib/konsol/header'
/* Tembolok /_nuxt di Vercel: lihat kait 'nitro:init' di bawah. */
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { amankanTembolokAset } from './server/lib/aset/rute-vercel'
import { BRAND_ASSETS, COMPANY, CONTACT, STRUCTURED_SAME_AS } from './utils/constants'
import { ALL_PRERENDERED_OG_PAGE_ROUTES } from './utils/og-catalog'
import { publicCanonical, publicLocales } from './utils/public-seo'
import { skripPulihChunk } from './utils/pulih-chunk'
import { websiteChatOrigin } from './utils/website-chat'

const RESVG_WASM_SRC = resolve('./node_modules/@resvg/resvg-wasm/index_bg.wasm')
const RESVG_STAGE_DEST = resolve('./server/assets/og/resvg-wasm.bin')
const ARTICLE_SOCIAL_SRC_DIR = resolve('./public/social/articles')
const ARTICLE_STAGE_DEST_DIR = resolve('./server/assets/og/articles')
const stageResvgWasm = () => {
    mkdirSync(resolve('./server/assets/og'), { recursive: true })
    copyFileSync(RESVG_WASM_SRC, RESVG_STAGE_DEST)
    mkdirSync(ARTICLE_STAGE_DEST_DIR, { recursive: true })
    for (const entry of readdirSync(ARTICLE_SOCIAL_SRC_DIR)) {
        if (/^[a-z0-9-]+\.jpg$/.test(entry)) {
            copyFileSync(resolve(ARTICLE_SOCIAL_SRC_DIR, entry), resolve(ARTICLE_STAGE_DEST_DIR, entry))
        }
    }
}
stageResvgWasm()
const CHAT_ORIGIN = websiteChatOrigin(process.env.NUXT_PUBLIC_CHATWOOT_BASE_URL || '', process.env.NUXT_PUBLIC_CHATWOOT_ALLOW_LOCAL === 'true')
const CHAT_SOURCE = CHAT_ORIGIN ? ' ' + CHAT_ORIGIN : ''
const CHAT_SOCKET = CHAT_ORIGIN ? ' ' + CHAT_ORIGIN.replace(/^http/, 'ws') : ''
const DEV_GATEWAY_SOURCE = process.env.NODE_ENV !== 'production' ? ' http://localhost:8084' : ''

const ASSET_VERSION = '20260522-1'
const SITE_RELEASE_LASTMOD = '2027-01-02'
const SITE_URL = process.env.NUXT_PUBLIC_SITE_URL || process.env.SITE_URL || 'https://coreasia.id'
const asset = (path: string): string => `${path}?v=${ASSET_VERSION}`
const absoluteSiteAsset = (path: string): string => new URL(path, SITE_URL).toString()

const staticSitemapUrl = (loc: string, changefreq: 'weekly' | 'monthly' = 'monthly', priority = 0.7) => {
    const locales = publicLocales(loc)
    return {
        loc,
        lastmod: SITE_RELEASE_LASTMOD,
        changefreq,
        priority,
        alternatives: [
            ...locales.map((l) => ({
                hreflang: l === 'en' ? 'en-US' : 'id-ID',
                href: publicCanonical(SITE_URL, loc, l, locales),
            })),
            {
                hreflang: 'x-default',
                href: publicCanonical(SITE_URL, loc, 'id', locales),
            },
        ],
    }
}

export default defineNuxtConfig({
    compatibilityDate: '2025-02-04',
    devtools: { enabled: process.env.NODE_ENV !== 'production' },
    devServer: {
        host: '0.0.0.0',
        port: 3000,
    },
    experimental: {
        browserDevtoolsTiming: false,
        // 'manual': app:chunkError tetap dipancarkan, tetapi plugin bawaan
        // nuxt:chunk-reload (reloadNuxtApp persistState:true = SELURUH
        // payload.state, termasuk useState console, disalin ke sessionStorage)
        // tidak dipasang. Penggantinya plugins/muat-ulang-bersih.client.ts
        // (persistState:false). Dijaga tests/cashflow/muat-ulang-bersih.test.ts.
        emitRouteChunkError: 'manual',
    },
    modules: ['@nuxtjs/seo', '@nuxt/eslint', '@nuxt/fonts', '@nuxt/icon', '@nuxt/image', '@pinia/nuxt'],
    icon: {
        provider: 'server',
        fallbackToApi: false,
        serverBundle: { collections: ['lucide', 'bi'] },
        clientBundle: {
            scan: true,
            icons: ['lucide:download', 'lucide:trash-2', 'lucide:check', 'lucide:smartphone', 'lucide:activity', 'lucide:users', 'lucide:calendar', 'lucide:plus', 'lucide:eye', 'lucide:eye-off', 'lucide:mail', 'lucide:shield-check'],
        },
    },
    // Composable modul CashFlow hidup di subfolder sendiri supaya tidak
    // bercampur dengan composable console; Nuxt hanya memindai satu tingkat.
    imports: { dirs: ['composables/cashflow'] },
    // Blok `i18n: {...}` dihapus dari sini: @nuxtjs/i18n tidak terpasang (tidak ada di
    // modules maupun package.json), jadi konfigurasi itu tak pernah dibaca siapa pun dan
    // hanya menyesatkan — locale ditangani composables/useCoreI18n.ts.
    // Seluruh halaman memakai gambar OG statis lewat composables/useCoreSeo.ts
    // (nol pemanggilan defineOgImage). Mematikan modul ini mencegah Nitro
    // membundel satori, @resvg/resvg-js, @unocss, dan font TTF ke fungsi Vercel
    // sehingga pemakaian RAM saat build turun signifikan.
    ogImage: { enabled: false },
    sourcemap: { server: false, client: false },
    robots: {
        disallowNonIndexableRoutes: false,
        groups: [
            {
                userAgent: [
                    '*',
                    'GPTBot',
                    'OAI-SearchBot',
                    'ChatGPT-User',
                    'PerplexityBot',
                    'ClaudeBot',
                    'anthropic-ai',
                    'Google-Extended',
                    'Applebot-Extended',
                ],
                allow: [
                    '/llms.txt',
                    '/og/',
                    '/api/public/',
                    '/artikel/',
                    '/layanan/',
                    '/products/',
                    '/downloader/',
                    '/privasi/',
                    '/lisensi/',
                    '/portfolio/',
                    '/social/',
                    '/logos/',
                    '/favicons/',
                    '/icons/',
                    '/favicon.ico',
                    '/logo.svg',
                ],
                disallow: [
                    '/console',
                    '/console/',
                    '/register',
                    '/maintenance',
                    '/404',
                    '/500',
                    '/preview',
                    '/preview/',
                    '/downloader/checkout',
                    '/downloader/recover',
                    '/api/admin/',
                    '/api/cashflow/',
                    '/api/gw/',
                ],
            },
        ],
    },
    sitemap: {
        exclude: ['/console', '/console/**', '/blog', '/blog/**', '/404', '/500', '/maintenance', '/register', '/preview', '/preview/**', '/downloader/recover', '/downloader/checkout'],
        defaults: {
            changefreq: 'weekly' as const,
            priority: 0.7,
        },
        // URL artikel tidak lagi ditulis tangan di sini. Daftar manual membuat setiap
        // artikel baru dari admin console tak pernah masuk sitemap sampai ada yang
        // ingat mengedit berkas ini, jadi sumbernya dipindah ke rute server yang
        // membaca gateway (lihat server/api/__sitemap__/urls.ts).
        sources: ['/api/__sitemap__/urls'],
        urls: [
            staticSitemapUrl('/', 'weekly', 1.0),
            staticSitemapUrl('/layanan', 'monthly', 0.9),
            staticSitemapUrl('/portfolio/leadku-crm-tim-penjualan', 'monthly', 0.72),
            staticSitemapUrl('/portfolio/pantau-monitoring-website', 'monthly', 0.72),
            staticSitemapUrl('/products', 'weekly', 0.9),
            staticSitemapUrl('/products/pantau', 'weekly', 0.82),
            staticSitemapUrl('/products/leadku', 'weekly', 0.82),
            staticSitemapUrl('/products/downloader', 'weekly', 0.85),
            { loc: '/products/downloader?lang=en', lastmod: SITE_RELEASE_LASTMOD, changefreq: 'weekly', priority: 0.85 },
            staticSitemapUrl('/downloader/faq', 'monthly', 0.72),
            staticSitemapUrl('/downloader/changelog', 'weekly', 0.68),
            staticSitemapUrl('/downloader/privacy', 'monthly', 0.6),
            staticSitemapUrl('/downloader/terms', 'monthly', 0.6),
            staticSitemapUrl('/downloader/refund', 'monthly', 0.6),
            staticSitemapUrl('/products/mounter', 'weekly', 0.85),
            staticSitemapUrl('/products/beres', 'weekly', 0.8),
            staticSitemapUrl('/products/lms', 'monthly', 0.72),
            staticSitemapUrl('/products/build', 'monthly', 0.72),
            staticSitemapUrl('/solutions/venture', 'monthly', 0.72),
            staticSitemapUrl('/layanan/jasa-pembuatan-website', 'weekly', 0.9),
            staticSitemapUrl('/layanan/jasa-pembuatan-aplikasi-web', 'weekly', 0.84),
            staticSitemapUrl('/layanan/web-monitoring-dashboard', 'weekly', 0.84),
            staticSitemapUrl('/layanan/sistem-pelaporan-k3', 'weekly', 0.84),
            staticSitemapUrl('/layanan/sistem-informasi-klinik', 'weekly', 0.84),
            staticSitemapUrl('/layanan/sistem-manajemen-transaksi', 'weekly', 0.84),
            staticSitemapUrl('/pricing', 'weekly', 0.8),
            staticSitemapUrl('/partnerships', 'monthly', 0.72),
            staticSitemapUrl('/portfolio', 'monthly', 0.72),
            staticSitemapUrl('/about', 'monthly', 0.75),
            staticSitemapUrl('/contact', 'monthly', 0.72),
            staticSitemapUrl('/faq', 'monthly', 0.65),
            staticSitemapUrl('/artikel', 'weekly', 0.8),
            staticSitemapUrl('/privasi', 'monthly', 0.65),
            staticSitemapUrl('/privasi/rapikontak', 'monthly', 0.65),
            staticSitemapUrl('/privasi/berkaskilat', 'monthly', 0.65),
            staticSitemapUrl('/privasi/cetakkilat', 'monthly', 0.65),
            staticSitemapUrl('/lisensi', 'monthly', 0.6),
            staticSitemapUrl('/lisensi/berkaskilat', 'monthly', 0.6),
            staticSitemapUrl('/privacy-policy', 'monthly', 0.6),
            staticSitemapUrl('/coreasia-pages/privacy', 'monthly', 0.55),
            staticSitemapUrl('/terms', 'monthly', 0.6),
        ],
    },
    css: ['~/assets/css/main.css', '~/assets/css/cashflow-tema.css'],
    vite: {
        plugins: [
            // @ts-expect-error - Tailwind CSS v4 Vite plugin
            (await import('@tailwindcss/vite')).default(),
        ],
        optimizeDeps: {
            include: [
                '@tiptap/vue-3',
                '@tiptap/starter-kit',
                '@tiptap/extension-image',
                '@tiptap/extension-link',
                '@tiptap/extension-placeholder',
                '@tiptap/extension-text-align',
                '@tiptap/extension-underline',
                '@vueuse/core',
                'canvas-confetti',
            ],
        },
    },
    components: [
        {
            path: '~/components',
            pathPrefix: false,
        },
    ],
    site: {
        url: SITE_URL,
        name: COMPANY.name,
        description: COMPANY.description,
        defaultLocale: 'id',
    },
    app: {
        head: {
            title: 'CoreAsia Teknologi',
            /* Pengaman berkas build gagal dimuat: sebaris di <head> supaya
               sudah terpasang sebelum berkas utama diminta (utils/pulih-chunk.ts). */
            script: [{ key: 'pulih-chunk', innerHTML: skripPulihChunk(), tagPosition: 'head' }],
            link: [
                {
                    rel: 'icon',
                    type: 'image/x-icon',
                    sizes: 'any',
                    href: asset('/favicon.ico'),
                },
                {
                    rel: 'icon',
                    type: 'image/png',
                    sizes: '48x48',
                    href: asset('/favicons/favicon-48.png'),
                },
                {
                    rel: 'icon',
                    type: 'image/png',
                    sizes: '64x64',
                    href: asset('/favicons/favicon-64.png'),
                },
                {
                    rel: 'icon',
                    type: 'image/png',
                    sizes: '96x96',
                    href: asset('/favicons/favicon-96.png'),
                },
                {
                    rel: 'icon',
                    type: 'image/svg+xml',
                    href: asset('/logo.svg'),
                },
                {
                    rel: 'apple-touch-icon',
                    sizes: '60x60',
                    href: asset('/icons/apple-touch-icon-60.png'),
                },
                {
                    rel: 'apple-touch-icon',
                    sizes: '76x76',
                    href: asset('/icons/apple-touch-icon-76.png'),
                },
                {
                    rel: 'apple-touch-icon',
                    sizes: '120x120',
                    href: asset('/icons/apple-touch-icon-120.png'),
                },
                {
                    rel: 'apple-touch-icon',
                    sizes: '152x152',
                    href: asset('/icons/apple-touch-icon-152.png'),
                },
                {
                    rel: 'apple-touch-icon',
                    sizes: '167x167',
                    href: asset('/icons/apple-touch-icon-167.png'),
                },
                {
                    rel: 'apple-touch-icon',
                    sizes: '180x180',
                    href: asset('/icons/apple-touch-icon-180.png'),
                },
                {
                    rel: 'apple-touch-icon',
                    href: asset('/icons/apple-touch-icon.png'),
                },
                {
                    rel: 'mask-icon',
                    href: asset('/logo.svg'),
                    color: '#ffbe3d',
                },
                { rel: 'manifest', href: asset('/site.webmanifest') },
            ],
            meta: [
                { name: 'theme-color', content: '#050814' },
                { name: 'color-scheme', content: 'dark light' },
                { name: 'msapplication-TileColor', content: '#050814' },
                { name: 'msapplication-config', content: '/browserconfig.xml' },
                { name: 'application-name', content: 'CoreAsia' },
                { name: 'apple-mobile-web-app-title', content: 'CoreAsia' },
                { name: 'apple-mobile-web-app-capable', content: 'yes' },
                {
                    property: 'og:site_name',
                    content: 'CoreAsia Teknologi',
                },
                { property: 'og:type', content: 'website' },
                // Tidak ada og:image statis di sini. useSeoMeta hanya men-dedupe `og:image`,
                // sedangkan `og:image:width/height/type/secure_url` dari config bertahan dan
                // menempel ke gambar milik halaman lain, sehingga scraper pernah memakai
                // dimensi 500x500 (kartu kotak) untuk gambar 1200x630. Seluruh metadata
                // gambar sosial kini disetel satu paket di composables/useCoreSeo.ts.
                { name: 'twitter:card', content: 'summary_large_image' },
            ],
            titleTemplate: '%s',
        },
    },
    schemaOrg: {
        identity: {
            type: 'Organization',
            name: COMPANY.name,
            legalName: COMPANY.legalName,
            alternateName: COMPANY.shortName,
            url: SITE_URL,
            logo: absoluteSiteAsset(BRAND_ASSETS.logo),
            email: CONTACT.email,
            telephone: `+${CONTACT.whatsapp}`,
            sameAs: [...STRUCTURED_SAME_AS],
        },
    },

    fonts: {
        families: [
            { name: 'Plus Jakarta Sans', provider: 'google', weights: [400, 500, 600, 700, 800] },
            { name: 'Space Grotesk', provider: 'google', weights: [500, 600, 700] },
        ],
        defaults: {
            weights: [400, 500, 600, 700],
        },
    },

    image: {
        dir: 'public',
        quality: 80,
        formats: ['webp', 'avif'],
    },
    runtimeConfig: {
        /* HANYA di server Nitro (tidak pernah masuk bundle klien — Nuxt hanya
           mengekspos `public`). Dipakai server/api/cashflow/sesi.post.ts untuk
           membuatkan sesi Supabase modul CashFlow dari cookie console yang
           sudah divalidasi ke gateway. Tanpa kunci ini modul menampilkan
           keadaan "belum dikonfigurasi", bukan galat. */
        cashflowSupabaseServiceKey: process.env.NUXT_CASHFLOW_SUPABASE_SERVICE_KEY || '',
        cashflowKonsolEmail: process.env.NUXT_CASHFLOW_KONSOL_EMAIL || 'konsol@coreasia.id',
        /* Kunci HMAC ikatan dokumen console (server/lib/konsol/ikatan.ts),
           minimal 32 aksara acak. Kosong → diturunkan dari kunci service-role
           CashFlow; keduanya kosong → kunci acak per proses (hanya layak dev). */
        konsolIkatKunci: process.env.NUXT_KONSOL_IKAT_KUNCI || '',
        public: {
            chatwootBaseUrl: process.env.NUXT_PUBLIC_CHATWOOT_BASE_URL || '',
            chatwootWebsiteToken: process.env.NUXT_PUBLIC_CHATWOOT_WEBSITE_TOKEN || '',
            chatwootAllowLocal: process.env.NUXT_PUBLIC_CHATWOOT_ALLOW_LOCAL === 'true',
            /* Checkout lokal IDR (Mayar) & fallback Midtrans untuk CoreAsia Download Manager.
               Kosong/false = tetap dormant dan memakai checkout global Gumroad. */
            cadMayarBuyUrl: process.env.NUXT_PUBLIC_CAD_MAYAR_BUY_URL || '',
            cadMidtransEnabled: process.env.NUXT_PUBLIC_CAD_MIDTRANS_ENABLED === 'true',
            /* Checkout terpisah khusus SKU Android standalone (cad_android).
               Kosong = fallback aman ke trial APK, TIDAK pernah jatuh ke tautan Desktop. */
            cadAndroidMayarBuyUrl: process.env.NUXT_PUBLIC_CAD_ANDROID_MAYAR_BUY_URL || '',
            cadAndroidGumroadBuyUrl: process.env.NUXT_PUBLIC_CAD_ANDROID_GUMROAD_BUY_URL || '',
            /* Modul CashFlow di /console/cashflow berbicara LANGSUNG ke Supabase
               CashFlow dari peramban, bukan lewat gateway — datanya dijaga RPC
               ber-penjaga is_platform_admin() dan RLS. Sesinya dibuatkan server
               Nitro dari cookie console (lihat kunci non-public di atas); gateway
               sendiri tidak pernah memegang kunci Supabase. Anon key memang
               publik (tertanam di setiap APK); yang menjaga adalah RLS dan sesi,
               bukan kerahasiaan kunci ini. */
            cashflowSupabaseUrl: process.env.NUXT_PUBLIC_CASHFLOW_SUPABASE_URL || '',
            cashflowSupabaseAnonKey: process.env.NUXT_PUBLIC_CASHFLOW_SUPABASE_ANON_KEY || '',
            gatewayUrl: process.env.GATEWAY_URL || 'http://localhost:8081/api',
            gatewayPublicUrl: process.env.GATEWAY_PUBLIC_URL || process.env.GATEWAY_URL || 'http://localhost:8084/api',
            siteUrl: process.env.NUXT_PUBLIC_SITE_URL || process.env.SITE_URL || 'https://coreasia.id',
            gtmId: process.env.NUXT_PUBLIC_GTM_ID || process.env.GTM_ID || '',
            googleAdsConversionId:
                process.env.NUXT_PUBLIC_GOOGLE_ADS_CONVERSION_ID
                || process.env.GOOGLE_ADS_CONVERSION_ID
                || 'AW-18379615354',
            googleAdsLeadConversionLabel:
                process.env.NUXT_PUBLIC_GOOGLE_ADS_LEAD_CONVERSION_LABEL
                || process.env.GOOGLE_ADS_LEAD_CONVERSION_LABEL
                || '3qtKCPCF094cEPrYirxE',
            googleSiteVerification:
                process.env.NUXT_PUBLIC_GOOGLE_SITE_VERIFICATION || process.env.GOOGLE_SITE_VERIFICATION || '',
        },
    },
    nitro: {
        /* Fungsi Vercel di Singapura, dekat pengunjung, gateway (VPS Indonesia),
           dan Supabase CashFlow. Tanpa ini fungsi jalan di iad1 (Washington):
           sejak 0c setiap panggilan console lewat fungsi, jadi dua kali
           menyeberang Pasifik (terukur ±0,4 s per panggilan hanya untuk hop
           fungsi). Hanya dibaca preset vercel (.vc-config.json). */
        vercel: { functions: { regions: ['sin1'] } },
        compressPublicAssets: { gzip: true, brotli: true },
        sourceMap: false,
        timing: false,
        prerender: {
            concurrency: 1,
            routes: ALL_PRERENDERED_OG_PAGE_ROUTES,
        },
    },
    hooks: {
        /* Preset Vercel menulis .vercel/output/config.json di kait `compiled`
           miliknya. Kait ini terdaftar sesudahnya, jadi berjalan sesudah
           berkas itu ada, lalu memindahkan tembolok /_nuxt ke fase hit/miss
           (alasan dan bentuknya di server/lib/aset/rute-vercel.ts). Kalau
           susunan rute preset berubah, build GAGAL dengan pesan jelas:
           lebih baik rilis tertahan daripada 404 kembali bisa disimpan. */
        'nitro:build:before'() {
            stageResvgWasm()
        },
        'nitro:init'(nitro) {
            stageResvgWasm()
            nitro.hooks.hook('compiled', async () => {
                if (!nitro.options.preset.startsWith('vercel')) return
                const berkas = resolve(nitro.options.output.dir, 'config.json')
                const konfig = JSON.parse(await readFile(berkas, 'utf8'))
                const { baseURL, buildAssetsDir } = nitro.options.runtimeConfig.app
                const dirAset = `${baseURL.replace(/\/+$/, '')}/${buildAssetsDir.replace(/^\/+|\/+$/g, '')}`
                await writeFile(berkas, JSON.stringify(amankanTembolokAset(konfig, dirAset), null, 2))
            })
        },
    },
    routeRules: {
        /* Catatan untuk /api/cashflow/**: aturan '/api/**' { cors: true } di
           bawah ikut memasang Access-Control-Allow-Origin: * pada rute pencetak
           sesi, dan `cors: false` pada pola yang lebih spesifik TIDAK
           mencabutnya (Nitro sudah menormalkannya jadi headers saat konfigurasi
           — diuji di dev). Ini aman karena tanpa Allow-Credentials peramban
           menolak permintaan ber-cookie lintas asal, dan tanpa cookie rutenya
           menjawab 401. JANGAN pernah menambahkan allow-credentials di sini. */
        // Default security headers
        '/**': {
            headers: {
                ...HEADER_KEAMANAN_DASAR,
                // CSP wajib mengizinkan host pencatat konversi Google Ads, bukan
                // hanya Tag Manager dan Analytics.
                //
                // Sebelum ini script-src hanya memuat googletagmanager dan
                // google-analytics, sehingga skrip viewthroughconversion dari
                // googleads.g.doubleclick.net DIBLOKIR, dan connect-src tidak
                // memuat ad.doubleclick.net sehingga panggilan pencatatnya ikut
                // diblokir. Akibatnya gtag termuat dan config terproses, tetapi
                // konversi tidak pernah sampai ke Google. Terlihat sehat di
                // permukaan, nol data di dasbor iklan, dan anggaran habis tanpa
                // satu pun konversi tercatat.
                //
                // Diverifikasi dari console peramban di produksi: kedua host itu
                // memang ditolak CSP saat halaman kontak dibuka dengan gclid.
                //
                // Jalur enhanced conversion (`/pagead/1p-conversion`) memakai
                // domain Google negara pengunjung, dan ccTLD tidak bisa diwakili
                // wildcard: `https://*.google.com` tidak mencakup google.com.sg.
                // Daftar di bawah menutup rute ASEAN yang realistis untuk trafik
                // Indonesia. Jalur konversi utamanya sendiri (googleadservices dan
                // googleads.g.doubleclick.net) tidak bergantung ccTLD, jadi ccTLD
                // yang belum terdaftar hanya kehilangan sinyal pencocokan, bukan
                // konversinya.
                //
                // worker-src disetel eksplisit. Tanpa direktif ini peramban jatuh ke
                // child-src lalu ke script-src, sehingga Web Worker dinilai dengan
                // aturan skrip halaman. canvas-confetti, yang memberi efek rayakan
                // saat brief terkirim, menyusun workernya sebagai Blob lalu
                // memuatnya dari URL blob:. Menambahkan blob: ke script-src akan
                // mengizinkan skrip blob apa pun berjalan di seluruh halaman, jalur
                // eskalasi XSS yang klasik; membatasinya di worker-src menutup risiko
                // itu dan hanya menyentuh worker.
                'Content-Security-Policy': `default-src 'self'; script-src 'self' 'unsafe-inline'${CHAT_SOURCE} https://www.googletagmanager.com https://www.google-analytics.com https://www.googleadservices.com https://googleads.g.doubleclick.net; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: https://www.google.com https://www.google.co.id https://www.google.com.sg https://www.google.com.my https://www.google.com.au https://www.google.co.uk https://www.google.ca https://www.google.de https://www.google.co.in https://www.google.co.jp; media-src 'self' https://assets.coreasia.id; font-src 'self' https://fonts.gstatic.com; connect-src 'self'${CHAT_SOURCE}${CHAT_SOCKET}${DEV_GATEWAY_SOURCE} https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://ad.doubleclick.net https://stats.g.doubleclick.net https://www.google.com https://www.google.co.id https://www.google.com.sg https://www.google.com.my https://www.google.com.au https://www.google.co.uk https://www.google.ca https://www.google.de https://www.google.co.in https://www.google.co.jp https://*.coreasia.id https://api.coreasia.id https://fjoiivcyrznawbbnkkmn.supabase.co; frame-src 'self'${CHAT_SOURCE} https://www.googletagmanager.com https://td.doubleclick.net; frame-ancestors 'self'`,
            },
        },
        /* Halaman pratinjau untuk calon klien (lampiran proposal). Berdiri
           sendiri sebagai HTML statis di public/preview/, tidak ditautkan dari
           navigasi mana pun, dan sengaja tidak diindeks. CSP di sini melonggarkan
           style-src ke Google Fonts KHUSUS untuk path ini — halaman utama tetap
           memakai kebijakan ketat di '/**'. */
        /* JANGAN tambahkan routeRule redirect '/preview/streaming-agency' ke
           versi bergaris miring. Dua alasan, dua-duanya sudah diuji pada build:
           1. Tidak perlu. Penangan aset statis Nitro memotong garis miring akhir
              lalu mencoba `<path>/index.html`, jadi bentuk dengan dan tanpa
              garis miring sama-sama menemukan berkasnya.
           2. Merusak. matchAll pada matcher routeRules mengumpulkan aturan dari
              SEMUA leluhur path, sehingga kunci statis '/preview/streaming-agency'
              ikut cocok untuk '/preview/streaming-agency/' — permintaan bergaris
              miring dijawab 301 ke dirinya sendiri dan halaman jadi loop tak
              berujung. Terlihat sebagai ERR_TOO_MANY_REDIRECTS di peramban. */
        /* Header keamanan di bawah sengaja diulang dari '/**'. Di Vercel aturan
           header TIDAK digabung seperti di Nitro lokal: rute pertama yang cocok
           di .vercel/output/config.json menang dan routing berhenti di situ.
           Terbukti di produksi — `curl -I https://coreasia.id/favicon.ico` hanya
           mengembalikan Cache-Control miliknya sendiri, tanpa satu pun header
           dari '/**'. Tanpa pengulangan ini, /preview justru jadi path paling
           longgar di seluruh situs. */
        '/preview/**': {
            headers: {
                'X-Frame-Options': 'SAMEORIGIN',
                'X-Content-Type-Options': 'nosniff',
                'Referrer-Policy': 'strict-origin-when-cross-origin',
                'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
                'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
                'X-Robots-Tag': 'noindex, nofollow, noarchive',
                'Cache-Control': 'public, max-age=300, must-revalidate',
                /* script-src 'self', BUKAN 'none':
                   1. Template pratinjau memakai skrip eksternal satu-asal
                      (mis. /preview/_template-b2b/theme.js), tanpa inline script.
                   2. coreasia.id ada di belakang Cloudflare, dan Email Address
                      Obfuscation (Scrape Shield) memulihkan alamat email lewat
                      /cdn-cgi/scripts/<hash>/cloudflare-static/email-decode.min.js.
                   img-src dan media-src mengizinkan https://assets.coreasia.id
                   khusus untuk video demo dan poster R2 di halaman pratinjau.
                   'self' tanpa 'unsafe-inline' tetap memblokir seluruh skrip
                   sebaris dan seluruh host skrip pihak ketiga. */
                'Content-Security-Policy': `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https://assets.coreasia.id; media-src 'self' https://assets.coreasia.id; font-src 'self' https://fonts.gstatic.com; connect-src 'none'; frame-ancestors 'self'`,
            },
        },
        /* JANGAN pasang Cache-Control untuk '/_nuxt/**' di sini. Header
           routeRules menempel pada jawaban apa pun untuk jalur yang cocok,
           termasuk 404: berkas ber-hash yang sesaat belum ada ketika rilis
           ikut dijawab `immutable` setahun, lalu peramban dan CDN menyimpan
           404 itu dan console tampil tanpa menu. Tembolok lama untuk berkas
           yang memang ada dipasang di tempat yang melihat hasilnya: fase
           `hit` di Vercel (kait 'nitro:init' di atas) dan penangan aset
           statis Nitro di server Node (maxAge aset publik milik Nuxt). Yang
           tidak ada dijawab `no-store` (server/middleware/aset-hilang.ts).
           Dijaga tests/public/tembolok-aset.test.ts. */
        '/favicon.ico': {
            headers: { 'Cache-Control': 'public, max-age=86400, must-revalidate' },
        },
        '/favicons/**': {
            headers: { 'Cache-Control': 'public, max-age=86400, must-revalidate' },
        },
        '/icons/**': {
            headers: { 'Cache-Control': 'public, max-age=86400, must-revalidate' },
        },
        '/logos/**': {
            headers: { 'Cache-Control': 'public, max-age=86400, must-revalidate' },
        },
        '/social/**': {
            headers: { 'Cache-Control': 'public, max-age=86400, must-revalidate' },
        },
        '/site.webmanifest': {
            headers: { 'Cache-Control': 'public, max-age=86400, must-revalidate' },
        },
        '/browserconfig.xml': {
            headers: { 'Cache-Control': 'public, max-age=86400, must-revalidate' },
        },
        // Halaman marketing WAJIB tanpa cache rute Vercel. Dua bentuk sudah dicoba
        // dan dua-duanya membuang query string sebelum sampai ke renderer, sehingga
        // ?lang=en selalu keluar Bahasa Indonesia di sisi server:
        //   swr: 3600                                  -> ISR, expiration:false
        //   isr: { expiration, allowQuery: ['lang'] }  -> allowQuery TIDAK menolong
        // Terbukti di produksi: rute ber-ISR mengembalikan <html lang="id-ID"> untuk
        // ?lang=en, sementara /register dan /artikel yang ssr:true mengembalikan
        // "en-US". Konsekuensi yang diterima: tiap permintaan jadi invokasi fungsi.
        '/': { ssr: true },
        '/about': { ssr: true },
        '/contact': { ssr: true },
        '/products': { ssr: true },
        '/products/**': { ssr: true },
        '/partnerships': { ssr: true },
        '/solutions': { redirect: { to: '/solutions/venture', statusCode: 301 } },
        '/solutions/leadku': { redirect: { to: '/products/leadku', statusCode: 301 } },
        '/solutions/lms': { redirect: { to: '/products/lms', statusCode: 301 } },
        '/solutions/pantau': { redirect: { to: '/products/pantau', statusCode: 301 } },
        '/solutions/venture': { ssr: true },
        '/pricing': { ssr: true },
        '/faq': { ssr: true },
        '/portfolio': { ssr: true },
        '/privacy-policy': { ssr: true },
        '/coreasia-pages/privacy': { ssr: true },
        '/privasi': { ssr: true },
        '/privasi/**': { ssr: true },
        '/lisensi': { ssr: true },
        '/lisensi/**': { ssr: true },
        '/terms': { ssr: true },
        '/layanan': { ssr: true },
        '/layanan/**': { ssr: true },
        '/downloader': { redirect: { to: '/products/downloader', statusCode: 301 } },
        '/downloader/': { redirect: { to: '/products/downloader', statusCode: 301 } },
        '/downloader/faq': { ssr: true },
        '/downloader/changelog': { ssr: true },
        '/downloader/privacy': { ssr: true },
        '/downloader/terms': { ssr: true },
        '/downloader/refund': { ssr: true },
        '/downloader/recover': { ssr: true },
        '/downloader/checkout': { ssr: true },
        '/blog': { redirect: { to: '/artikel', statusCode: 301 } },
        '/artikel': { ssr: true },
        '/artikel/**': { ssr: true },
        /* Console: SPA, tidak diindeks, header keamanan disalin (HEADER_KONSOL),
           CSP ketat dari server/plugins/konsol-csp.ts. */
        '/console': { ssr: false, index: false, robots: false, headers: HEADER_KONSOL },
        '/console/**': { ssr: false, index: false, robots: false, headers: HEADER_KONSOL },
        '/register': { ssr: true },
        '/og/page/**': {
            headers: {
                ...HEADER_KEAMANAN_DASAR,
                'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
                'X-Robots-Tag': 'index, follow, max-image-preview:large',
            },
        },
        // API routes shouldn't be cached or indexed
        '/api/**': {
            cors: true,
            index: false,
            robots: false,
            headers: {
                ...HEADER_KEAMANAN_DASAR,
                'X-Robots-Tag': 'noindex, nofollow',
            },
        },
    },
})
