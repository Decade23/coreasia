import { OG_DESIGN_VERSION, computeOgVersionHash } from './public-seo'

const covers: Record<string, [string, string]> = {
    'apa-itu-web-monitoring-dan-mengapa-bisnis-membutuhkannya': [
        'web-monitoring',
        'Ilustrasi membaca grafik pengunjung dan memantau kondisi website',
    ],
    'panduan-memilih-software-house-indonesia': [
        'software-house',
        'Ilustrasi diskusi kebutuhan website dan peninjauan rencana pengerjaan',
    ],
    'cara-meningkatkan-seo-website-bisnis': [
        'seo-bisnis',
        'Ilustrasi struktur halaman website yang saling terhubung dan mudah ditemukan',
    ],
    'download-manager-untuk-mac-apa-itu-dan-kapan-membutuhkannya': [
        'download-manager',
        'Ilustrasi pengelolaan antrean unduhan berkas di laptop',
    ],
    'cara-mempercepat-download-di-macbook': ['download-cepat', 'Ilustrasi aliran unduhan dari jaringan menuju laptop'],
    'cara-download-banyak-file-sekaligus-di-mac': [
        'download-banyak',
        'Ilustrasi beberapa tautan berkas yang masuk ke antrean unduhan',
    ],
    'download-gagal-atau-terputus-di-mac-penyebab-dan-solusi': [
        'download-terputus',
        'Ilustrasi melanjutkan unduhan setelah sambungan jaringan terputus',
    ],
    'cara-merapikan-file-unduhan-di-mac-otomatis': [
        'rapikan-unduhan',
        'Ilustrasi berkas unduhan yang dikelompokkan ke folder sesuai jenisnya',
    ],
    'berapa-biaya-pembuatan-website-perusahaan': [
        'biaya-website',
        'Ilustrasi menyusun kebutuhan dan anggaran pembuatan website',
    ],
    'landing-page-company-profile-atau-toko-online': [
        'jenis-website',
        'Ilustrasi perbedaan landing page, website perusahaan dan toko online',
    ],
    'cara-menyusun-kebutuhan-aplikasi-web-custom': [
        'brief-aplikasi',
        'Ilustrasi menyusun alur kerja dan kebutuhan aplikasi web',
    ],
    'cara-memisahkan-uang-pribadi-dan-uang-usaha': [
        'uang-usaha',
        'Ilustrasi dompet rumah dan dompet warung yang dicatat terpisah',
    ],
    'cara-follow-up-calon-pembeli-tanpa-lupa': [
        'follow-up-prospek',
        'Ilustrasi tahapan prospek, jadwal follow-up dan pengingat penjualan',
    ],
}

export const safeArticleImage = (value: unknown): string | undefined => {
    if (typeof value !== 'string') return
    const src = value.trim()
    if (
        src.startsWith('/')
        && !src.startsWith('//')
        && !src.includes('\\')
        && ![...src].some((char) => char.charCodeAt(0) < 32)
    )
        return src
    try {
        const url = new URL(src)
        if (url.protocol === 'https:' && !url.username && !url.password) return url.href
    } catch {
        /* Invalid URLs fall back to a local illustration. */
    }
}

export const resolveArticleTopicIllustrationName = (slug?: string | null): string | undefined => {
    const clean = (slug || '').trim()
    if (!clean || !Object.prototype.hasOwnProperty.call(covers, clean)) return undefined
    return covers[clean]?.[0]
}

export const appendOgVersionIfClean = (imageUrl: string, hash: string): string => {
    if (!imageUrl || imageUrl.includes('?') || imageUrl.includes('#')) return imageUrl
    return `${imageUrl}?v=${hash}`
}

export interface ArticleCoverInput {
    slug?: string
    title?: string
    description?: string | null
    seo_title?: string | null
    seo_description?: string | null
    updated_at?: string | null
    featured_image?: string | null
    featuredImage?: string | null
}

export type ArticleSocialMode = 'featured_full' | 'split_illustration' | 'text_card'

export const computeArticleOgHash = (article: ArticleCoverInput): string => {
    const editorImage = safeArticleImage(article.featured_image || article.featuredImage) || ''
    const topicIllustration = resolveArticleTopicIllustrationName(article.slug) || ''
    return computeOgVersionHash([
        OG_DESIGN_VERSION,
        article.slug || 'default',
        article.title || '',
        article.seo_description || article.description || '',
        article.updated_at || '',
        editorImage,
        topicIllustration,
    ])
}

export const resolveArticleCover = (article: ArticleCoverInput) => {
    const slug = (article.slug || '').trim()
    const hash = computeArticleOgHash(article)
    const dynamicCardSrc = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
        ? `/og/artikel/${slug}.png?v=${hash}`
        : `/og/page/id/artikel.png?v=${hash}`

    const editorImage = safeArticleImage(article.featured_image || article.featuredImage)
    if (editorImage)
        return {
            src: editorImage,
            socialSrc: appendOgVersionIfClean(editorImage, hash),
            socialMode: 'featured_full' as ArticleSocialMode,
            alt: article.title || 'Gambar artikel',
            socialAlt: article.title || 'Artikel CoreAsia',
            generated: false,
            srcset: undefined,
            width: 1200,
            height: 630,
        }

    const topicIllustration = resolveArticleTopicIllustrationName(slug)
    const [name, alt] = covers[slug] || ['software-house', 'Ilustrasi perencanaan dan pengerjaan website']
    return {
        src: `/articles/${name}-1200.webp`,
        socialSrc: dynamicCardSrc,
        socialMode: (topicIllustration ? 'split_illustration' : 'text_card') as ArticleSocialMode,
        alt,
        socialAlt: article.title || alt,
        generated: true,
        srcset: [480, 800, 1200].map((w) => `/articles/${name}-${w}.webp ${w}w`).join(', '),
        width: 1200,
        height: 630,
    }
}

export const ARTICLE_ASSET_SLUGS = Object.keys(covers)
