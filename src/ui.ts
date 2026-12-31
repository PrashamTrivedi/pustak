// The API reference at /_docs: Swagger UI (intended to be temporary) and its spec.
import { THEME_FOCUS_CSS, THEME_ROOT_CSS } from './theme'

/** Swagger UI shell (loaded from CDN), pointed at /_openapi.json. Temporary. */
export const SWAGGER_HTML = /* html */ `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>पुस्तक · विवरण</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Rozha+One&family=Mukta:wght@400;500;600&display=swap" rel="stylesheet" />
<link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
<style>
${THEME_ROOT_CSS}
${THEME_FOCUS_CSS}
  body { margin: 0; background: var(--paper); }
  .swagger-ui .topbar { display: none; }
  .vivaran {
    padding: 1.7rem clamp(1rem,4vw,2.6rem) 1.3rem; text-align: center;
    border-bottom: 1.5px solid var(--sindoor); box-shadow: 0 3px 0 -1.5px var(--sindoor);
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.16'/%3E%3C/svg%3E");
  }
  .vivaran .back { font-family: "Mukta", sans-serif; font-weight: 600; font-size: .66rem; letter-spacing: .24em; text-transform: uppercase; color: var(--link-text); text-decoration: none; }
  .vivaran h1 { font-family: "Rozha One", serif; font-weight: 400; font-size: clamp(2.4rem,8vw,4.4rem); margin: .35rem 0 0; color: var(--ink); }
  .vivaran h1 .bindu { color: var(--sindoor); }
  .vivaran p { font-family: "Mukta", sans-serif; font-weight: 600; font-size: .66rem; letter-spacing: .22em; text-transform: uppercase; color: var(--accent-text); margin: .45rem 0 0; }
  .swagger-ui, .swagger-ui .info .title, .swagger-ui .opblock-tag, .swagger-ui .info p { color: var(--ink); font-family: "Mukta", sans-serif; }
  .swagger-ui .info { margin: 1.6rem 0; }
  .swagger-ui .scheme-container { background: transparent; box-shadow: none; border-bottom: 1.5px solid var(--rule); }
  .swagger-ui .btn.authorize { border-color: var(--sindoor); color: var(--link-text); }
  .swagger-ui .btn.authorize svg { fill: var(--sindoor); }
  body { background-image: radial-gradient(130% 70% at 50% 0%, #efe1bd 0%, transparent 55%); }
</style>
</head>
<body>
<div class="vivaran">
  <a class="back" href="/_browse">← पुस्तक पर लौटें · back to the book</a>
  <h1 lang="hi">विवरण<span class="bindu">।</span></h1>
  <p>OpenAPI 3.1 · operations</p>
</div>
<div id="swagger"></div>
<script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
<script>
window.ui = SwaggerUIBundle({
  url: '/_openapi.json',
  dom_id: '#swagger',
  deepLinking: true,
  persistAuthorization: true,
});
</script>
</body>
</html>`

