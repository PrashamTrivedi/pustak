// The markdown viewer. Markdown is stored verbatim; browsers get it rendered as a
// themed reading page, everything else (agents, curl) gets the source.
//
// Markdown often arrives from somewhere its publisher did not read closely, so it
// must not run scripts on this origin. Two layers: raw HTML that can carry script
// or swallow the page is escaped, and the response's CSP only runs nonced scripts,
// which also stops inline handlers and javascript: links.
import { Marked, type Tokens } from 'marked'
import { decodeEntities, socialMetaTags } from './meta'
import { THEME_BODY_CSS, THEME_FONTS, THEME_ROOT_CSS, esc } from './theme'

export const MARKDOWN_CONTENT_TYPE = 'text/markdown; charset=utf-8'
const HTML_CONTENT_TYPE = 'text/html; charset=utf-8'

const hasMarkdownExtension = (key: string) => /\.(md|markdown)$/i.test(key)
const isMarkdownContentType = (type: string | undefined) => /^text\/(x-)?markdown\b/i.test(type ?? '')
const looksLikeHtmlDocument = (body: string) => /^\uFEFF?\s*(<!--[\s\S]*?-->\s*)*<(!doctype|html)\b/i.test(body)

/** Content type for a write that did not state one. */
export function defaultContentType(key: string): string {
  return hasMarkdownExtension(key) ? MARKDOWN_CONTENT_TYPE : HTML_CONTENT_TYPE
}

/** Whether a page may be markdown, judged without its body. */
export function maybeMarkdown(key: string, contentType: string | undefined): boolean {
  return isMarkdownContentType(contentType) || hasMarkdownExtension(key)
}

/**
 * Whether a page is markdown. A .md page is, whatever type it was stored with
 * (writes used to default every page to text/html), unless it holds an HTML document.
 */
export function isMarkdown(key: string, contentType: string | undefined, body: string): boolean {
  return isMarkdownContentType(contentType) || (hasMarkdownExtension(key) && !looksLikeHtmlDocument(body))
}

type Heading = { depth: number; id: string; text: string }
type RenderedMarkdown = { html: string; title?: string; description?: string; headings: Heading[] }

