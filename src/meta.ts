import { OG_IMAGE_PATH } from './theme'

export type SocialMeta = {
  title: string
  description: string
  url: string
  image: string
}

/** The site-wide card. Bump ?v= when the image changes: crawlers cache by URL. */
export function socialImageUrl(origin: string): string {
  return origin.replace(/\/+$/, '') + OG_IMAGE_PATH + '?v=2'
}

/** Open Graph + Twitter tags. All present in the delivered HTML — crawlers do not run scripts. */
export function socialMetaTags(meta: SocialMeta): string {
  const t = escapeAttr(meta.title)
  const d = escapeAttr(meta.description)
  const u = escapeAttr(meta.url)
  const i = escapeAttr(meta.image)
  return [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${u}" />`,
    ...imageTags(i),
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`,
  ].join('\n')
}

/** Every preview image we serve is 1200×630. `i` is already attribute-escaped. */
function imageTags(i: string): string[] {
  return [
    `<meta property="og:image" content="${i}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:image" content="${i}" />`,
  ]
}

function escapeAttr(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

export function htmlHasOgTitle(html: string): boolean {
  return /(?:property|name)\s*=\s*["']og:title["']/i.test(html)
}

function htmlHasOgImage(html: string): boolean {
  return /(?:property|name)\s*=\s*["']og:image["']/i.test(html)
}

export function decodeEntities(s: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", nbsp: ' ', mdash: '—', ndash: '–', middot: '·' }
  return s.replace(/&(#?\w+);/g, (m, name) => named[name] ?? m)
}

const clean = (s: string | undefined) => decodeEntities(s ?? '').replace(/\s+/g, ' ').trim() || undefined

/** The document's own <title> and meta description, for its link preview. */
export function documentMeta(html: string): { title?: string; description?: string } {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]
  const tag = (html.match(/<meta\b[^>]*>/gi) ?? []).find((t) => /\bname\s*=\s*["']description["']/i.test(t))
  const description = tag && /\bcontent\s*=\s*(["'])([\s\S]*?)\1/i.exec(tag)?.[2]
  return { title: clean(title), description: clean(description) }
}

/**
 * Inject generated tags only when the document declares none of its own. One that
 * wrote its og:title but no og:image still gets the image.
 */
export function injectOgIfMissing(html: string, meta: SocialMeta): string {
  const hasTitle = htmlHasOgTitle(html)
  if (hasTitle && htmlHasOgImage(html)) return html
  const block = hasTitle ? imageTags(escapeAttr(meta.image)).join('\n') : socialMetaTags(meta)
  const lower = html.toLowerCase()
  const headEnd = lower.indexOf('</head>')
  if (headEnd !== -1) return html.slice(0, headEnd) + block + html.slice(headEnd)
  const htmlOpen = lower.indexOf('<html')
  if (htmlOpen !== -1) {
    const tagEnd = html.indexOf('>', htmlOpen)
    if (tagEnd !== -1) {
      return html.slice(0, tagEnd + 1) + `<head>${block}</head>` + html.slice(tagEnd + 1)
    }
  }
  return `<head>${block}</head>` + html
}
