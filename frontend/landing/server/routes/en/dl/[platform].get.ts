/**
 * GET /en/dl/{mac,windows,android}
 *
 * Clean query-free English installer & store gateway for CoreAsia Download Manager:
 * - Social preview bots receive `< 2 KB` `200 OK` English OpenGraph HTML (`?lang=en`
 *   canonical & `og:url`) without fetching binaries from R2.
 * - Human browsers receive `302 Found` to `.dmg` / `-Setup.exe` or Google Play Store
 *   (`?direct=1` falls back to R2 `.apk`), forwarding UTM attribution into Play `referrer`.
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
import { resolveCadmDownloadRequest } from '../../../lib/dl/cadm-download'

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
    query: { ...query, lang: 'en' },
    routePrefix: '/en/dl',
  })

  if (!resolved) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Download platform not found',
    })
  }

  if (resolved.kind === 'preview') {
    setResponseStatus(event, 200)
    setResponseHeader(event, 'content-type', 'text/html; charset=utf-8')
    return event.method === 'HEAD' ? '' : resolved.html!
  }

  return sendRedirect(event, resolved.location!, 302)
})