/** Split off a leading `---` block, reading only the flat keys we use. */
function splitFrontmatter(source: string): { body: string; meta: Record<string, string> } {
  const text = source.replace(/^\uFEFF/, '')
  const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  // Without a key it is a thematic break, not frontmatter.
  if (!match || !/^[\w-]+[ \t]*:/m.test(match[1])) return { body: text, meta: {} }
  const meta: Record<string, string> = {}
  for (const line of match[1].split(/\r?\n/)) {
    const pair = /^([\w-]+)[ \t]*:[ \t]*(.+?)[ \t]*$/.exec(line)
    if (pair) meta[pair[1].toLowerCase()] = pair[2].replace(/^(["'])(.*)\1$/, '$2')
  }
  return { body: text.slice(match[0].length), meta }
}

const plainText = (html: string) => decodeEntities(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()

const slugify = (text: string) =>
  text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').trim().replace(/\s+/g, '-') || 'section'

const UNSAFE_TAG = /<(?=\/?(?:script|style|iframe|title|textarea|xmp|noembed|noframes|plaintext|meta|link|base)\b)/gi

export function renderMarkdown(source: string): RenderedMarkdown {
  const { body, meta } = splitFrontmatter(source)
  const headings: Heading[] = []
  const usedIds = new Set<string>()
  let firstParagraph: string | undefined

  const marked = new Marked({ gfm: true })
  marked.use({
    renderer: {
      heading({ tokens, depth }: Tokens.Heading) {
        const inner = this.parser.parseInline(tokens)
        const text = plainText(inner)
        const base = slugify(text)
        let id = base
        for (let n = 1; usedIds.has(id); n++) id = `${base}-${n}`
        usedIds.add(id)
        headings.push({ depth, id, text })
        return `<h${depth} id="${esc(id)}">${inner}<a class="anchor" href="#${esc(encodeURIComponent(id))}" aria-label="Link to this section">#</a></h${depth}>\n`
      },
      paragraph({ tokens }: Tokens.Paragraph) {
        const inner = this.parser.parseInline(tokens)
        firstParagraph ||= plainText(inner) || undefined
        return `<p>${inner}</p>\n`
      },
      html({ text }: Tokens.HTML | Tokens.Tag) {
        return text.replace(UNSAFE_TAG, '&lt;')
      },
    },
  })

  const html = marked.parse(body, { async: false })
  const description = meta.description ?? firstParagraph
  return {
    html,
    title: meta.title ?? headings.find((h) => h.depth === 1)?.text,
    description: description && description.length > 200 ? description.slice(0, 199).trimEnd() + '…' : description,
    headings,
  }
}

/** Only nonced scripts run. Styles stay open: the source may use style attributes. */
export function markdownCsp(nonce: string): string {
  return `script-src 'nonce-${nonce}'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'`
}

type MarkdownPage = {
  key: string
  source: string
  url: string
  image: string
  nonce: string
  /** Bare document for iframes and link-preview screenshots. */
  embed: boolean
}

export function markdownPageHtml(page: MarkdownPage): string {
  const doc = renderMarkdown(page.source)
  const name = page.key.split('/').pop() || page.key
  const title = doc.title ?? name
  const [owner, ...rest] = page.key.split('/')
  const ownTitle = doc.headings.some((h) => h.depth === 1) || !doc.title ? '' : `<h1>${esc(doc.title)}</h1>`

  const sections = doc.headings.filter((h) => h.depth === 2 || h.depth === 3)
  const contents =
    !page.embed && sections.length > 2
      ? `<details class="contents"><summary>Contents</summary><nav aria-label="Contents"><ul>${sections
          .map((h) => `<li class="d${h.depth}"><a href="#${esc(encodeURIComponent(h.id))}">${esc(h.text)}</a></li>`)
          .join('')}</ul></nav></details>`
      : ''

  const bar = page.embed
    ? ''
    : `<header class="bar">
    <a class="mark" href="/" lang="hi" aria-label="Pustak home">पुस्तक</a>
    <span class="path"><a href="/${esc(encodeURIComponent(owner))}">${esc(owner)}</a>/${esc(rest.join('/'))}</span>
    <button type="button" data-copy>Copy Markdown</button>
    <a class="raw" href="?raw=1">View source</a>
  </header>`

  // In <head>, ahead of the content, so nothing in the content can reach the nonce.
  const script = page.embed
    ? ''
    : `<script nonce="${page.nonce}">
document.addEventListener('DOMContentLoaded', () => {
  const contents = document.querySelector('details.contents');
  if (contents && matchMedia('(min-width: 1100px)').matches) contents.open = true;
  const button = document.querySelector('[data-copy]');
  button.addEventListener('click', async () => {
    const say = (text) => { button.textContent = text; setTimeout(() => { button.textContent = 'Copy Markdown'; }, 1800); };
    try {
      const res = await fetch('?raw=1');
      if (!res.ok) throw new Error(String(res.status));
      await navigator.clipboard.writeText(await res.text());
      say('Copied');
    } catch { say('Copy failed'); }
  });
});
</script>`

  return /* html */ `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(doc.description ?? 'A page on Pustak.')}" />
${socialMetaTags({ title, description: doc.description ?? 'A page on Pustak.', url: page.url, image: page.image })}
${THEME_FONTS}
<style>
${THEME_ROOT_CSS}
${THEME_BODY_CSS}
  body { background-image: none; }
  .bar { display: flex; align-items: center; gap: .5rem 1rem; flex-wrap: wrap; padding: .7rem clamp(1rem, 3vw, 2rem); border-bottom: 1.5px solid var(--sindoor); }
  .bar .mark { font-family: var(--display); font-weight: 400; font-size: 1.5rem; line-height: 1.3; border: 0; }
  .bar .path { flex: 1; min-width: 0; color: var(--ink-soft); overflow-wrap: anywhere; }
  .bar button, .bar .raw { font: 600 .9rem/1.4 var(--text); color: var(--ink); background: none; border: 1.5px solid var(--rule); border-radius: 3px; padding: .35rem .8rem; cursor: pointer; }
  .bar button:hover, .bar .raw:hover { border-color: var(--sindoor); color: var(--sindoor-deep); }
  @media (max-width: 640px) { .bar .path { order: 1; flex-basis: 100%; } .bar .mark { margin-right: auto; } }
  :focus-visible { outline: 2px solid var(--neel); outline-offset: 2px; }

  .desk { display: grid; grid-template-columns: minmax(0, 50rem); justify-content: center; gap: 1.2rem 2.5rem; padding: clamp(1rem, 3vw, 2.5rem) clamp(.6rem, 3vw, 2rem) 5rem; }
  .leaf { background: #f8efd8; padding: clamp(1.4rem, 5vw, 3.5rem) clamp(1.2rem, 6vw, 4rem); border-inline: 5px double var(--sindoor); overflow-wrap: break-word; font-size: 1.09rem; line-height: 1.7; }
  .contents summary { cursor: pointer; font-weight: 600; }
  .contents ul { list-style: none; margin: .5rem 0 0; padding: 0; font-size: .95rem; line-height: 1.4; }
  .contents li { margin: .5rem 0; }
  .contents .d3 { padding-left: 1rem; }
  .contents a { color: var(--ink-soft); font-weight: 400; border: 0; }
  .contents a:hover { color: var(--sindoor-deep); }
  @media (min-width: 1100px) {
    .desk.with-contents { grid-template-columns: 14rem minmax(0, 50rem); }
    .contents { position: sticky; top: 1.5rem; align-self: start; max-height: calc(100vh - 3rem); overflow: auto; }
  }

  .leaf > :first-child { margin-top: 0; }
  .leaf > :last-child { margin-bottom: 0; }
  .leaf h1, .leaf h2, .leaf h3 { font-family: var(--display); font-weight: 400; line-height: 1.25; text-wrap: balance; scroll-margin-top: 1rem; }
  .leaf h1 { font-size: clamp(2rem, 6vw, 2.9rem); margin: 0 0 1.2rem; }
  .leaf h2 { font-size: 1.75rem; color: var(--sindoor); margin: 2.4rem 0 .7rem; }
  .leaf h3 { font-size: 1.3rem; margin: 1.9rem 0 .5rem; }
  .leaf h4, .leaf h5, .leaf h6 { font-size: 1.05rem; margin: 1.6rem 0 .4rem; }
  .anchor { margin-left: .4em; border: 0; font-family: var(--text); font-size: .75em; color: var(--ink-soft); opacity: 0; }
  :is(h1, h2, h3, h4, h5, h6):hover > .anchor, .anchor:focus-visible { opacity: 1; }
  .leaf p, .leaf ul, .leaf ol, .leaf blockquote, .leaf pre, .leaf table, .leaf details { margin: 0 0 1.1rem; }
  .leaf li { margin: .25rem 0; }
  .leaf li > :is(ul, ol) { margin: .25rem 0; }
  .leaf ul, .leaf ol { padding-left: 1.6rem; }
  .leaf li::marker { color: var(--sindoor); }
  .leaf li:has(> input[type=checkbox]) { list-style: none; margin-left: -1.5rem; }
  .leaf input[type=checkbox] { accent-color: var(--sindoor); margin-right: .4rem; }
  .leaf blockquote { margin-inline: 0; padding: .1rem 0 .1rem 1.3rem; border-left: 3px solid var(--haldi); color: var(--ink-soft); }
  .leaf blockquote > :last-child { margin-bottom: 0; }
  .leaf code { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: .86em; background: var(--paper-2); padding: .12em .35em; border-radius: 3px; }
  .leaf pre { background: var(--ink); color: #f5e6c4; padding: 1rem 1.2rem; border-radius: 4px; overflow-x: auto; line-height: 1.55; }
  .leaf pre code { background: none; padding: 0; color: inherit; }
  .leaf table { display: block; width: fit-content; max-width: 100%; overflow-x: auto; border-collapse: collapse; }
  .leaf :is(th, td) { padding: .5rem .9rem; border-bottom: 1px solid var(--rule); text-align: left; vertical-align: top; }
  .leaf :is(th, td)[align=right] { text-align: right; }
  .leaf :is(th, td)[align=center] { text-align: center; }
  .leaf th { border-bottom: 2px solid var(--sindoor); }
  .leaf img { max-width: 100%; height: auto; }
  .leaf hr { border: 0; border-top: 1.5px solid var(--rule); margin: 2.2rem 0; }
  .leaf summary { cursor: pointer; font-weight: 600; }
  @media print {
    .bar, .contents, .anchor { display: none; }
    body, .leaf { background: none; }
    .desk { display: block; padding: 0; }
    .leaf { border: 0; padding: 0; }
    .leaf pre { white-space: pre-wrap; background: none; color: inherit; border: 1px solid var(--rule); }
  }
</style>
${script}
</head>
<body>
  ${bar}
  <div class="desk${contents ? ' with-contents' : ''}">
    ${contents}
    <main class="leaf">
${ownTitle}${doc.html}
    </main>
  </div>
</body>
</html>`
}
