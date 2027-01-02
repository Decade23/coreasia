import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { deflateSync } from 'node:zlib'
import { Resvg, initWasm } from '@resvg/resvg-wasm'

const MAX_CONCURRENT_RENDERS = 2
const MAX_LRU_ENTRIES = 64
const MAX_PNG_BYTES = 98_000
const illustrationDataUriCache = new Map<string, string>()

const PNG_SIGNATURE = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

const CRC_TABLE = (() => {
    const table = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
        let c = n
        for (let k = 0; k < 8; k++) {
            c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
        }
        table[n] = c >>> 0
    }
    return table
})()

const crc32 = (typeBytes: Uint8Array, dataBytes: Uint8Array): number => {
    let c = 0xffffffff
    for (let i = 0; i < typeBytes.length; i++) {
        c = CRC_TABLE[(c ^ typeBytes[i]!) & 0xff]! ^ (c >>> 8)
    }
    for (let i = 0; i < dataBytes.length; i++) {
        c = CRC_TABLE[(c ^ dataBytes[i]!) & 0xff]! ^ (c >>> 8)
    }
    return (c ^ 0xffffffff) >>> 0
}

const makePngChunk = (typeAscii: string, data: Uint8Array): Uint8Array => {
    const typeBytes = Uint8Array.from(typeAscii, (ch) => ch.charCodeAt(0))
    const out = new Uint8Array(12 + data.byteLength)
    const view = new DataView(out.buffer)
    view.setUint32(0, data.byteLength, false)
    out.set(typeBytes, 4)
    out.set(data, 8)
    view.setUint32(8 + data.byteLength, crc32(typeBytes, data), false)
    return out
}

const paethPredictor = (a: number, b: number, c: number): number => {
    const p = a + b - c
    const pa = Math.abs(p - a)
    const pb = Math.abs(p - b)
    const pc = Math.abs(p - c)
    if (pa <= pb && pa <= pc) return a
    return pb <= pc ? b : c
}

const encodeOpaqueRgbPng = (rgba: Uint8Array, width: number, height: number, maskBits = 0xff): Uint8Array => {
    const rowBytes = width * 3
    const stride = 1 + rowBytes
    const raw = new Uint8Array(height * stride)
    const prevRow = new Uint8Array(rowBytes)
    const curRow = new Uint8Array(rowBytes)

    for (let y = 0; y < height; y++) {
        const srcRowOffset = y * width * 4
        for (let x = 0; x < width; x++) {
            const s = srcRowOffset + x * 4
            const d = x * 3
            const r = rgba[s]!
            const g = rgba[s + 1]!
            const b = rgba[s + 2]!
            // Preserve full 8-bit precision on bright text/emblem pixels; optionally strip dithering noise on dark background.
            if (maskBits !== 0xff && r < 64 && g < 64 && b < 64) {
                curRow[d] = r & maskBits
                curRow[d + 1] = g & maskBits
                curRow[d + 2] = b & maskBits
            } else {
                curRow[d] = r
                curRow[d + 1] = g
                curRow[d + 2] = b
            }
        }

        const dstOffset = y * stride
        raw[dstOffset] = 4 // Paeth filter
        for (let i = 0; i < rowBytes; i++) {
            const left = i >= 3 ? curRow[i - 3]! : 0
            const up = prevRow[i]!
            const upLeft = i >= 3 ? prevRow[i - 3]! : 0
            raw[dstOffset + 1 + i] = (curRow[i]! - paethPredictor(left, up, upLeft)) & 0xff
        }
        prevRow.set(curRow)
    }

    const compressed = deflateSync(raw, { level: 9 })

    const ihdrData = new Uint8Array(13)
    const ihdrView = new DataView(ihdrData.buffer)
    ihdrView.setUint32(0, width, false)
    ihdrView.setUint32(4, height, false)
    ihdrData[8] = 8 // 8-bit per channel
    ihdrData[9] = 2 // Truecolor RGB (card canvas is 100% opaque)
    ihdrData[10] = 0
    ihdrData[11] = 0
    ihdrData[12] = 0

    const ihdr = makePngChunk('IHDR', ihdrData)
    const idat = makePngChunk('IDAT', new Uint8Array(compressed.buffer, compressed.byteOffset, compressed.byteLength))
    const iend = makePngChunk('IEND', new Uint8Array(0))

    const totalLen = PNG_SIGNATURE.byteLength + ihdr.byteLength + idat.byteLength + iend.byteLength
    const png = new Uint8Array(totalLen)
    let offset = 0
    for (const part of [PNG_SIGNATURE, ihdr, idat, iend]) {
        png.set(part, offset)
        offset += part.byteLength
    }
    return png
}

let wasmReadyPromise: Promise<void> | null = null
let cachedFonts: [Uint8Array, Uint8Array] | null = null

let activeRenders = 0
const renderWaitQueue: Array<() => void> = []
const pngLruCache = new Map<string, Uint8Array>()

const acquireSlot = (): Promise<void> => {
    if (activeRenders < MAX_CONCURRENT_RENDERS) {
        activeRenders++
        return Promise.resolve()
    }
    return new Promise((resolveSlot) => {
        renderWaitQueue.push(() => {
            activeRenders++
            resolveSlot()
        })
    })
}

