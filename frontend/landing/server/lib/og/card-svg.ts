export interface OgCardSpec {
    kicker: string
    title: string
    subtitle: string
    chips: string[]
    footerPath: string
    illustrationDataUri?: string
}

export const escapeXml = (input: string): string =>
    input
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;')

export const sanitizeOgText = (raw: string): string => {
    if (!raw) return ''
    return raw
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&nbsp;/gi, ' ')
        .replace(/[\u2018\u2019\u2032]/g, "'")
        .replace(/[\u201C\u201D\u2033]/g, '"')
        .replace(/[\u2013\u2014]/g, '-')
        .replace(/\u2026/g, '...')
        .replace(/[\u2192\u2794\u27A1]/g, 'ke')
        .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '')
        // eslint-disable-next-line no-control-regex -- Strip ASCII control bytes before XML serialization.
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

const charWeight = (ch: string): number => {
    if ('WM@%'.includes(ch)) return 1.35
    if (ch >= 'A' && ch <= 'Z') return 1.12
    if ("ilt.,:;!|'` ".includes(ch)) return 0.55
    return 1.0
}

export const measureWeightedUnits = (text: string): number => {
    let total = 0
    for (const ch of text) total += charWeight(ch)
    return total
}

const sliceByUnits = (word: string, targetUnits: number): string => {
    let acc = 0
    let out = ''
    for (const ch of word) {
        const w = charWeight(ch)
        if (acc + w > targetUnits) break
        acc += w
        out += ch
    }
    return out || word.slice(0, 1)
}

export const wrapWeightedLines = (rawText: string, maxUnits: number, maxLines: number): string[] => {
    const clean = sanitizeOgText(rawText)
    if (!clean) return []

    const words = clean.split(' ')
    const lines: string[] = []
    let current = ''
    let currentUnits = 0
    let truncated = false

    for (let i = 0; i < words.length; i++) {
        let word = words[i]!
        let wordUnits = measureWeightedUnits(word)

        if (wordUnits > maxUnits) {
            word = `${sliceByUnits(word, Math.max(4, maxUnits - 1.8))}...`
            wordUnits = measureWeightedUnits(word)
        }

        const sepUnits = current ? 0.55 : 0
        if (!current) {
            current = word
            currentUnits = wordUnits
        } else if (currentUnits + sepUnits + wordUnits <= maxUnits) {
            current = `${current} ${word}`
            currentUnits += sepUnits + wordUnits
        } else {
            if (lines.length + 1 >= maxLines) {
                truncated = true
                break
            }
            lines.push(current)
            current = word
            currentUnits = wordUnits
        }
    }

    if (current) {
        if (truncated) {
            const clamped =
                currentUnits + 1.65 > maxUnits
                    ? sliceByUnits(current, Math.max(4, maxUnits - 2))
                    : current
            lines.push(`${clamped.replace(/[.,:;\s-]+$/, '')}...`)
        } else {
            lines.push(current)
        }
    }

    return lines.slice(0, maxLines)
}

const isSafeEmbeddedImageDataUri = (uri?: string): uri is string =>
    typeof uri === 'string' && /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(uri)

