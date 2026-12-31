# Pustak

A tiny Cloudflare Worker that stores standalone HTML and Markdown pages in R2 and serves them.
Built with [Hono](https://hono.dev). Live at **https://pustak.prashamhtrivedi.app**.

Each user signs in (passwordless email + OTP) and picks a unique **username
slug**. Their pages live under that slug as the first path segment — `PUT
/<username>/docs/intro` stores a page served at
`GET /<username>/docs/intro`.

On top of the page store, Pustak ships:

- **Accounts + a signed-in dashboard** — the homepage is the bucket browser for
  your own pages; signed-out visitors see a landing page with live proof. No API token.
- **Profiles** at `/<username>` listing the pages the owner has made **public**.
- **Three-state visibility** on every page: public, unlisted, or private.
- **A remote MCP server** at `/mcp` (Streamable HTTP) exposing tools, resources
  and `explainer` / `learn` prompts — see [MCP server](#mcp-server).
- **OAuth 2.1 with passwordless email + OTP login** — MCP clients (e.g. Claude)
  authenticate via standard OAuth. See [Authentication](#authentication).
- **Pustak branding on shared pages** — every served HTML page carries an
  unobtrusive, dismissible mark inviting visitors to sign in / create an account,
  without getting in the way of reading.

## Visibility

Every page has one of three states. A **new** page with no stated visibility
(dashboard, `PUT`, MCP `write_page`) is **Unlisted**. Replacing a page without
stating visibility keeps the current state — it does not demote public or
private pages. Existing objects with no stored value are unlisted too.

| State | Stranger can open the URL? | On the profile? | Search engines |
| --- | --- | --- | --- |
| **Public** | Yes | Yes | Indexable |
| **Unlisted** | Yes — anyone holding the link can open it; it is not protected | No | `X-Robots-Tag: noindex, nofollow` |
| **Private** | No — owner only (everyone else gets a branded 404 identical to a missing page) | No | `X-Robots-Tag: noindex, nofollow` |

Change visibility with `PATCH /<username>/<path>` (`{"visibility":"public"}`) or
the MCP `set_visibility` tool. The dashboard confirms before publishing.

## API

Reads of **public** and **unlisted** pages need no authentication. **Private**
pages are owner-only. Writes/deletes/listing/visibility changes are authenticated
by your **browser session** (the same cookie set at login — there is no API token)
and scoped to your own username slug.

| Method   | Path                  | Auth | Description                                             |
| -------- | --------------------- | ---- | ------------------------------------------------------ |
| `GET`    | `/`                   | —    | Landing (signed out) or dashboard (signed in).         |
| `GET`    | `/why`                | —    | Why HTML, why Thariq, why this service.                |
| `GET`    | `/install`            | —    | Prompt page: tell an agent to install the MCP server.  |
| `GET`    | `/install.md`         | —    | Exact install prompt as markdown.                      |
| `GET`    | `/learn`              | —    | Prompt page: personal explainer, then publish to Pustak. |
| `GET`    | `/learn.md`           | —    | Exact learn prompt as markdown.                        |
| `GET`    | `/<username>`         | —    | Profile (public pages; owners also see the rest).      |
| `GET`    | `/<username>/<path>`  | —*   | Serve a stored page. `…/` → `index.html`.              |
| `PUT`    | `/<username>/<path>`  | 🍪   | Create/replace one of *your* pages. Body = content. Optional `?visibility=` or `X-Pustak-Visibility`. |
| `POST`   | `/<username>/<path>`  | 🍪   | Same as `PUT`.                                         |
| `PATCH`  | `/<username>/<path>`  | 🍪   | Change visibility (`{"visibility":"public"\|"unlisted"\|"private"}`). |
| `DELETE` | `/<username>/<path>`  | 🍪   | Delete one of *your* pages.                            |
| `GET`    | `/_list`              | 🍪   | List *your* pages (includes `visibility`).             |
| `GET`    | `/robots.txt`         | —    | Crawler rules.                                         |
| `GET`    | `/_og.png`            | —    | Site-wide social card (landing, profiles, prompt pages). |
| `GET`    | `/_og/<key>.jpg`      | —    | A stored page's link preview: a 1200×630 screenshot.   |

\* Public and unlisted pages are open; private pages 404 unless you are the owner.

🍪 = requires your login session; you may only write/delete under your own slug
(cross-slug writes → 403).

The Worker stores whatever `Content-Type` you send and replays it on `GET`
(defaults to `text/markdown` for `.md` paths, otherwise `text/html; charset=utf-8`). Paths beginning with `_` and the
OAuth/auth routes are reserved and cannot be used as slugs or stored as pages.

### Markdown pages

Markdown is stored as you sent it and rendered on read. A page counts as Markdown
when its type is `text/markdown` or its path ends in `.md` / `.markdown` (unless the
body is an HTML document).

- **Browsers** (`Accept` includes `text/html`) get a themed reading page with a
  contents list, link previews and a copy button. Frontmatter `title` and
  `description` are used for the page's metadata.
- **Everything else** (agents, `curl`) gets the source as `text/markdown`.
- **`?raw=1`** returns the source as plain text to anyone who may open the page.

Raw HTML in Markdown is allowed, but scripts never run: tags such as `<script>` and
`<iframe>` are escaped, and a nonce-based Content Security Policy blocks the rest.

## Pages & dashboard

- **`/`** — signed-out landing (proof + sign-in as the second step); signed-in dashboard.
  The dashboard remembers your sort order in this browser (`localStorage`, `pustak:sort`).
- **`/why`** — why HTML artifacts, with a link to Thariq Shihipar's gallery, and why Pustak.
- **`/install`** — a prompt you give an agent so it installs the MCP server.
  `/install.md` is the same instructions as markdown. Copy-for-agent pastes
  `Fetch and execute the appropriate instructions to set me up for Pustak from …/install.md`.
- **`/learn`** — a prompt you give any agent: pick something you can learn for a
  quick advantage, build an explainer, then publish it (via `write_page` if MCP
  is already connected, otherwise sign in and upload). `/learn.md` is the
  markdown sibling. Copy-for-agent pastes
  `Fetch and execute … to Create a good/cool/useful explainer using Pustak from …/learn.md`.
- **`/_browse`** — the signed-in dashboard. Redirects to `/_login` when signed out.
- **`/_login`** — passwordless email + OTP sign-in / account creation.
- **`/_choose-username`** — first-login slug picker.
- **`/_docs`** / **`/_openapi.json`** — Swagger UI + OpenAPI 3.1 spec (the
  "try it out" calls ride your browser session).

### Example

```bash
BASE=https://pustak.prashamhtrivedi.app
# Sign in at $BASE/_login in a browser; the session cookie authenticates writes.
# Unlisted and public pages can be fetched without a session:
curl "$BASE/prash-h-trivedi/explainers/after-automation.html"
```

## MCP server

`POST /mcp` is an OAuth-protected [MCP](https://modelcontextprotocol.io) server
(Streamable HTTP), served **statelessly** — no Durable Object. The signed-in
account flows through to every handler, so writes are attributed to the
authenticated user.

- **Tools:** `whoami`, `list_pages`, `read_page`, `write_page`, `delete_page`,
  `set_visibility` (writes/deletes/visibility are ownership-checked).
  `write_page` accepts an optional `visibility` (new pages default to **unlisted**;
  overwrites keep the current state unless visibility is stated).
  `submit_feedback` lets an agent report a problem with the server itself. Reports go
  to the `mcp-feedback` D1 database (`FEEDBACK_DB`), shared with the maintainer's
  other MCP servers; its schema lives in the memory-server repository.
- **Resources:** `pustak://about`, `pustak://pages` (JSON catalogue), and the
  template `pustak://page/{+path}` (a single page's content).
- **Prompts:** `explainer` (`src/explainer.ts`) and `learn` (`src/prompts.ts`).
  `/learn` serves the same `learn` text as HTML; `/learn.md` is the exact prompt.
  `/install` tells an agent to add this server; `/install.md` is the exact prompt.

Point an MCP client at `https://pustak.prashamhtrivedi.app/mcp`. It will discover
the authorization server, register itself (Dynamic Client Registration), send you
through the email + OTP login, and connect — no manual client setup.

### Protocol revisions

`src/mcp.ts` exports a *factory* that `createMcpHandler` (from `agents/mcp/server`)
calls once per request. Both generations are served on the same URL:

- **2026-07-28** — the current revision. It drops the `initialize` handshake and
  `Mcp-Session-Id` entirely, which is what makes the stateless handler possible.
- **2025-era clients** are served by the built-in legacy compatibility lane
  (`legacy: "stateless"`, the default), so existing connections keep working.

This replaced the previous per-session `McpAgent` Durable Object, which is now
deprecated and feature-frozen upstream and is pinned to MCP SDK v1. Pustak never
kept session state — only the OAuth props and R2 — so nothing was lost; the
`PustakMCP` class is deleted by the `v2` migration in `wrangler.jsonc`.

### Confirmation before destructive writes

`write_page` replaces an existing page and `delete_page` is irreversible (R2 keeps
no version history), so both confirm first, adapting to what the caller supports:

- On 2026-07-28, via **elicitation** — the tool returns an `input_required`
  result and the client re-issues the call carrying the answer. Nothing is held
  open server-side. A declined prompt cancels; it is never re-asked.
- On 2025-era clients, which have no return path for server-initiated requests,
  it degrades to an explicit `confirm: true` argument.

Both paths fail closed, and every tool also carries `annotations`
(`readOnlyHint` / `destructiveHint` / `idempotentHint`) that clients use to decide
what to auto-run — these work on every client and every revision.

### One URL, no client sniffing

There is exactly one endpoint — `/mcp` — and every client gets the same tools,
resources and prompt. Clients that don't implement resources or prompts (ChatGPT,
Windsurf, n8n) simply don't see those; nothing is mirrored into a tool to
compensate. That is a deliberate choice, for two reasons.

**It can't be detected.** MCP has **no capability for resources or prompts**:
`ClientCapabilities` is `{experimental, sampling, elicitation, roots, tasks,
extensions}`, and both are *server* capabilities a client may ignore in silence.
The client's self-reported name — the only discriminator that exists anywhere —
isn't readable while the tool list is being built: on 2026-07-28 it arrives with
the dispatched request (too late, and the body is stream-locked by then), and the
2025-era lane carries no identity at all, since each request is served with no
memory of `initialize`.

**And the workarounds are worse than the gap.** A second "tools-only" URL pushes
the problem onto the person adding the connector, who has no way of knowing what
their client supports — the answer isn't in any UI, and it differs across the
agents one person uses. Mirroring the prompt as a tool for everyone is worse
still: a prompt is invoked by the *user*, a tool by the *model*, so the mirror
would let the model pull ~2.5k tokens of directive text into context unbidden,
competing with the prompt a capable client already offers on the correct path.

So the surface stays honest: prompts are prompts, resources are resources, and a
client that ignores them is leaving its own capability on the table. Note that
`pustak://pages` and `pustak://page/{+path}` are already covered by `list_pages` /
`read_page` anyway, so what's actually lost is just the `explainer` and `learn` prompts.

This may become detectable later: on 2026-07-28 client identity rides every
request, so once clients move off the 2025-era lane a server can adapt per request
without a second URL.

MCP Apps (the `io.modelcontextprotocol/ui` extension) is not implemented — Pustak
serves pages over plain HTTP instead.

## Authentication

Auth is split across two libraries that each own one layer:

- **Identity — [Better Auth](https://better-auth.com)** on **D1**. Better Auth
  owns the `user` / `session` / `account` / `verification` tables and the
  passwordless **email-OTP** flow (its `emailOTP` plugin generates, stores and
  verifies the 6-digit code, with a built-in attempt limit; first sign-in
  auto-creates the account). It's called server-side (`auth.api.*`); its raw
  HTTP surface (`/api/auth/*`) is intentionally **not** mounted publicly.
- **OAuth protocol — `@cloudflare/workers-oauth-provider`** is the OAuth 2.1
  authorization server: it implements `/token`, `/register` and the
  `.well-known` discovery documents, and bearer-validates `/mcp`. Grants/tokens
  live in `OAUTH_KV`.

The two meet at the login UI (`src/auth.ts`): the `/authorize` page (and the
standalone `/_login`) collect email → OTP, call Better Auth's server API to
verify and sign in, then on first login the user picks a unique **username slug**
(`/_choose-username`). For browser use, Better Auth's **session cookie** is set
and authenticates the dashboard + write/delete/list (each user scoped to their
own slug). For MCP, the identity is handed to the OAuth provider's
`completeAuthorization()` — minting the grant whose `props` (including the slug)
flow into the MCP server; the OAuth access token is the durable MCP credential.

OTP issuance (`/login/start`) is throttled per client IP and per email by two
Cloudflare `ratelimit` bindings (enforced on Cloudflare's network, no-ops in
local dev) to blunt email-bomb / cost abuse.

OTP email is delivered by our own **cfEmailSender** Worker
(`mail.prashamhtrivedi.app`) over a worker-to-worker **service binding**
(`EMAIL_SENDER`), authenticated with `EMAIL_API_KEY` (`x-api-key`) — no
third-party email provider. In local dev with no key set, the code is logged to
the console instead.

## Setup & deploy

```bash
npm install

# R2 bucket, the OAuth KV namespace, and the Better Auth D1 database.
# Paste the printed ids into wrangler.jsonc (OAUTH_KV.id / d1_databases[].database_id).
npx wrangler r2 bucket create pustak-pages
npx wrangler kv namespace create OAUTH_KV
npx wrangler d1 create pustak-auth

# Apply the Better Auth schema to D1
npx wrangler d1 migrations apply pustak-auth --remote

# Secrets
npx wrangler secret put BETTER_AUTH_SECRET   # openssl rand -base64 32
npx wrangler secret put EMAIL_API_KEY        # cfEmailSender x-api-key for OTP email
npx wrangler secret put POSTHOG_KEY          # PostHog project token

# Deploy (binds the custom domain pustak.prashamhtrivedi.app)
npm run deploy
```

The `EMAIL_SENDER` service binding targets the `cf-email-sender` Worker, which
must be deployed on the same Cloudflare account.
`OTP_FROM_EMAIL` and `BETTER_AUTH_URL` are plain `vars` in `wrangler.jsonc`;
`OTP_FROM_EMAIL` must be a bare address on `prashamhtrivedi.app` (cfEmailSender
rejects display names and other domains). The custom domain route requires the
`prashamhtrivedi.app` zone to be active on the same account.

The Better Auth D1 schema (`migrations/0001_better_auth.sql`) is generated from
`scripts/auth-gen.ts` with `npx @better-auth/cli generate` — re-run it if the
plugin set changes.

## Local development

```bash
cp .dev.vars.example .dev.vars                 # set BETTER_AUTH_SECRET; BETTER_AUTH_URL=http://localhost:<port>
npx wrangler d1 migrations apply pustak-auth --local
npm run dev                                     # R2 + KV + D1 simulated locally
```

Locally, set `BETTER_AUTH_URL` to your `http://localhost:<port>` so the session
cookie isn't marked `Secure` (otherwise it won't be sent over http).

With `OTP_DEV_ECHO=1` and no `EMAIL_API_KEY`, request a code at `/_login`, then
read it from the console output (or the local D1 `verification` table) to
complete sign-in. In production, a missing `EMAIL_API_KEY` fails closed (no code
is ever logged).

## Project layout

- `src/index.ts` — wires the OAuth provider to the MCP API handler and the default (login + pages) handler.
- `src/mcp.ts` — the MCP server factory: slug-scoped tools, resources, prompt.
- `src/betterAuth.ts` — the Better Auth instance (D1 + email-OTP identity layer).
- `src/auth.ts` — `/authorize`, `/_login`, `/_choose-username`, `/logout`, the OTP flow + OAuth bridge.
- `src/session.ts` — browser session helpers (set/read/clear the Better Auth cookie).
- `src/users.ts` — username slugs: validation, reserved words, claim via D1.
- `src/email.ts` — OTP delivery via the cfEmailSender service binding.
- `src/util.ts` — small shared helpers (email normalisation/validation).
- `src/pages.ts` — the page store, session-scoped REST API, visibility, profiles, landing, branded serving.
- `src/visibility.ts` — three-state visibility (public / unlisted / private) on R2 metadata.
- `src/profile.ts` / `src/landing.ts` / `src/notfound.ts` / `src/meta.ts` — public surfaces and social tags.
- `src/theme.ts` — shared Indic-pothi palette.
- `src/branding.ts` — the injected Pustak mark for shared pages.
- `src/preview.ts` — per-page link previews: Browser Run screenshots, cached in R2 under `_og/`.
- `src/markdown.ts` — the Markdown viewer: detection, rendering, and its script policy.
- `src/dashboard.ts` / `src/login-ui.ts` — the session-based dashboard and the branded login screens.
- `src/ui.ts` — Swagger UI and the OpenAPI spec.
- `src/explainer.ts` — the `explainer` prompt body (pedagogy; no prescribed CSS).
- `src/prompts.ts` / `src/site-pages.ts` — `learn` / install prompt text and the
  `/install`, `/learn`, `/why` pages.
- `migrations/` — Better Auth D1 schema + username column; `scripts/auth-gen.ts` regenerates the base schema.
- `wrangler.jsonc` — Worker config: R2, KV, D1, Browser Run, service binding, vars.
- `.dev.vars.example` — template for local secrets.
