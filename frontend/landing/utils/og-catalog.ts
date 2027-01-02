import { CASE_STUDIES } from './case-studies'
import { CADM_PLATFORM_COPY, COMPANY, MERCHANT, type CadmDownloadPlatform } from './constants'
import { getContent } from './content'
import { cariKebijakanAplikasi } from './kebijakan-aplikasi'
import { cariLisensiAplikasi } from './lisensi-aplikasi'
import { OG_DESIGN_VERSION, computeOgVersionHash, normalizePublicPath, publicLocales } from './public-seo'

export interface OgCardSpec {
    kicker: string
    title: string
    subtitle: string
    chips: string[]
    footerPath: string
}

export const stripHtmlAndSubTokens = (raw: string): string => {
    if (!raw) return ''
    return raw
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/\{company\}/g, COMPANY.name)
        .replace(/\{mor\}/g, MERCHANT.name)
        .replace(/\{morStatement\}/g, MERCHANT.statement)
        .replace(/\s+/g, ' ')
        .trim()
}

export const ALL_OG_PAGE_KEYS = [
    'default',
    'home',
    'about',
    'artikel',
    'contact',
    'faq',
    'partnerships',
    'portfolio',
    'pricing',
    'products',
    'layanan',
    'layanan/jasa-pembuatan-website',
    'layanan/jasa-pembuatan-aplikasi-web',
    'layanan/web-monitoring-dashboard',
    'layanan/sistem-pelaporan-k3',
    'layanan/sistem-informasi-klinik',
    'layanan/sistem-manajemen-transaksi',
    'products/downloader',
    'products/leadku',
    'products/pantau',
    'products/mounter',
    'products/build',
    'products/lms',
    'products/beres',
    'solutions/venture',
    'downloader/faq',
    'downloader/changelog',
    'downloader/privacy',
    'downloader/terms',
    'downloader/refund',
    'dl/mac',
    'dl/windows',
    'dl/android',
    'privacy-policy',
    'terms',
    'coreasia-pages/privacy',
    'privasi',
    'privasi/rapikontak',
    'privasi/berkaskilat',
    'privasi/cetakkilat',
    'lisensi',
    'lisensi/berkaskilat',
    'portfolio/leadku-crm-tim-penjualan',
    'portfolio/pantau-monitoring-website',
] as const

export type OgPageKey = (typeof ALL_OG_PAGE_KEYS)[number]

export const normalizeOgPageKey = (rawPath: string): string => {
    const clean = normalizePublicPath(rawPath)
    return clean === '/' ? 'home' : clean.slice(1)
}

const SERVICE_KEY_MAP = {
    'layanan/jasa-pembuatan-website': 'jasaPembuatanWebsite',
    'layanan/jasa-pembuatan-aplikasi-web': 'jasaPembuatanAplikasiWeb',
    'layanan/web-monitoring-dashboard': 'webMonitoringDashboard',
    'layanan/sistem-pelaporan-k3': 'sistemPelaporanK3',
    'layanan/sistem-informasi-klinik': 'sistemInformasiKlinik',
    'layanan/sistem-manajemen-transaksi': 'sistemManajemenTransaksi',
} as const