export const buildOgCardSvg = (spec: OgCardSpec): string => {
    const cleanKicker = sanitizeOgText(spec.kicker || 'COREASIA').toUpperCase().slice(0, 38)
    const cleanTitle = sanitizeOgText(spec.title || 'CoreAsia Teknologi')
    const cleanSubtitle = sanitizeOgText(spec.subtitle || '')
    const cleanFooter = sanitizeOgText(spec.footerPath || 'coreasia.id')
    const hasIllustration = isSafeEmbeddedImageDataUri(spec.illustrationDataUri)

    const totalTitleUnits = measureWeightedUnits(cleanTitle)
    const titleLayout = hasIllustration
        ? totalTitleUnits <= 34
            ? { fontSize: 44, lineHeight: 54, maxUnits: 19, maxLines: 3, startY: 184, subGap: 44, subFontSize: 19, subLineHeight: 27, subMaxUnits: 34 }
            : totalTitleUnits <= 64
              ? { fontSize: 38, lineHeight: 47, maxUnits: 22, maxLines: 3, startY: 180, subGap: 42, subFontSize: 19, subLineHeight: 27, subMaxUnits: 34 }
              : { fontSize: 33, lineHeight: 42, maxUnits: 25.5, maxLines: 4, startY: 172, subGap: 38, subFontSize: 18, subLineHeight: 26, subMaxUnits: 36 }
        : totalTitleUnits <= 46
          ? { fontSize: 54, lineHeight: 64, maxUnits: 24, maxLines: 3, startY: 188, subGap: 52, subFontSize: 22, subLineHeight: 32, subMaxUnits: 52 }
          : totalTitleUnits <= 82
            ? { fontSize: 46, lineHeight: 56, maxUnits: 29, maxLines: 3, startY: 188, subGap: 52, subFontSize: 22, subLineHeight: 32, subMaxUnits: 52 }
            : { fontSize: 40, lineHeight: 50, maxUnits: 34, maxLines: 3, startY: 188, subGap: 52, subFontSize: 22, subLineHeight: 32, subMaxUnits: 52 }

    const titleLines = wrapWeightedLines(cleanTitle, titleLayout.maxUnits, titleLayout.maxLines)
    const effectiveTitleLines = titleLines.length ? titleLines : ['CoreAsia Teknologi']

    const subStartY = titleLayout.startY + (effectiveTitleLines.length - 1) * titleLayout.lineHeight + titleLayout.subGap
    const subMaxLines = subStartY + titleLayout.subLineHeight <= 492 ? 2 : subStartY <= 492 ? 1 : 0
    const subLines = cleanSubtitle && subMaxLines > 0 ? wrapWeightedLines(cleanSubtitle, titleLayout.subMaxUnits, subMaxLines) : []

    const pillWidth = Math.min(540, Math.max(120, Math.round(measureWeightedUnits(cleanKicker) * 10.5 + 38)))
    const pillX = 1136 - pillWidth

    const chipElements: string[] = []
    let cursorX = 64
    for (const rawChip of (spec.chips || []).slice(0, 3)) {
        const chipText = sanitizeOgText(rawChip).slice(0, 30)
        if (!chipText) continue
        const chipWidth = Math.round(measureWeightedUnits(chipText) * 9.6 + 28)
        if (cursorX + chipWidth > 820) break
        chipElements.push(
            `<rect x="${cursorX}" y="544" width="${chipWidth}" height="36" rx="8" fill="#FFFFFF" fill-opacity="0.06"/>`,
            `<text x="${cursorX + Math.round(chipWidth / 2)}" y="567" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="600" font-size="15" fill="#CBD5E1">${escapeXml(chipText)}</text>`,
        )
        cursorX += chipWidth + 12
    }

    const renderedTitle = effectiveTitleLines
        .map(
            (line, idx) =>
                `<text x="64" y="${titleLayout.startY + idx * titleLayout.lineHeight}" font-family="Plus Jakarta Sans" font-weight="700" font-size="${titleLayout.fontSize}" fill="#F8FAFC">${escapeXml(line)}</text>`,
        )
        .join('')

    const renderedSubtitle = subLines
        .map(
            (line, idx) =>
                `<text x="64" y="${subStartY + idx * titleLayout.subLineHeight}" font-family="Plus Jakarta Sans" font-weight="600" font-size="${titleLayout.subFontSize}" fill="#94A3B8">${escapeXml(line)}</text>`,
        )
        .join('')

    // Concentric 4px-grid tonal frame (R_outer 24 = R_inner 16 + padding 8) preserving 1200:630 aspect ratio (440x232).
    const illustrationPanel = hasIllustration
        ? [
              '<rect x="680" y="184" width="456" height="248" rx="24" fill="url(#ca-panel-surface)"/>',
              '<rect x="688" y="192" width="440" height="232" rx="16" fill="#F8FAFC"/>',
              `<image x="688" y="192" width="440" height="232" preserveAspectRatio="xMidYMid slice" clip-path="url(#ca-art-clip)" href="${spec.illustrationDataUri}"/>`,
          ].join('')
        : ''

    return [
        '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">',
        '<defs>',
        '<linearGradient id="ca-top-bar" x1="0" y1="0" x2="1200" y2="0" gradientUnits="userSpaceOnUse">',
        '<stop offset="0" stop-color="#FFD670"/>',
        '<stop offset="0.52" stop-color="#FFBE3D"/>',
        '<stop offset="1" stop-color="#1BC49E"/>',
        '</linearGradient>',
        '<radialGradient id="ca-glow-gold" cx="1050" cy="88" r="520" gradientUnits="userSpaceOnUse">',
        '<stop offset="0" stop-color="#FFBE3D" stop-opacity="0.16"/>',
        '<stop offset="1" stop-color="#070A11" stop-opacity="0"/>',
        '</radialGradient>',
        '<radialGradient id="ca-glow-emr" cx="140" cy="580" r="460" gradientUnits="userSpaceOnUse">',
        '<stop offset="0" stop-color="#1BC49E" stop-opacity="0.14"/>',
        '<stop offset="1" stop-color="#070A11" stop-opacity="0"/>',
        '</radialGradient>',
        '<linearGradient id="ca-panel-surface" x1="908" y1="184" x2="908" y2="432" gradientUnits="userSpaceOnUse">',
        '<stop offset="0" stop-color="#1E293B" stop-opacity="0.92"/>',
        '<stop offset="1" stop-color="#0F172A" stop-opacity="0.88"/>',
        '</linearGradient>',
        '<clipPath id="ca-art-clip">',
        '<rect x="688" y="192" width="440" height="232" rx="16"/>',
        '</clipPath>',
        '</defs>',
        '<rect width="1200" height="630" fill="#070A11"/>',
        '<rect width="1200" height="630" fill="url(#ca-glow-gold)"/>',
        '<rect width="1200" height="630" fill="url(#ca-glow-emr)"/>',
        '<rect x="0" y="0" width="1200" height="5" fill="url(#ca-top-bar)"/>',
        // Bare CoreAsia C emblem without background box container
        '<svg x="64" y="53" width="42" height="42" viewBox="80 80 352 352">',
        '<defs>',
        '<linearGradient id="ca-mark-g" x1="58" y1="48" x2="456" y2="460" gradientUnits="userSpaceOnUse">',
        '<stop offset="0" stop-color="#FFD670"/>',
        '<stop offset="0.55" stop-color="#FFBE3D"/>',
        '<stop offset="1" stop-color="#1BC49E"/>',
        '</linearGradient>',
        '</defs>',
        '<path d="M387.5 150.4C355.5 120.7 310.8 102 258.8 102C162.7 102 99.7 168 99.7 256C99.7 343.9 162.7 410 258.8 410C311.7 410 356.5 391.4 388.2 361.5L339.7 315.1C319.2 333.2 291.7 344.7 259.7 344.7C204.5 344.7 168.9 307.6 168.9 256C168.9 204.3 204.5 167.3 259.7 167.3C291.7 167.3 319.2 178.7 339.7 196.8L387.5 150.4Z" fill="url(#ca-mark-g)"/>',
        '<circle cx="339" cy="256" r="31" fill="#E8FDF6" fill-opacity="0.95"/>',
        '</svg>',
        '<text x="120" y="84" font-family="Plus Jakarta Sans" font-weight="700" font-size="28">',
        '<tspan fill="#F8FAFC">Core</tspan><tspan fill="#FFBE3D">Asia</tspan>',
        '</text>',
        `<rect x="${pillX}" y="54" width="${pillWidth}" height="40" rx="20" fill="#FFBE3D" fill-opacity="0.13"/>`,
        `<text x="${pillX + Math.round(pillWidth / 2)}" y="79" text-anchor="middle" font-family="Plus Jakarta Sans" font-weight="600" font-size="14" letter-spacing="1.4" fill="#FFD670">${escapeXml(cleanKicker)}</text>`,
        renderedTitle,
        renderedSubtitle,
        illustrationPanel,
        '<line x1="64" y1="524" x2="1136" y2="524" stroke="#94A3B8" stroke-opacity="0.18" stroke-width="1"/>',
        chipElements.join(''),
        `<text x="1136" y="568" text-anchor="end" font-family="Plus Jakarta Sans" font-weight="700" font-size="18" fill="#1BC49E">${escapeXml(cleanFooter)}</text>`,
        '</svg>',
    ].join('')
}
