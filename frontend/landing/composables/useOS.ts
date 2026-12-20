// Deteksi OS pengunjung (Android / Windows / macOS / lainnya) untuk menawarkan unduhan yang tepat.
// - SSR: default 'mac' identik di SSR dan hydration awal sehingga nol hydration mismatch.
// - Client: re-deteksi via navigator.userAgent saat onMounted agar cocok di perangkat asli.
export type CaOS = 'windows' | 'mac' | 'android' | 'other'

export function detectOS(ua: string): CaOS {
  const s = (ua || '').toLowerCase()
  if (/android/.test(s)) return 'android'
  if (/windows|win32|win64/.test(s)) return 'windows'
  // macOS desktop (kecualikan iOS yang juga memuat "mac" di sebagian UA)
  if (/macintosh|mac os x/.test(s) && !/iphone|ipad|ipod/.test(s)) return 'mac'
  return 'other'
}

export function useOS() {
  const os = useState<CaOS>('ca-os', () => 'mac')

  if (import.meta.client) {
    onMounted(() => {
      os.value = detectOS(navigator.userAgent || '')
    })
  }

  return os
}
