/**
 * GET /en/cadm
 *
 * Clean query-free English entry URL (`https://coreasia.id/en/cadm`) for global
 * social posts and campaign bios. Redirects with HTTP 302 to
 * `/products/downloader?lang=en` while preserving sanitized `utm_*` and `ref`
 * attribution tokens.
 */
import { defineEventHandler, getQuery, sendRedirect, setResponseHeader } from 'h3'
import { buildEnCadmLandingTarget } from '../../lib/dl/cadm-download'

export default defineEventHandler((event) => {
  setResponseHeader(event, 'cache-control', 'private, no-store, max-age=0')
  setResponseHeader(event, 'x-content-type-options', 'nosniff')

  const query = getQuery(event) as Record<string, unknown>
  const target = buildEnCadmLandingTarget(query)
  return sendRedirect(event, target, 302)
})
