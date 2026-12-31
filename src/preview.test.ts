import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { documentMeta, injectOgIfMissing } from './meta'
import { getPreview, pageKeyFromPreview, previewImageUrl } from './preview'

const ORIGIN = 'https://pustak.example.test'
const KEY = 'alice/explainers/a page.html'

function fakeEnv(opts: { visibility?: string; contentType?: string; allowed?: boolean; status?: number } = {}) {
  const page = {
    etag: 'v1',
    httpMetadata: { contentType: opts.contentType ?? 'text/html' },
    customMetadata: { visibility: opts.visibility ?? 'unlisted' },
  }
  const store = new Map<string, { body: ArrayBuffer; customMetadata: Record<string, string> }>()
  const shots: string[] = []
  const env = {
    BUCKET: {
      head: async (k: string) => (k === KEY ? page : null),
      get: async (k: string) => store.get(k) ?? null,
      put: async (k: string, body: ArrayBuffer, o: { customMetadata: Record<string, string> }) =>
        void store.set(k, { body, customMetadata: o.customMetadata }),
    },
    BROWSER: {
      quickAction: async (_: string, o: { url: string }) => {
        shots.push(o.url)
        return new Response('jpeg', { status: opts.status ?? 200 })
      },
    },
    PREVIEW_RATELIMIT: { limit: async () => ({ success: opts.allowed ?? true }) },
  } as unknown as Parameters<typeof getPreview>[0]
  return { env, page, shots, store }
}

describe('getPreview', () => {
  it('renders once, then again only when the page content changes', async () => {
    const { env, page, shots } = fakeEnv()
    assert.ok(await getPreview(env, ORIGIN, KEY))
    assert.ok(await getPreview(env, ORIGIN, KEY))
    assert.deepEqual(shots, [`${ORIGIN}/alice/explainers/a%20page.html?pustak-embed=1`])
    page.etag = 'v2'
    await getPreview(env, ORIGIN, KEY)
    assert.equal(shots.length, 2)
  })

  it('stops serving a stored render once the page is private', async () => {
    const { env, page } = fakeEnv()
    assert.ok(await getPreview(env, ORIGIN, KEY))
    page.customMetadata.visibility = 'private'
    assert.equal(await getPreview(env, ORIGIN, KEY), null)
  })

  it('never opens the browser for missing, private, non-HTML or rate-limited pages', async () => {
    for (const opts of [{ visibility: 'private' }, { contentType: 'application/json' }, { allowed: false }]) {
      const { env, shots } = fakeEnv(opts)
      assert.equal(await getPreview(env, ORIGIN, KEY), null)
      assert.equal(shots.length, 0)
    }
    const { env, shots } = fakeEnv()
    assert.equal(await getPreview(env, ORIGIN, 'alice/nope'), null)
    assert.equal(shots.length, 0)
  })

  it('does not store a failed render', async () => {
    const { env, store } = fakeEnv({ status: 429 })
    assert.equal(await getPreview(env, ORIGIN, KEY), null)
    assert.equal(store.size, 0)
  })
})

describe('preview URLs and tags', () => {
  it('round-trips a page key through the image URL', () => {
    const url = new URL(previewImageUrl(ORIGIN, KEY, 'abcdef0123456789'))
    assert.equal(url.search, '?v=abcdef012345')
    assert.equal(pageKeyFromPreview(decodeURIComponent(url.pathname).slice(1)), KEY)
    assert.equal(pageKeyFromPreview('_og/x.png'), null)
  })

  it('reads the title and description from the document', () => {
    const html = `<head><title>Cause &amp;\n effect</title><meta content="It's why" name="description"></head>`
    assert.deepEqual(documentMeta(html), { title: 'Cause & effect', description: "It's why" })
    assert.deepEqual(documentMeta('<p>hi</p>'), { title: undefined, description: undefined })
  })

  it('adds only the image when the document wrote its own og:title', () => {
    const meta = { title: 'T', description: 'D', url: 'U', image: 'I' }
    const own = '<head><meta property="og:title" content="Mine"></head>'
    const out = injectOgIfMissing(own, meta)
    assert.match(out, /property="og:image" content="I"/)
    assert.equal(out.match(/og:title/g)?.length, 1)
    const full = '<head><meta property="og:title" content="M"><meta property="og:image" content="X"></head>'
    assert.equal(injectOgIfMissing(full, meta), full)
  })
})
