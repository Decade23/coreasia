/**
 * GET /dl/{mac,windows,android}
 *
 * Anti-unfurl installer & store gateway for CoreAsia Download Manager (CADM):
 * - Social preview bots receive `< 2 KB` `200 OK` OpenGraph HTML (0 binary fetch on R2).
 * - Human browsers receive `302 Found` to R2 `.dmg` / `-Setup.exe` or Google Play Store
 *   (`?direct=1` falls back to R2 `.apk`).
 * - Responses carry `Cache-Control: private, no-store, max-age=0` + `Vary: User-Agent`
 *   so CDNs never cross-serve bot HTML to humans or 302s to crawlers.
 */
import {
  createError,
  defineEventHandler,
  getHeader,
  getQuery,
  getRouterParam,
  sendRedirect,
  setResponseHeader,
  setResponseStatus,
} from 'h3'
import { resolveCadmDownloadRequest } from '../../lib/dl/cadm-download'

export default defineEventHandler((event) => {
  setResponseHeader(event, 'cache-control', 'private, no-store, max-age=0')
  setResponseHeader(event, 'cdn-cache-control', 'no-store')
  setResponseHeader(event, 'vary', 'User-Agent')
  setResponseHeader(event, 'x-content-type-options', 'nosniff')
  setResponseHeader(event, 'x-robots-tag', 'noindex, nofollow')

  const rawPlatform = getRouterParam(event, 'platform')
  const userAgent = getHeader(event, 'user-agent')
  const query = getQuery(event) as Record<string, unknown>

  const resolved = resolveCadmDownloadRequest({
    rawPlatform,
    userAgent,
    query,
    routePrefix: '/dl',
  })

  if (!resolved) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Platform unduhan tidak ditemukan',
    })
  }

  if (resolved.kind === 'preview') {
    setResponseStatus(event, 200)
    setResponseHeader(event, 'content-type', 'text/html; charset=utf-8')
    return event.method === 'HEAD' ? '' : resolved.html!
  }

  return sendRedirect(event, resolved.location!, 302)
})
