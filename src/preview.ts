// Link previews: a real screenshot of each stored page, used as its og:image.
//
// Served at /_og/<key>.jpg and rendered by Browser Run. Renders are kept in R2
// under `_og/` — a reserved segment, so no user can own or list it — tagged with
// the etag of the page they show. A page whose content changes gets a new etag,
// which both invalidates the stored render and changes the ?v= in the og:image
// URL, so social crawlers fetch the new picture.
//
// Writes render ahead of time (crawlers give up after a few seconds); pages that
// predate this, or whose render failed, are rendered on the first request.
import { isHtmlContentType } from './branding'
import { maybeMarkdown } from './markdown'
import { readVisibility } from './visibility'
import type { Bindings } from './types'

export const PREVIEW_PREFIX = '/_og/'

type PreviewEnv = Pick<Bindings, 'BUCKET' | 'BROWSER' | 'PREVIEW_RATELIMIT'>

const encodeKey = (key: string) => key.split('/').map(encodeURIComponent).join('/')
const previewKey = (key: string) => `_og/${key}.jpg`

export function previewImageUrl(origin: string, key: string, etag: string): string {
  return `${origin.replace(/\/+$/, '')}${PREVIEW_PREFIX}${encodeKey(key)}.jpg?v=${etag.slice(0, 12)}`
}

/** The page key behind a decoded `_og/<key>.jpg` object key, or null. */
export function pageKeyFromPreview(objectKey: string): string | null {
  return /^_og\/(.+)\.jpg$/.exec(objectKey)?.[1] ?? null
}

/**
 * The preview for a page, rendering it if the stored one is missing or stale.
 * Null when the page has no preview (missing, private, not a document) or the render
 * failed. Visibility is read on every call, so a page made private stops
 * exposing its earlier render.
 */
export async function getPreview(
  env: PreviewEnv,
  origin: string,
  key: string,
): Promise<ArrayBuffer | ReadableStream | null> {
  const page = await env.BUCKET.head(key)
  if (!page || readVisibility(page.customMetadata) === 'private') return null
  const contentType = page.httpMetadata?.contentType
  if (!isHtmlContentType(contentType ?? 'text/html') && !maybeMarkdown(key, contentType)) return null

  const stored = await env.BUCKET.get(previewKey(key))
  if (stored?.customMetadata?.source === page.etag) return stored.body

  // Browser time is billed, and both writes and this route can trigger it.
  const { success } = await env.PREVIEW_RATELIMIT.limit({ key: key.split('/')[0] })
  if (!success) return null

  try {
    const shot = await env.BROWSER.quickAction('screenshot', {
      url: `${origin.replace(/\/+$/, '')}/${encodeKey(key)}?pustak-embed=1`,
      viewport: { width: 1200, height: 630 },
      screenshotOptions: { type: 'jpeg', quality: 82 },
      gotoOptions: { waitUntil: 'load', timeout: 15_000 },
      waitForTimeout: 1500, // let entrance animations settle
    })
    if (!shot.ok) throw new Error(`${shot.status} ${(await shot.text()).slice(0, 300)}`)
    const image = await shot.arrayBuffer()
    await env.BUCKET.put(previewKey(key), image, {
      httpMetadata: { contentType: 'image/jpeg' },
      customMetadata: { source: page.etag },
    })
    return image
  } catch (err) {
    console.error('preview render failed', key, err)
    return null
  }
}

export async function deletePreview(env: PreviewEnv, key: string): Promise<void> {
  await env.BUCKET.delete(previewKey(key))
}