const releaseSlot = (): void => {
    activeRenders = Math.max(0, activeRenders - 1)
    const next = renderWaitQueue.shift()
    if (next) next()
}

const toUint8Array = (raw: unknown): Uint8Array | null => {
    if (!raw) return null
    if (raw instanceof Uint8Array) return raw
    if (Buffer.isBuffer(raw)) return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength)
    if (raw instanceof ArrayBuffer) return new Uint8Array(raw)
    if (
        typeof raw === 'object'
        && 'type' in raw
        && (raw as { type?: string }).type === 'Buffer'
        && Array.isArray((raw as { data?: unknown }).data)
    ) {
        return Uint8Array.from((raw as unknown as { data: number[] }).data)
    }
    return null
}

const loadNitroOrDiskAsset = async (storageName: string, key: string, diskRelativePath: string): Promise<Uint8Array> => {
    if (typeof useStorage === 'function') {
        try {
            const raw = await useStorage(storageName).getItemRaw(key)
            const bytes = toUint8Array(raw)
            if (bytes && bytes.byteLength > 0) return bytes
        } catch {
            // Fall back to direct file read in local Vitest or prerender CLI context.
        }
    }
    const buf = await readFile(resolve(process.cwd(), diskRelativePath))
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
}

const ensureInitialized = async (): Promise<[Uint8Array, Uint8Array]> => {
    if (!wasmReadyPromise) {
        wasmReadyPromise = (async () => {
            const [wasmBytes, boldBytes, semiBytes] = await Promise.all([
                loadNitroOrDiskAsset('assets:server', 'og:resvg-wasm.bin', 'node_modules/@resvg/resvg-wasm/index_bg.wasm'),
                loadNitroOrDiskAsset('assets:server', 'og:PlusJakartaSans-Bold.ttf', 'server/assets/og/PlusJakartaSans-Bold.ttf'),
                loadNitroOrDiskAsset('assets:server', 'og:PlusJakartaSans-SemiBold.ttf', 'server/assets/og/PlusJakartaSans-SemiBold.ttf'),
            ])
            await initWasm(wasmBytes)
            cachedFonts = [boldBytes, semiBytes]
        })().catch((err) => {
            wasmReadyPromise = null
            throw err
        })
    }
    await wasmReadyPromise
    return cachedFonts!
}

const getLru = (key: string): Uint8Array | undefined => {
    const hit = pngLruCache.get(key)
    if (!hit) return undefined
    pngLruCache.delete(key)
    pngLruCache.set(key, hit)
    return hit
}

const setLru = (key: string, value: Uint8Array): void => {
    if (pngLruCache.has(key)) pngLruCache.delete(key)
    else if (pngLruCache.size >= MAX_LRU_ENTRIES) {
        const oldest = pngLruCache.keys().next().value
        if (oldest !== undefined) pngLruCache.delete(oldest)
    }
    pngLruCache.set(key, value)
}

export const loadArticleIllustrationDataUri = async (illustrationName?: string): Promise<string | undefined> => {
    if (!illustrationName || !/^[a-z0-9-]+$/.test(illustrationName)) return undefined
    const cached = illustrationDataUriCache.get(illustrationName)
    if (cached) return cached
    try {
        const bytes = await loadNitroOrDiskAsset(
            'assets:server',
            `og:articles:${illustrationName}.jpg`,
            `public/social/articles/${illustrationName}.jpg`,
        )
        const dataUri = `data:image/jpeg;base64,${Buffer.from(bytes).toString('base64')}`
        illustrationDataUriCache.set(illustrationName, dataUri)
        return dataUri
    } catch {
        return undefined
    }
}

export const renderOgPng = async (svg: string, lruKey?: string, maxPngBytes = MAX_PNG_BYTES): Promise<Uint8Array> => {
    if (lruKey) {
        const hit = getLru(lruKey)
        if (hit) return hit
    }

    await acquireSlot()
    try {
        if (lruKey) {
            const hitAfterWait = getLru(lruKey)
            if (hitAfterWait) return hitAfterWait
        }

        const fontBuffers = await ensureInitialized()
        const resvg = new Resvg(svg, {
            fitTo: { mode: 'width', value: 1200 },
            font: {
                fontBuffers,
                defaultFontFamily: 'Plus Jakarta Sans',
            },
        })
        let rendered: ReturnType<typeof resvg.render> | null = null
        try {
            rendered = resvg.render()
            const { pixels, width, height } = rendered
            let pngBytes = encodeOpaqueRgbPng(pixels, width, height, 0xff)
            if (pngBytes.byteLength >= maxPngBytes) {
                pngBytes = encodeOpaqueRgbPng(pixels, width, height, 0xfe)
            }
            if (pngBytes.byteLength >= maxPngBytes) {
                pngBytes = encodeOpaqueRgbPng(pixels, width, height, 0xfc)
            }
            if (lruKey) setLru(lruKey, pngBytes)
            return pngBytes
        } finally {
            rendered?.free?.()
            resvg.free?.()
        }
    } finally {
        releaseSlot()
    }
}
