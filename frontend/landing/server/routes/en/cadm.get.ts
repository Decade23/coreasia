/**
 * GET & HEAD /en/cadm
 *
 * Clean query-free English entry URL (`https://coreasia.id/en/cadm`) for global
 * social posts and campaign bios:
 * - Social preview bots receive `< 2 KB` `200 OK` English OpenGraph HTML directly
 *   (`og:locale="en_US"`, `og:url="https://coreasia.id/en/cadm"`, product OG image).
 * - Human browsers receive `302 Found` to `/products/downloader?lang=en` while
 *   preserving sanitized `utm_*` and `ref` attribution tokens.
 */
import {
  defineEventHandler,
  getHeader,
  getQuery,
  sendRedirect,
  setResponseHeader,
  setResponseStatus,
} from 'h3'
import { resolveEnCadmLandingRequest } from '../../lib/dl/cadm-download'

export default defineEventHandler((event) => {
  setResponseHeader(event, 'cache-control', 'private, no-store, max-age=0')
  setResponseHeader(event, 'cdn-cache-control', 'no-store')
  setResponseHeader(event, 'vary', 'User-Agent')
  setResponseHeader(event, 'x-content-type-options', 'nosniff')
  setResponseHeader(event, 'x-robots-tag', 'noindex, nofollow')

  const userAgent = getHeader(event, 'user-agent')
  const query = getQuery(event) as Record<string, unknown>
  const resolved = resolveEnCadmLandingRequest({ userAgent, query })

  if (resolved.kind === 'preview') {
    setResponseStatus(event, 200)
    setResponseHeader(event, 'content-type', 'text/html; charset=utf-8')
    return event.method === 'HEAD' ? '' : resolved.html!
  }

  return sendRedirect(event, resolved.location!, 302)
})