/** OpenAPI 3.1 spec. `origin` makes "Try it out" target the right host. */
export function openApiSpec(origin: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Pustak',
      version: '1.0.0',
      description:
        'Store and serve standalone HTML pages from R2. Each user\'s pages live under their ' +
        'username slug (/<username>/...). Each page is public (on the profile, indexable), ' +
        'unlisted (anyone holding the link can open it; it is not protected; not listed), or private (owner only). ' +
        'Writes, deletes, listing and visibility changes use your signed-in browser session and are scoped to your own slug. ' +
        'Signed-out GET / is the landing page. GET /<username> is that user\'s profile.',
    },
    servers: [{ url: origin }],
    components: {
      securitySchemes: {
        cookieAuth: { type: 'apiKey', in: 'cookie', name: 'better-auth.session_token', description: 'Your Pustak browser session — sign in at /_login.' },
      },
    },
    paths: {
      '/{path}': {
        parameters: [
          {
            name: 'path',
            in: 'path',
            required: true,
            description: 'Page path / storage key, e.g. "docs/intro". May contain slashes.',
            schema: { type: 'string' },
          },
        ],
        get: {
          summary: 'Serve a page',
          description:
            'Returns stored content when the page is public or unlisted, or when the owner requests a private page. ' +
            'Private pages return the same 404 as a missing path. Unlisted means anyone with the link can open it; it is not protected. ' +
            'Unlisted and private responses include X-Robots-Tag: noindex, nofollow. ' +
            'Markdown pages are rendered when Accept includes text/html; any other client gets the source.',
          parameters: [
            { name: 'raw', in: 'query', required: false, schema: { type: 'string', enum: ['1'] }, description: 'Markdown pages only: return the source as text/plain.' },
          ],
          responses: {
            '200': { description: 'Page content', content: { 'text/html': {}, 'text/markdown': {} } },
            '404': { description: 'Not found (missing or private)' },
          },
        },
        put: {
          summary: 'Create or replace a page',
          security: [{ cookieAuth: [] }],
          parameters: [
            {
              name: 'visibility',
              in: 'query',
              required: false,
              schema: { type: 'string', enum: ['public', 'unlisted', 'private'] },
              description:
                'Stored visibility when stated. Omit on create → unlisted. Omit on replace → keep the current visibility. Also accepted as header X-Pustak-Visibility.',
            },
          ],
          requestBody: {
            required: true,
            description: 'Raw page content. Stored Content-Type mirrors the request (default text/markdown for .md paths, otherwise text/html).',
            content: { 'text/html': { schema: { type: 'string' } }, 'text/markdown': { schema: { type: 'string' } }, 'application/octet-stream': {} },
          },
          responses: {
            '201': { description: 'Stored' },
            '400': { description: 'Empty body or invalid visibility' },
            '401': { description: 'Missing/invalid token' },
            '403': { description: 'Reserved path' },
          },
        },
        patch: {
          summary: 'Change page visibility',
          security: [{ cookieAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['visibility'],
                  properties: { visibility: { type: 'string', enum: ['public', 'unlisted', 'private'] } },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Updated' },
            '400': { description: 'Invalid visibility' },
            '401': { description: 'Unauthorized' },
            '403': { description: 'Not your page' },
            '404': { description: 'Not found' },
          },
        },
        post: {
          summary: 'Create or replace a page (alias of PUT)',
          security: [{ cookieAuth: [] }],
          requestBody: {
            required: true,
            content: { 'text/html': { schema: { type: 'string' } }, 'text/markdown': { schema: { type: 'string' } }, 'application/octet-stream': {} },
          },
          responses: { '201': { description: 'Stored' }, '401': { description: 'Unauthorized' } },
        },
        delete: {
          summary: 'Delete a page',
          security: [{ cookieAuth: [] }],
          responses: {
            '200': { description: 'Deleted' },
            '401': { description: 'Unauthorized' },
            '403': { description: 'Reserved path' },
            '404': { description: 'Not found' },
          },
        },
      },
      '/{username}': {
        get: {
          summary: 'User profile',
          description: 'Public profile for a claimed username: identity, optional sandboxed about frame, and public pages. Owners additionally see unlisted and private pages, marked.',
          parameters: [{ name: 'username', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Profile HTML' } },
        },
      },
      '/': {
        get: {
          summary: 'Landing or dashboard',
          description: 'Signed-out visitors get the public landing. Signed-in visitors get their dashboard.',
          responses: { '200': { description: 'HTML' } },
        },
      },
      '/_list': {
        get: {
          summary: 'List stored pages',
          security: [{ cookieAuth: [] }],
          parameters: [
            { name: 'prefix', in: 'query', required: false, schema: { type: 'string' }, description: 'Filter by key prefix.' },
          ],
          responses: {
            '200': {
              description: 'Page listing',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      count: { type: 'integer' },
                      pages: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            key: { type: 'string' },
                            size: { type: 'integer' },
                            uploaded: { type: 'string', format: 'date-time' },
                            contentType: { type: 'string' },
                            visibility: { type: 'string', enum: ['public', 'unlisted', 'private'] },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
            '401': { description: 'Unauthorized' },
          },
        },
      },
    },
  }
}
