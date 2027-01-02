import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { resolvePublicPageOgPath } from '~/utils/og-catalog'
import {
    formatCoreDocumentTitle,
    normalizePublicPath,
    publicCanonical,
    publicLocales,
} from '~/utils/public-seo'

export interface CoreSeoOptions {
    title: MaybeRefOrGetter<string>
    description: MaybeRefOrGetter<string>
    path?: MaybeRefOrGetter<string | undefined>
    image?: string
    twitterImage?: string
    ogImageWidth?: number
    ogImageHeight?: number
    ogImageType?: string
    ogImageSecureUrl?: string
    robots?: string
    noindex?: boolean
    ogType?: 'website' | 'article'
    imageAlt?: MaybeRefOrGetter<string | undefined>
}

export const useCoreSeo = (input: MaybeRefOrGetter<CoreSeoOptions>): void => {
    const route = useRoute()
    const { locale } = useCoreI18n()
    const origin = useSiteOrigin()
    const seo = computed(() => {
        const options = toValue(input)
        const title = toValue(options.title)
        const description = toValue(options.description)
        const path = normalizePublicPath(toValue(options.path) || route.path || '/')
        const imageAlt = toValue(options.imageAlt)
        const available = publicLocales(path)
        const language = available.includes(locale.value) ? locale.value : 'id'
        const canonical = publicCanonical(origin.value, path, language, available)
        const rawTitle = (title || '').trim() || 'CoreAsia Teknologi'
        const documentTitle = formatCoreDocumentTitle(rawTitle)
        const imagePath = options.image || resolvePublicPageOgPath(path, language)
        const cleanImagePath = imagePath.split(/[?#]/)[0] || ''
        const absolute = (asset: string) => new URL(asset, origin.value).href
        const knownOgCard =
            !options.image
            || cleanImagePath.startsWith('/og/')
            || /^\/(?:articles\/[-a-z]+-1200\.webp|social\/articles\/[-a-z]+\.jpg)$/.test(cleanImagePath)
        const type =
            options.ogImageType
            || (cleanImagePath.endsWith('.webp')
                ? 'image/webp'
                : cleanImagePath.endsWith('.png')
                  ? 'image/png'
                  : /\.jpe?g$/i.test(cleanImagePath)
                    ? 'image/jpeg'
                    : undefined)
        return {
            ...options,
            title,
            description,
            imageAlt,
            rawTitle,
            documentTitle,
            path,
            available,
            language,
            canonical,
            image: absolute(imagePath),
            twitter: absolute(options.twitterImage || imagePath),
            width: options.ogImageWidth || (knownOgCard ? 1200 : undefined),
            height: options.ogImageHeight || (knownOgCard ? 630 : undefined),
            type,
            robots: options.noindex ? 'noindex, nofollow' : options.robots || 'index, follow, max-image-preview:large',
        }
    })
    const canonicalUrl = computed(() => seo.value.canonical)
    const localeMeta = computed(() => (seo.value.language === 'en' ? 'en_US' : 'id_ID'))
    useHead(() => ({
        link: [
            { rel: 'canonical', href: canonicalUrl.value },
            ...seo.value.available.map((language) => ({
                rel: 'alternate',
                hreflang: language === 'en' ? 'en-US' : 'id-ID',
                href: publicCanonical(origin.value, seo.value.path, language, seo.value.available),
            })),
            {
                rel: 'alternate',
                hreflang: 'x-default',
                href: publicCanonical(origin.value, seo.value.path, 'id', seo.value.available),
            },
        ],
        meta: seo.value.type ? [{ property: 'og:image:type', content: seo.value.type }] : [],
    }))
    useSeoMeta({
        title: () => seo.value.documentTitle,
        description: () => seo.value.description,
        robots: () => seo.value.robots,
        googlebot: () => seo.value.robots,
        ogTitle: () => seo.value.rawTitle,
        ogDescription: () => seo.value.description,
        ogType: () => seo.value.ogType || 'website',
        ogUrl: () => canonicalUrl.value,
        ogSiteName: 'CoreAsia Teknologi',
        ogLocale: () => localeMeta.value,
        ogImage: () => seo.value.image,
        ogImageSecureUrl: () => (seo.value.image.startsWith('https:') ? seo.value.image : undefined),
        ogImageWidth: () => seo.value.width,
        ogImageHeight: () => seo.value.height,
        ogImageAlt: () => seo.value.imageAlt || seo.value.rawTitle,
        twitterCard: 'summary_large_image',
        twitterTitle: () => seo.value.rawTitle,
        twitterDescription: () => seo.value.description,
        twitterImage: () => seo.value.twitter,
        twitterImageAlt: () => seo.value.imageAlt || seo.value.rawTitle,
    })
}
