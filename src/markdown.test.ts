import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultContentType, isMarkdown, markdownCsp, markdownPageHtml, renderMarkdown } from './markdown'
import { injectBranding } from './branding'
import { dashboardHtml } from './dashboard'

const page = (source: string, embed = false) =>
  markdownPageHtml({ key: 'reader/notes/a.md', source, url: 'https://x.test/reader/notes/a.md', image: 'https://x.test/i.jpg', nonce: 'N0NCE', embed })

test('markdown is recognised by type or extension, but an HTML document is not', () => {
  assert.equal(isMarkdown('u/a', 'text/markdown; charset=utf-8', 'x'), true)
  assert.equal(isMarkdown('u/a.md', 'text/html; charset=utf-8', '# x'), true)
  assert.equal(isMarkdown('u/a.md', 'text/html', '\n<!DOCTYPE html><p>x'), false)
  assert.equal(isMarkdown('u/a.html', 'text/html', '# x'), false)
  assert.match(defaultContentType('u/a.MD'), /^text\/markdown/)
  assert.match(defaultContentType('u/a'), /^text\/html/)
})

test('frontmatter supplies metadata; a leading thematic break is kept', () => {
  const doc = renderMarkdown('---\ntitle: "Hello"\ndescription: D\n---\nbody')
  assert.equal(doc.title, 'Hello')
  assert.equal(doc.description, 'D')
  assert.equal(doc.html.trim(), '<p>body</p>')
  assert.match(renderMarkdown('---\n\njust text\n\n---\n').html, /<hr>[\s\S]*just text/)
})

test('heading ids are unique and keep non-Latin text', () => {
  const ids = renderMarkdown('# कुंजी और नाम\n## A & B\n## A & B\n## A-B-1\n## !!!').headings.map((h) => h.id)
  assert.equal(ids[0], 'कुंजी-और-नाम')
  assert.equal(new Set(ids).size, ids.length)
})

test('script-capable HTML is escaped and only our own script carries the nonce', () => {
  const html = page('<script>alert(1)</script>\n\nx <iframe src=y></iframe>\n\n# <img alt="><script>z</script>">\n\n</style><STYLE>*{}</STYLE>')
  assert.equal(html.match(/<script\b/gi)?.length, 1)
  assert.match(html, /<script nonce="N0NCE">/)
  assert.doesNotMatch(html, /<iframe/i)
  assert.match(markdownCsp('N0NCE'), /^script-src 'nonce-N0NCE';/)
  assert.match(injectBranding(html, { nonce: 'N0NCE' }), /<script nonce="N0NCE">\s*\(function/)
})

test('titles are escaped, and embeds carry no chrome or script', () => {
  const html = page('---\ntitle: </title><b>\n---\nx', true)
  assert.match(html, /<title>&lt;\/title&gt;&lt;b&gt;<\/title>/)
  assert.doesNotMatch(html, /<script|class="bar"/)
})

test('the dashboard inline script parses', () => {
  const script = /<script>([\s\S]*?)<\/script>/.exec(dashboardHtml('reader', 'r@example.com'))![1]
  assert.doesNotThrow(() => new Function(script))
})
