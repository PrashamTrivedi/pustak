import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { injectBranding } from './branding'
import { dashboardHtml } from './dashboard'
import { landingHtml } from './landing'
import { loginPage } from './login-ui'
import { markdownPageHtml } from './markdown'
import { notFoundHtml } from './notfound'
import { buildProfileModel, profileHtml } from './profile'
import { installHtml, learnHtml, whyHtml } from './site-pages'
import { THEME_BODY_CSS, THEME_FOCUS_CSS, THEME_ROOT_CSS } from './theme'
import { SWAGGER_HTML } from './ui'

function relativeLuminance(hex: string): number {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim())
  assert.ok(m, `expected 6-digit hex color, got ${hex}`)
  const [r, g, b] = [m[1], m[2], m[3]].map((ch) => {
    const s = parseInt(ch, 16) / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg)
  const l2 = relativeLuminance(bg)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

function parseRootTokens(css: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    out[m[1]] = m[2].trim()
  }
  return out
}

describe('semantic accessible theme tokens', () => {
  const tokens = parseRootTokens(THEME_ROOT_CSS)
  const lightSurfaces = [
    ['--paper', tokens['--paper']],
    ['--paper-2', tokens['--paper-2']],
    ['input surface #fbf3dc', '#fbf3dc'],
  ] as const

  it('defines semantic accessible tokens while preserving decorative tokens', () => {
    assert.equal(tokens['--ink-muted-aa'], '#5c4a21')
    assert.equal(tokens['--accent-text'], '#734c06')
    assert.equal(tokens['--link-text'], '#9a2410')
    assert.equal(tokens['--border-control'], '#7a6436')
    assert.equal(tokens['--haldi'], '#c4881a')
    assert.equal(tokens['--rule'], '#c9ad72')
    assert.equal(tokens['--neel'], '#243a82')
  })

  it('meets WCAG 2.2 AA 4.5:1 contrast for all normal text and link tokens on light surfaces', () => {
    for (const tokenName of ['--ink-muted-aa', '--accent-text', '--link-text'] as const) {
      for (const [surfaceName, bg] of lightSurfaces) {
        const ratio = contrastRatio(tokens[tokenName], bg)
        assert.ok(
          ratio >= 4.5,
          `expected ${tokenName} (${tokens[tokenName]}) on ${surfaceName} (${bg}) >= 4.5:1, got ${ratio.toFixed(2)}:1`,
        )
      }
    }
  })

  it('meets WCAG 2.2 AA 3.0:1 non-text contrast for interactive borders and focus rings', () => {
    for (const tokenName of ['--border-control', '--neel'] as const) {
      for (const [surfaceName, bg] of lightSurfaces) {
        const ratio = contrastRatio(tokens[tokenName], bg)
        assert.ok(
          ratio >= 3.0,
          `expected ${tokenName} (${tokens[tokenName]}) on ${surfaceName} (${bg}) >= 3.0:1, got ${ratio.toFixed(2)}:1`,
        )
      }
    }
  })

  it('preserves >= 4.5:1 contrast for dark-surface highlights', () => {
    assert.ok(contrastRatio(tokens['--haldi'], tokens['--ink']) >= 4.5)
    assert.ok(contrastRatio(tokens['--ink'], tokens['--haldi']) >= 4.5)
    assert.ok(contrastRatio('#fdf2d8', tokens['--ink']) >= 4.5)
  })
})

describe('shared tokens and focus-visible rules across rendered pages', () => {
  const sampleProfile = profileHtml(
    buildProfileModel(
      { username: 'alice', name: 'Alice' },
      [
        { path: 'open.html', visibility: 'public' },
        { path: 'draft.html', visibility: 'unlisted' },
      ],
      { isOwner: true, asPublic: false, origin: 'https://pustak.example', signedIn: true },
    ),
  )

  const pages: Array<[string, string]> = [
    ['dashboard', dashboardHtml('alice', 'alice@example.com')],
    ['markdown', markdownPageHtml({ key: 'alice/notes.md', source: '# Notes\n\nHello world.', url: 'https://pustak.example/alice/notes.md', image: 'https://pustak.example/_og/alice/notes.md', nonce: 'test-nonce', embed: false })],
    ['swagger', SWAGGER_HTML],
    ['login', loginPage({ step: 'email', action: '/_login' })],
    ['landing', landingHtml('https://pustak.example')],
    ['notfound', notFoundHtml()],
    ['profile', sampleProfile],
    ['install', installHtml('https://pustak.example')],
    ['learn', learnHtml('https://pustak.example')],
    ['why', whyHtml('https://pustak.example')],
  ]

  it('shares THEME_ROOT_CSS and THEME_FOCUS_CSS across all Pustak pages', () => {
    assert.ok(THEME_BODY_CSS.includes('color: var(--link-text)'))
    assert.ok(THEME_BODY_CSS.includes(THEME_FOCUS_CSS))
    for (const [name, html] of pages) {
      assert.ok(html.includes('--ink-muted-aa: #5c4a21'), `${name} should include THEME_ROOT_CSS`)
      assert.ok(html.includes('outline: 2px solid var(--neel)'), `${name} should include shared :focus-visible outline`)
      assert.ok(html.includes('outline-offset: 2px'), `${name} should include 2px focus outline offset`)
    }
  })

  it('does not strip keyboard focus outlines on dashboard inputs or selects', () => {
    const dash = dashboardHtml('alice', 'alice@example.com')
    assert.ok(!dash.includes('outline: 0'), 'dashboard should not contain outline: 0')
    assert.ok(!dash.includes('outline:0'), 'dashboard should not contain outline:0')
    assert.ok(dash.includes('border: 1.5px dashed var(--border-control)'), 'dropzone should use --border-control')
  })

  it('preserves dark-surface gold highlights on landing, site pages, dashboard, and profile', () => {
    assert.ok(landingHtml('https://pustak.example').includes('.proof small { display: block; letter-spacing: .2em; text-transform: uppercase; font-size: .62rem; color: var(--haldi);'))
    assert.ok(installHtml('https://pustak.example').includes('.give .l { display: block; letter-spacing: .2em; text-transform: uppercase; font-size: .62rem; color: var(--haldi);'))
    assert.ok(dashboardHtml('alice', 'alice@example.com').includes('.code button { background: none; border: 0; color: #f0c877;'))
    assert.ok(dashboardHtml('alice', 'alice@example.com').includes('.code button:focus-visible { outline-color: var(--haldi); }'))
    assert.ok(sampleProfile.includes('.vis-quiet .mark { color: var(--ink); background: var(--haldi); }'))
  })

  it('updates branding badge colors and restores :focus-visible on #pustak-mark-x', () => {
    const branded = injectBranding('<html><body><h1>Hello</h1></body></html>')
    assert.ok(branded.includes('border:1.5px solid #7a6436'))
    assert.ok(branded.includes('#pustak-mark-home{font-family:Georgia,serif;color:#9a2410;'))
    assert.ok(branded.includes('#pustak-mark-x{all:unset;cursor:pointer;color:#5c4a21;'))
    assert.ok(branded.includes('#pustak-mark a:focus-visible,#pustak-mark-x:focus-visible{outline:2px solid #243a82;outline-offset:2px;'))
    assert.ok(contrastRatio('#5c4a21', '#efe1bf') >= 4.5)
    assert.ok(contrastRatio('#9a2410', '#efe1bf') >= 4.5)
    assert.ok(contrastRatio('#243a82', '#efe1bf') >= 4.5)
    assert.ok(contrastRatio('#7a6436', '#efe1bf') >= 3.0)
  })
})
