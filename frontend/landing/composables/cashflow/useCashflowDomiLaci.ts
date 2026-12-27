/**
 * Pengendali laci cepat Domi AI CashFlow Admin yang bisa dibuka dari bilah
 * navigasi maupun tombol kontekstual di halaman mana pun (mis. Pendapatan).
 */
export const useCashflowDomiLaci = () => {
  const terbuka = useState<boolean>('cf_domi_laci_terbuka', () => false)
  const promptAwal = useState<string | null>('cf_domi_laci_prompt', () => null)

  const buka = (prompt?: string | null) => {
    promptAwal.value = typeof prompt === 'string' && prompt.trim() ? prompt.trim() : null
    terbuka.value = true
  }

  const tutup = () => {
    terbuka.value = false
  }

  const konsumsiPrompt = (): string | null => {
    const p = promptAwal.value
    promptAwal.value = null
    return p
  }

  return { terbuka, promptAwal, buka, tutup, konsumsiPrompt }
}
