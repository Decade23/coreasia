import { CASE_STUDIES } from '~/utils/case-studies'
import {
    CAD_ANDROID_PRICING,
    CAD_CHECKOUT_ID,
    COMPANY,
    CONTACT,
    LEADKU,
    MOUNTER,
} from '~/utils/constants'
import { getContent } from '~/utils/content'
import { daftarKebijakanAplikasi } from '~/utils/kebijakan-aplikasi'
import type { PublicArticle } from '~/utils/public-articles'

const cleanLine = (raw: string): string =>
    raw
        .replace(/<[^>]+>/g, ' ')
        .replace(/[\u2013\u2014]/g, '-')
        .replace(/\s+/g, ' ')
        .trim()

export const buildLlmsTxt = (rawOrigin: string, articles: PublicArticle[]): string => {
    const origin = (rawOrigin || COMPANY.url).replace(/\/+$/, '')
    const c = getContent('id')
    const androidApps = daftarKebijakanAplikasi('id')

    const serviceEntries: Array<[string, { title: string; description: string }]> = [
        ['/layanan/jasa-pembuatan-website', c.services.jasaPembuatanWebsite],
        ['/layanan/jasa-pembuatan-aplikasi-web', c.services.jasaPembuatanAplikasiWeb],
        ['/layanan/web-monitoring-dashboard', c.services.webMonitoringDashboard],
        ['/layanan/sistem-pelaporan-k3', c.services.sistemPelaporanK3],
        ['/layanan/sistem-informasi-klinik', c.services.sistemInformasiKlinik],
        ['/layanan/sistem-manajemen-transaksi', c.services.sistemManajemenTransaksi],
    ]

    const lines: string[] = [
        `# ${COMPANY.name} (${COMPANY.legalName})`,
        '',
        `> ${cleanLine(COMPANY.description)}`,
        '',
        `${COMPANY.name} (${COMPANY.legalName}) berbasis di ${CONTACT.location}. Kami menyediakan jasa pembuatan website, pengembangan aplikasi web dan sistem internal B2B dengan invoice resmi perusahaan, serta membangun ekosistem produk perangkat lunak lintas platform (macOS, Windows, Android, dan SaaS Web).`,
        '',
        '## Layanan Software Engineering B2B',
        '',
        ...serviceEntries.map(
            ([path, svc]) => `- [${cleanLine(svc.title)}](${origin}${path}): ${cleanLine(svc.description)}`,
        ),
        `- [Build by CoreAsia](${origin}/products/build): ${cleanLine(c.solutions.custom.description)}`,
        `- [Estimasi Harga & Paket Langganan](${origin}/pricing): ${cleanLine(c.pricing.description)}`,
        `- [Model Kerja Sama SaaS, Custom & Venture](${origin}/partnerships): ${cleanLine(c.partnershipsPage.description)}`,
        '',
        '## Produk Perangkat Lunak',
        '',
        `- [CoreAsia Download Manager (CADM)](${origin}/products/downloader): ${cleanLine(c.solutions.downloader.description)} Lisensi sekali bayar Desktop 1 Mac + 1 Windows (${CAD_CHECKOUT_ID.launchPriceDisplay} peluncuran / ${CAD_CHECKOUT_ID.normalPriceDisplay} normal / ${CAD_CHECKOUT_ID.globalPriceDisplay} global) dan Android 1 perangkat (${CAD_ANDROID_PRICING.launchPriceDisplay} peluncuran / ${CAD_ANDROID_PRICING.normalPriceDisplay} normal / ${CAD_ANDROID_PRICING.globalPriceDisplay} global), coba gratis 5 hari.`,
        `- [LeadKu CRM (${LEADKU.appUrl})](${origin}/products/leadku): ${cleanLine(c.solutions.leadku.description)} Paket mulai Trial 7 hari gratis, Personal Rp100.000/bln, Starter Rp450.000/bln, Pro Rp1.750.000/bln, Business Rp3.500.000/bln, dan On-Premise.`,
        `- [Pantau Web Analytics & SEO Monitoring (https://pantau.coreasia.id)](${origin}/products/pantau): ${cleanLine(c.solutions.pantau.description)} Paket mulai Starter Gratis, Professional Rp250.000/bln, Business Rp600.000/bln, dan Enterprise Rp1.500.000/bln.`,
        `- [CoreAsia Mounter NTFS for Mac](${origin}/products/mounter): ${cleanLine(c.solutions.mounter.description)} Unduhan gratis di ${MOUNTER.downloadUrl}.`,
        `- [CoreAsia Beres (https://tools.coreasia.id)](${origin}/products/beres): ${cleanLine(c.solutions.beres.description)}`,
        ...androidApps.map(
            (app) =>
                `- [${app.nama} Android (${app.packageId})](${origin}/privasi/${app.slug}): ${cleanLine(app.ringkasan)}`,
        ),
        '',
        '## Portofolio & Studi Kasus Produksi',
        '',
        `- [Portofolio Proyek CoreAsia](${origin}/portfolio): ${cleanLine(c.portfolio.description)}`,
        ...CASE_STUDIES.map(
            (study) => `- [${cleanLine(study.title)}](${origin}/portfolio/${study.slug}): ${cleanLine(study.summary)}`,
        ),
        '',
        '## Artikel & Panduan Bisnis',
        '',
        `- [Indeks Artikel CoreAsia](${origin}/artikel): ${cleanLine(c.blog.description)}`,
        ...articles.map(
            (article) =>
                `- [${cleanLine(article.title)}](${origin}/artikel/${article.slug}): ${cleanLine(article.seo_description || article.description)}`,
        ),
        '',
        '## Kontak, Bantuan & Kebijakan Resmi',
        '',
        `- [Hubungi CoreAsia](${origin}/contact): Email ${CONTACT.email}, WhatsApp ${CONTACT.whatsappDisplay} (${CONTACT.businessHours}), lokasi ${CONTACT.location}.`,
        `- [Tentang CoreAsia Teknologi](${origin}/about): ${cleanLine(c.about.description)}`,
        `- [FAQ Layanan & Produk](${origin}/faq): ${cleanLine(c.faqPage.description)}`,
        `- [FAQ CoreAsia Download Manager](${origin}/downloader/faq): ${cleanLine(c.legal.downloaderFaq.description)}`,
        `- [Catatan Rilis CoreAsia Download Manager](${origin}/downloader/changelog): ${cleanLine(c.legal.downloaderChangelog.description)}`,
        `- [Kebijakan Privasi CoreAsia](${origin}/privacy-policy): ${cleanLine(c.legal.privacy.description)}`,
        `- [Syarat dan Ketentuan CoreAsia](${origin}/terms): ${cleanLine(c.legal.terms.description)}`,
        `- [Kebijakan Privasi Aplikasi Android](${origin}/privasi): Kebijakan privasi RapiKontak, BerkasKilat, dan CetakKilat yang memproses data lokal tanpa izin internet.`,
        `- [Atribusi Lisensi Sumber Terbuka Aplikasi Android](${origin}/lisensi): Daftar pustaka pihak ketiga dan pemberitahuan lisensi aplikasi Android CoreAsia.`,
        '',
    ]

    return lines.join('\n')
}