export const getOgPageSpec = (rawKey: string, locale: 'id' | 'en' = 'id'): OgCardSpec | null => {
    const key = rawKey.trim().replace(/^\/+|\/+$/g, '')
    if (!key) return null

    const routePath = key === 'home' ? '/' : `/${key}`
    if (locale === 'en' && key !== 'default' && !publicLocales(routePath).includes('en')) {
        return null
    }

    const isEn = locale === 'en'
    const c = getContent(locale)

    if (key === 'default' || key === 'home') {
        return {
            kicker: c.home.kicker,
            title: stripHtmlAndSubTokens(c.home.hero.title),
            subtitle: stripHtmlAndSubTokens(c.home.description),
            chips: ['Website & Web App', 'CADM · LeadKu · Pantau', 'CashFlow'],
            footerPath: 'coreasia.id',
        }
    }

    if (key === 'about') {
        return {
            kicker: c.about.kicker,
            title: stripHtmlAndSubTokens(c.about.title),
            subtitle: stripHtmlAndSubTokens(c.about.description),
            chips: ['PT Inti Asia Teknologi', 'Jakarta, Indonesia'],
            footerPath: 'coreasia.id/about',
        }
    }

    if (key === 'artikel') {
        return {
            kicker: c.blog.kicker,
            title: stripHtmlAndSubTokens(c.blog.hero.title),
            subtitle: stripHtmlAndSubTokens(c.blog.description),
            chips: ['SEO & Web', 'Operasional Bisnis', 'Produk Digital'],
            footerPath: 'coreasia.id/artikel',
        }
    }

    if (key === 'contact') {
        return {
            kicker: c.contact.kicker,
            title: stripHtmlAndSubTokens(c.contact.title),
            subtitle: stripHtmlAndSubTokens(c.contact.description),
            chips: isEn ? ['Scope Consultation', 'WhatsApp & Email'] : ['Konsultasi Lingkup', 'WhatsApp & Email'],
            footerPath: 'coreasia.id/contact',
        }
    }

    if (key === 'faq') {
        return {
            kicker: c.faqPage.kicker,
            title: stripHtmlAndSubTokens(c.faqPage.heading),
            subtitle: stripHtmlAndSubTokens(c.faqPage.description),
            chips: isEn ? ['Services', 'Pricing & Process', 'Products'] : ['Layanan', 'Biaya & Proses', 'Produk'],
            footerPath: 'coreasia.id/faq',
        }
    }

    if (key === 'partnerships') {
        return {
            kicker: c.partnershipsPage.hero.kicker,
            title: stripHtmlAndSubTokens(c.partnershipsPage.hero.title),
            subtitle: stripHtmlAndSubTokens(c.partnershipsPage.description),
            chips: ['SaaS', 'Custom Delivery', 'Venture'],
            footerPath: 'coreasia.id/partnerships',
        }
    }

    if (key === 'portfolio') {
        return {
            kicker: c.portfolio.kicker,
            title: stripHtmlAndSubTokens(c.portfolio.heading),
            subtitle: stripHtmlAndSubTokens(c.portfolio.description),
            chips: isEn ? ['Case Studies', 'Production Systems'] : ['Studi Kasus Nyata', 'Sistem Produksi'],
            footerPath: 'coreasia.id/portfolio',
        }
    }

    if (key === 'pricing') {
        return {
            kicker: isEn ? 'Pricing & Plans' : 'Estimasi & Paket Harga',
            title: isEn
                ? 'Website Development, Web Application & Product Pricing'
                : 'Harga Jasa Website, Aplikasi Web & Produk CoreAsia',
            subtitle: isEn
                ? 'Review transparent scope and cost estimates for websites, custom web apps, and CoreAsia software products.'
                : 'Lihat estimasi jasa website mulai Rp3 juta, aplikasi web custom, serta paket produk CoreAsia.',
            chips: isEn
                ? ['Websites', 'Custom Web Apps', 'Software Products']
                : ['Website Perusahaan', 'Aplikasi Web Custom', 'Produk CoreAsia'],
            footerPath: 'coreasia.id/pricing',
        }
    }

    if (key === 'products') {
        return {
            kicker: c.productsPage.hero.kicker,
            title: stripHtmlAndSubTokens(c.productsPage.title),
            subtitle: stripHtmlAndSubTokens(c.productsPage.description),
            chips: ['CADM', 'LeadKu', 'Pantau · Mounter'],
            footerPath: 'coreasia.id/products',
        }
    }

    if (key === 'layanan') {
        return {
            kicker: isEn ? 'CoreAsia Services' : 'Layanan CoreAsia',
            title: isEn
                ? 'Website, Web Application & Operational Software Services'
                : 'Jasa Website, Aplikasi Web & Sistem Operasional',
            subtitle: isEn
                ? 'Explore CoreAsia website development and custom web application services with clear scope and cost estimates.'
                : 'Jasa pembuatan website dan aplikasi web custom CoreAsia lengkap dengan lingkup pengerjaan dan estimasi biaya.',
            chips: isEn ? ['Websites', 'Custom Web Apps', 'Internal Systems'] : ['Website', 'Aplikasi Web Custom', 'Sistem Internal'],
            footerPath: 'coreasia.id/layanan',
        }
    }

    if (key in SERVICE_KEY_MAP) {
        const svcKey = SERVICE_KEY_MAP[key as keyof typeof SERVICE_KEY_MAP]
        const svc = c.services[svcKey]
        return {
            kicker: svc.kicker,
            title: stripHtmlAndSubTokens(svc.title),
            subtitle: stripHtmlAndSubTokens(svc.description),
            chips: [isEn ? 'B2B Engineering' : 'Layanan CoreAsia', 'PT Inti Asia Teknologi'],
            footerPath: `coreasia.id/${key}`,
        }
    }

    if (key === 'products/downloader') {
        const sol = c.solutions.downloader
        return {
            kicker: isEn ? 'Cross-Platform Download Manager' : 'Download Manager Lintas Platform',
            title: stripHtmlAndSubTokens(sol.title),
            subtitle: stripHtmlAndSubTokens(sol.description),
            chips: ['macOS', 'Windows 10/11', 'Android'],
            footerPath: 'coreasia.id/products/downloader',
        }
    }

    if (key === 'products/leadku') {
        const sol = c.solutions.leadku
        return {
            kicker: sol.kicker,
            title: stripHtmlAndSubTokens(sol.title),
            subtitle: stripHtmlAndSubTokens(sol.description),
            chips: ['Multi-Workspace CRM', 'Pipeline Visual'],
            footerPath: 'coreasia.id/products/leadku',
        }
    }

    if (key === 'products/pantau') {
        const sol = c.solutions.pantau
        return {
            kicker: sol.kicker,
            title: stripHtmlAndSubTokens(sol.title),
            subtitle: stripHtmlAndSubTokens(sol.description),
            chips: ['GA4 + Search Console', 'SEO Monitoring'],
            footerPath: 'coreasia.id/products/pantau',
        }
    }

    if (key === 'products/mounter') {
        const sol = c.solutions.mounter
        return {
            kicker: sol.kicker,
            title: stripHtmlAndSubTokens(sol.title),
            subtitle: stripHtmlAndSubTokens(sol.description),
            chips: ['macOS Apple Silicon', 'NTFS Read/Write'],
            footerPath: 'coreasia.id/products/mounter',
        }
    }

    if (key === 'products/build') {
        const sol = c.solutions.custom
        return {
            kicker: sol.kicker,
            title: stripHtmlAndSubTokens(sol.title),
            subtitle: stripHtmlAndSubTokens(sol.description),
            chips: ['Custom Web App', 'End-to-End Delivery'],
            footerPath: 'coreasia.id/products/build',
        }
    }

    if (key === 'products/lms') {
        const sol = c.solutions.lms
        return {
            kicker: sol.kicker,
            title: stripHtmlAndSubTokens(sol.title),
            subtitle: stripHtmlAndSubTokens(sol.description),
            chips: ['Training & Assessment', 'Digital Certificate'],
            footerPath: 'coreasia.id/products/lms',
        }
    }

    if (key === 'products/beres') {
        const sol = c.solutions.beres
        return {
            kicker: sol.kicker,
            title: stripHtmlAndSubTokens(sol.title),
            subtitle: stripHtmlAndSubTokens(sol.description),
            chips: ['BerkasKilat', 'RapiKontak', 'Browser Tools'],
            footerPath: 'coreasia.id/products/beres',
        }
    }

    if (key === 'solutions/venture') {
        const sol = c.solutions.venture
        return {
            kicker: sol.kicker,
            title: stripHtmlAndSubTokens(sol.title),
            subtitle: stripHtmlAndSubTokens(sol.description),
            chips: ['Co-Build Partnership'],
            footerPath: 'coreasia.id/solutions/venture',
        }
    }

    const downloaderLegalMap = {
        'downloader/faq': c.legal.downloaderFaq,
        'downloader/changelog': c.legal.downloaderChangelog,
        'downloader/privacy': c.legal.downloaderPrivacy,
        'downloader/terms': c.legal.downloaderTerms,
        'downloader/refund': c.legal.downloaderRefund,
    } as const

    if (key in downloaderLegalMap) {
        const sec = downloaderLegalMap[key as keyof typeof downloaderLegalMap]
        return {
            kicker: 'CoreAsia Download Manager',
            title: stripHtmlAndSubTokens(sec.title),
            subtitle: stripHtmlAndSubTokens(sec.description),
            chips: ['macOS · Windows · Android'],
            footerPath: `coreasia.id/${key}`,
        }
    }

    if (key === 'dl/mac' || key === 'dl/windows' || key === 'dl/android') {
        const platform = key.slice(3) as CadmDownloadPlatform
        const copy = CADM_PLATFORM_COPY[platform]
        return {
            kicker: 'CoreAsia Download Manager',
            title: stripHtmlAndSubTokens(isEn ? copy.titleEn : copy.titleId),
            subtitle: stripHtmlAndSubTokens(isEn ? copy.descEn : copy.descId),
            chips:
                platform === 'android'
                    ? ['Google Play', 'Direct APK']
                    : platform === 'mac'
                      ? ['macOS Apple Silicon', isEn ? '5-Day Free Trial' : 'Coba Gratis 5 Hari']
                      : ['Windows 10/11 64-bit', isEn ? '5-Day Free Trial' : 'Coba Gratis 5 Hari'],
            footerPath: `coreasia.id/dl/${platform}`,
        }
    }

    if (key === 'privacy-policy') {
        return {
            kicker: c.legal.kicker,
            title: stripHtmlAndSubTokens(c.legal.privacy.title),
            subtitle: stripHtmlAndSubTokens(c.legal.privacy.description),
            chips: ['PT Inti Asia Teknologi'],
            footerPath: 'coreasia.id/privacy-policy',
        }
    }

    if (key === 'terms') {
        return {
            kicker: c.legal.kicker,
            title: stripHtmlAndSubTokens(c.legal.terms.title),
            subtitle: stripHtmlAndSubTokens(c.legal.terms.description),
            chips: ['PT Inti Asia Teknologi'],
            footerPath: 'coreasia.id/terms',
        }
    }

    if (key === 'coreasia-pages/privacy') {
        return {
            kicker: 'Kebijakan Privasi',
            title: 'Kebijakan Privasi CoreAsia Pages',
            subtitle: 'Cara CoreAsia Pages memakai data Facebook dan Instagram serta cara meminta penghapusan data.',
            chips: ['CoreAsia Postiz'],
            footerPath: 'coreasia.id/coreasia-pages/privacy',
        }
    }

    if (key === 'privasi') {
        return {
            kicker: isEn ? 'Android App Privacy' : 'Privasi Aplikasi Android',
            title: isEn ? 'Android App Privacy Policies' : 'Kebijakan Privasi Aplikasi Android',
            subtitle: isEn
                ? 'Privacy policies for RapiKontak, BerkasKilat, and CetakKilat. All three run locally with no internet permission.'
                : 'Kebijakan privasi RapiKontak, BerkasKilat, dan CetakKilat. Ketiganya bekerja lokal di HP tanpa izin internet.',
            chips: ['RapiKontak', 'BerkasKilat', 'CetakKilat'],
            footerPath: 'coreasia.id/privasi',
        }
    }

    if (key.startsWith('privasi/')) {
        const slug = key.slice('privasi/'.length)
        const pol = cariKebijakanAplikasi(slug, locale)
        if (!pol) return null
        return {
            kicker: isEn ? `${pol.nama} · Privacy Policy` : `${pol.nama} · Kebijakan Privasi`,
            title: stripHtmlAndSubTokens(pol.judul),
            subtitle: stripHtmlAndSubTokens(pol.ringkasan),
            chips: [pol.packageId, isEn ? 'Offline On-Device' : 'Tanpa Izin Internet'],
            footerPath: `coreasia.id/${key}`,
        }
    }

    if (key === 'lisensi') {
        return {
            kicker: isEn ? 'Open-Source Attribution' : 'Atribusi Sumber Terbuka',
            title: isEn ? 'Third-Party Licenses for Android Apps' : 'Lisensi Pihak Ketiga Aplikasi Android',
            subtitle: isEn
                ? 'Open-source library credits, bundled model attribution, and copyright notices for CoreAsia Android apps.'
                : 'Daftar atribusi pustaka sumber terbuka, model bawaan, dan pemberitahuan hak cipta aplikasi Android CoreAsia.',
            chips: ['BerkasKilat'],
            footerPath: 'coreasia.id/lisensi',
        }
    }

    if (key.startsWith('lisensi/')) {
        const slug = key.slice('lisensi/'.length)
        const lic = cariLisensiAplikasi(slug, locale)
        if (!lic) return null
        return {
            kicker: isEn ? `${lic.nama} · OSS Licenses` : `${lic.nama} · Lisensi OSS`,
            title: stripHtmlAndSubTokens(lic.judul),
            subtitle: stripHtmlAndSubTokens(lic.ringkasan),
            chips: [lic.packageId, `${lic.komponen.length} OSS Libraries`],
            footerPath: `coreasia.id/${key}`,
        }
    }

    if (key.startsWith('portfolio/')) {
        const slug = key.slice('portfolio/'.length)
        const study = CASE_STUDIES.find((item) => item.slug === slug)
        if (!study) return null
        return {
            kicker: `STUDI KASUS · ${study.product.toUpperCase()}`,
            title: stripHtmlAndSubTokens(study.title),
            subtitle: stripHtmlAndSubTokens(study.summary),
            chips: [study.product, 'Studi Kasus Produksi'],
            footerPath: `coreasia.id/${key}`,
        }
    }

    return null
}

