import { publicLocales } from '~/utils/public-seo'
import type { LOCALES } from '~/utils/i18n'
import { DEFAULT_LOCALE, LOCALE_QUERY_KEY, LOCALE_STORAGE_KEY, isSupportedLocale } from '~/utils/i18n'

type LocaleKey = keyof typeof LOCALES

function extractExplicitQueryLocale(query: Record<string, unknown>): LocaleKey | null {
  const raw = Array.isArray(query[LOCALE_QUERY_KEY])
    ? (query[LOCALE_QUERY_KEY] as unknown[])[0]
    : query[LOCALE_QUERY_KEY]
  return isSupportedLocale(raw) ? raw : null
}

function readStoredLocale(): LocaleKey | undefined {
  try {
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    return isSupportedLocale(raw) ? raw : undefined
  } catch {
    return undefined
  }
}

function writeStoredLocale(value: LocaleKey): void {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, value)
  } catch {
    // Ignore storage quota / private-browsing errors.
  }
}

/**
 * Membuat pilihan bahasa tetap "lengket" tanpa merusak cache SSR.
 *
 * Locale rendering ditentukan HANYA oleh `?lang=` (lihat utils/i18n.ts).
 * Di sisi klien (setelah hidrasi awal selesai):
 * 1. Bila pengunjung mendarat di halaman mana pun dengan `?lang=en` (atau `?lang=id`),
 *    preferensi aktif dicatat ke cookie + localStorage agar navigasi internal berikutnya
 *    tidak pernah jatuh kembali ke Bahasa Indonesia.
 * 2. Bila pengunjung berpindah ke rute publik tanpa `?lang=` saat preferensi tersimpan
 *    adalah `'en'`, router menjaga `?lang=en` tetap menempel secara deterministik.
 */
export default defineNuxtPlugin((nuxtApp) => {
  let guardRegistered = false

  nuxtApp.hook('app:suspense:resolve', () => {
    const route = useRoute()
    const router = useRouter()
    const cookie = useCookie<LocaleKey | undefined>(LOCALE_STORAGE_KEY, {
      path: '/',
      sameSite: 'lax',
    })

    const persistPreferred = (next: LocaleKey) => {
      if (cookie.value !== next) {
        cookie.value = next
      }
      writeStoredLocale(next)
    }

    const resolvePreferred = (): LocaleKey | undefined => {
      if (isSupportedLocale(cookie.value)) return cookie.value
      const stored = readStoredLocale()
      if (stored) {
        cookie.value = stored
      }
      return stored
    }

    if (!guardRegistered) {
      guardRegistered = true
      router.beforeEach((to) => {
        if (to.path.startsWith('/console')) return

        const explicit = extractExplicitQueryLocale(to.query as Record<string, unknown>)
        if (explicit) {
          persistPreferred(explicit)
          return
        }
        if (to.query[LOCALE_QUERY_KEY] !== undefined) return

        const preferred = resolvePreferred()
        if (
          !isSupportedLocale(preferred)
          || preferred === DEFAULT_LOCALE
          || !publicLocales(to.path).includes(preferred)
        ) {
          return
        }

        return {
          path: to.path,
          query: { ...to.query, [LOCALE_QUERY_KEY]: preferred },
          hash: to.hash,
        }
      })
    }

    if (route.path.startsWith('/console')) return

    const explicitCurrent = extractExplicitQueryLocale(route.query as Record<string, unknown>)
    if (explicitCurrent) {
      persistPreferred(explicitCurrent)
      return
    }
    if (route.query[LOCALE_QUERY_KEY] !== undefined) return

    const preferred = resolvePreferred()
    if (
      !isSupportedLocale(preferred)
      || preferred === DEFAULT_LOCALE
      || !publicLocales(route.path).includes(preferred)
    ) {
      return
    }

    router.replace({
      path: route.path,
      query: { ...route.query, [LOCALE_QUERY_KEY]: preferred },
      hash: route.hash,
    })
  })
})