export const ALL_PRERENDERED_OG_PAGE_ROUTES: string[] = ALL_OG_PAGE_KEYS.flatMap((key) => {
    const routes = [`/og/page/id/${key}.png`]
    const routePath = key === 'home' ? '/' : `/${key}`
    if (key === 'default' || publicLocales(routePath).includes('en')) {
        routes.push(`/og/page/en/${key}.png`)
    }
    return routes
})

export const resolvePublicPageOgPath = (rawPath: string, locale = 'id'): string => {
    const cleanPath = normalizePublicPath(rawPath)
    const candidateKey = normalizeOgPageKey(cleanPath)
    const available = publicLocales(cleanPath)
    const candidateLocale: 'id' | 'en' = locale === 'en' && available.includes('en') ? 'en' : 'id'

    const directSpec = getOgPageSpec(candidateKey, candidateLocale)
    const resolvedLocale: 'id' | 'en' = directSpec ? candidateLocale : locale === 'en' ? 'en' : 'id'
    const resolvedKey = directSpec ? candidateKey : 'default'
    const spec = directSpec || getOgPageSpec('default', resolvedLocale)!

    const hash = computeOgVersionHash([
        OG_DESIGN_VERSION,
        resolvedLocale,
        resolvedKey,
        spec.kicker,
        spec.title,
        spec.subtitle,
        spec.chips.join('|'),
        spec.footerPath,
    ])
    return `/og/page/${resolvedLocale}/${resolvedKey}.png?v=${hash}`
}
