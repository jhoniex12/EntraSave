# EntraSave Architecture

This document describes the implemented EntraSave system. EntraSave is a
responsive personal-finance web application with a React SPA, an Express API,
and SQL Server persistence through Prisma.

## 1. System context

```text
Browser
  React 19 + React Router + Tailwind
        |
        | HTTPS via Cloudflare -> nginx (static client build)
        | HTTPS JSON, /api, credentials: include
        v
Node.js / Express
  authentication, RBAC, validation, business rules,
  rate limiting, audit, DTO mapping
        |
        | Prisma
        v
SQL Server
```

The client and server are separate packages and separate trust zones. The
browser is untrusted. Every protected operation is authenticated and authorized
again by the API regardless of client routing state. How production is hosted
and released is in [PRODUCTION.md](PRODUCTION.md).

## 2. Repository structure

```text
EntraSave/
  .claude/skills/release/  the /release command (production release checklist)
  client/
    public/              logo, icons, social image, robots.txt, llms.txt,
                         web manifest, IIS web.config
    scripts/
      prerender.mjs      build step: static HTML for public pages + sitemap
    src/
      auth/              session bootstrap and auth context
      components/        shared layout, modal, theme, legal page, summary UI
      lib/               API transport, endpoints, DTO mirrors, formatting,
                         currencies, theme, vault crypto, seo metadata
      pages/             route-level screens
      App.tsx            route table
      main.tsx           browser entry (fonts, CSS, router, auth provider)
      prerender-entry.tsx  build-time render of the public pages
      index.css          Tailwind, design tokens, global responsive/dark rules
  deploy/nginx/          production nginx site configuration
  mobile/ios/            native iPhone app (SwiftUI); talks to the same /api
                         with bearer-token sessions (see §5)
  scripts/release.sh     production release, run on the server over SSH
  server/
    prisma/              schema, migrations, seed
    src/
      config/            validated environment and Prisma client
      controllers/       endpoint policy declarations
      dto/               public response contracts
      middleware/        Express request/security/error middleware
      repositories/      persistence interfaces and Prisma adapters
      routes/             URL wiring
      schemas/            Zod request schemas
      services/           business use cases
      utils/              auth, JWT, money, errors, rate limits, logging
      app.ts              Express assembly
      server.ts           process entrypoint
  docs/
    ARCHITECTURE.md      this document
    PRODUCTION.md        production hosting, releases, rollback
    WINDOWS_SERVER_SETUP.md  alternative install on Windows Server/IIS
  AGENTS.md
  CODING_STANDARDS.md
  SECURITY.md
```

Both packages define `@/*` as their local `src/*` alias. They do not import
source code from each other.

## 3. Client architecture

### Routing

`client/src/App.tsx` owns the route table.

Public routes:

- `/`
- `/sign-in`
- `/sign-up`
- `/privacy`
- `/terms`
- `/cookies`
- `/data-deletion`
- `/share` (invite links, `/share#token`; it handles its own sign-in redirect,
  keeping the token in sessionStorage meanwhile, then asks to accept)

`/sign-in` and `/sign-up` render the landing page with the sign-in dialog over
it.

Authenticated routes are nested under `AppLayout`:

- `/dashboard`
- `/accounts`
- `/shared/:shareId` (read-only view of an account shared with you)
- `/transactions`
- `/calendar` (transactions and notes by day; see Calendar and notes)
- `/budgets`
- `/settings`, `/settings/currency`, `/settings/appearance`,
  `/settings/categories`, `/settings/budget`
- `/manage-account`
- `/vault`

Unknown paths redirect to `/`.

Public pages render immediately, without waiting for the session check, so the
prerendered HTML is not replaced by a loading screen. `AppLayout` waits for the
session check, then redirects signed-out users to `/sign-in`, sets the document
title per route, and renders the desktop header/profile menu and the mobile
bottom bar. This redirect is not a security control; the server remains
authoritative.

### Public pages, SEO and prerendering

The public pages (`/`, `/privacy`, `/terms`, `/cookies`, `/data-deletion`) are
prerendered to static HTML at build time so search engines, link previews and
AI assistants that do not run JavaScript see the full content.

- `client/src/lib/seo.ts` is the single source of page titles, descriptions,
  canonical URLs, the site URL, the support address and the legal revision date.
  `usePageMeta()` keeps the head tags current during client-side navigation.
- `client/src/prerender-entry.tsx` renders each public page signed out with
  `renderToString` and builds its head tags: canonical, Open Graph and Twitter
  tags, and on the home page Organization, WebSite, WebApplication and FAQPage
  JSON-LD (the FAQ comes from `LANDING_FAQ` in `pages/landing.tsx`).
- `client/scripts/prerender.mjs` (part of `npm run build`) fills the
  `<!-- seo:start -->` block and the root element of the built `index.html` and
  writes `index.html`, `<page>.html`, `app.html` (an empty `noindex` shell for
  signed-in routes and unknown URLs) and `sitemap.xml`.
- `main.tsx` starts the app with `createRoot`, which replaces the prerendered
  markup with identical client-rendered markup; there is no hydration step.
- The web server must serve `/privacy` from `privacy.html` and fall back to
  `app.html` (see `deploy/nginx/entrasave.conf`).
- `public/robots.txt`, `public/llms.txt` and `public/site.webmanifest` are
  static. Keep `llms.txt` and the FAQ factual when features change.

### Authentication state

`AuthContext` bootstraps the current session through the API and exposes the
current user and sign-out operation. The browser never receives the JWT. The
session cookie is attached automatically by `credentials: 'include'`.

### API access

`client/src/lib/api.ts` is the only raw transport layer. It:

- prefixes requests with `/api`;
- sends cookies;
- parses the `ActionResult<T>` envelope;
- returns successful data;
- throws `ApiError` for safe server errors and network failures.

`client/src/lib/endpoints.ts` declares typed feature operations. Pages call
these operations and mirror response contracts from `client/src/lib/types.ts`.

### State model

The client uses:

- auth context for session-wide identity;
- React Router for navigation and shareable filters;
- local component state for forms, dialogs, filters, and loaded page data.

There is no global finance-data cache. Mutations explicitly reload the affected
view. This is intentional for the current application size.

### Responsive shell

Desktop navigation appears at the `sm` breakpoint. Below it, a fixed bottom
navigation provides Home, Accounts, Add transaction, Activity, and Settings;
Budgets is in the profile menu. The central add button routes to
`/transactions?add=1`, which opens the Add Transaction dialog
(`components/transaction-form.tsx`); on `/calendar` it routes to
`/calendar?add=1` and the dialog opens there instead. Main content and the
bottom bar include safe-area spacing.

Dialogs (`components/modal.tsx`) are portaled to `document.body`, make the
app root `inert` while open, move focus into the dialog and restore it on close,
lock background scrolling, support Escape/backdrop close, and become scrollable
bottom sheets on small screens.

### Styling

Colours come from design tokens defined as CSS variables in `index.css`, with a
light and a dark value each, and exposed to Tailwind in `tailwind.config.ts`
(`page`, `card`, `soft`, `ink`, `ink-2`, `muted`, `line`, `forest`, `money`,
`chart`, `up`, `down`, `warn`). Fonts are DM Sans (text) and Lora italic
(display accents), bundled through Fontsource. Shared primitives such as
`PageHeader`, `Panel` and `Segmented` live in `components/ui.tsx`.

## 4. Server architecture

### Express pipeline

`createApp()` assembles middleware in this order:

1. trusted proxy configuration;
2. request/correlation context;
3. security headers;
4. allowlisted credentialed CORS;
5. 1 MB JSON parsing;
6. cookie parsing;
7. `/health`;
8. `/api` routes;
9. not-found and final error handling.

The API router mounts auth/OAuth, accounts, transactions, categories, budgets,
monthly balances, dashboard, users, exchange rates, the password vault, and
calendar notes.

### Layering

```text
route
  -> controller
    -> defineRoute pipeline
      -> service
        -> repository interface
          -> Prisma repository
```

Routes contain no domain logic. Controllers declare endpoint policy. Services
own use cases. Repository interfaces isolate persistence. Prisma adapters are
the normal database boundary.

### defineRoute

`server/src/utils/define-route.ts` standardizes protected requests:

1. establish request ID;
2. verify the session cookie and load `AuthContext`;
3. require the declared database-backed permission;
4. apply the declared rate limit;
5. parse the request body with Zod;
6. run an optional ownership hook;
7. call the service;
8. append a redacted audit entry when enabled;
9. return `ActionResult<T>`.

Public credential endpoints use the explicit public mode: required IP rate
limit, Zod parsing, no authenticated policy, and no authenticated audit entry.

OAuth start/callback endpoints are protocol boundaries rather than ordinary
JSON actions. They validate signed state and provider responses before
delegating identity creation/linking and session issuance to the auth service.

### API response envelope

```ts
type ActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: {
        code: string;
        message: string;
        requestId?: string;
        fieldErrors?: Record<string, string[]>;
        retryAfter?: number;
      };
    };
```

Expected `AppError` values map to stable HTTP statuses. Unexpected errors are
logged with a request ID and returned as generic internal failures.

## 5. Authentication and authorization

EntraSave supports credentials, Google OAuth, Facebook OAuth, and Sign in with
Apple (website flow, and native in the iOS app).

- Password hashing and verification are isolated in `utils/password.ts`.
- JWT signing and strict verification are isolated in `utils/jwt.ts`.
- The JWT contains identity/session claims, not roles or permissions.
- The website's JWT is stored only in the `entrasave_session` HttpOnly cookie.
- The iOS app's JWT is a bearer token (`Authorization: Bearer`, signed claim
  `cl: "m"`, `MOBILE_SESSION_TTL_SECONDS`, default 30 days) kept in the Keychain.
  It comes from `POST /auth/mobile/signin|signup|apple`, or from
  `/auth/mobile/exchange` after an app-started OAuth flow
  (`GET /auth/oauth/:provider?mobile=<S256 challenge>` ends at
  `entrasave://oauth?ticket=...`; the ticket is redeemed with the app's secret).
  `readSession()` accepts each token kind only on its own channel.
- `sessionVersion` provides server-side session invalidation for both kinds.
- OAuth flows validate signed state; Google uses provider token validation,
  Facebook uses provider token debugging/identity checks, and Apple identity
  tokens are verified against Apple's keys (`utils/apple.ts`). Apple's website
  answer is a form POST that is re-issued as a same-site GET to the callback.
- Provider IDs (`googleId`, `facebookId`, `appleId`) have SQL Server filtered
  unique indexes when non-null.
- `POST /users/delete` erases the account immediately (type DELETE, plus the
  password when one is set); the iOS app may pass a fresh Apple authorization
  code so the user's Apple tokens are revoked.

`requireAuth()` builds an `AuthContext` with the current user and
database-loaded roles/permissions. `requirePermission()` is deny-by-default.
Row ownership is enforced independently in repository predicates using
`userId`.

## 6. Domain model

### User and RBAC

- `User`: credentials/provider identities, profile, avatar, base currency,
  status, session version, soft deletion.
- `Role`, `Permission`, `UserRole`, `RolePermission`: database-backed
  authorization.
- `AuditLog`: append-only redacted security/business event record.

### Finance

- `Account`: user-owned account, type, its own currency, opening balance,
  archive and soft-delete state.
- `Category`: ordered user-owned income/expense category.
- `Transaction`: income, expense, or transfer-leg activity associated with an
  account and optional category. Its `currency` always mirrors its account's.
- `Budget`: reusable monthly limit for an expense category.
- `MonthlyBalance`: optional user-set starting balance for a zero-based
  year/month pair.
- `CalendarNote`: a user's note or reminder on a `DATE` day: a title, optional
  `details`, and `repeat` (`NONE` or `MONTHLY`). Deleted outright, together
  with its `CalendarNoteDone` rows.
- `CalendarNoteDone`: one ticked-off occurrence, keyed by note and day, so each
  month of a monthly reminder is done separately. Its note relation is NoAction
  (the single cascade path runs from `User`).
- `AccountShare`: read-only access to one account (`accountId`, `ownerId`,
  `viewerId`, unique per account and viewer). All relations are NoAction; rows
  are deleted explicitly with the share, the account or either user.
- `AccountShareInvite`: a single-use invite link: SHA-256 `tokenHash`
  (unique), `expiresAt` (7 days), `acceptedAt`.

### Password vault

- `VaultKey`: one row per user holding the scheme (`PIN`, or legacy
  `PASSWORD`), PBKDF2 salt/iterations, the peppered PIN verifier, the wrapped
  vault secret, the wrong-PIN counter and lock time, and a `keyVersion`
  counter. Legacy rows also hold a client-checked AES-GCM verifier.
- `VaultItem`: one opaque AES-GCM ciphertext and IV per saved entry.

## 7. Feature behavior

### Accounts

Accounts support creation, renaming, type changes, opening-balance changes,
archive/unarchive, deletion, active summaries, and per-account balance totals.
All account and transaction effects remain owner-scoped.

Each account has its own currency, chosen at creation (default: the base
currency). Changing an existing account's currency is a relabel for correcting
mistakes: the account and all of its transactions take the new code in one
database transaction, and amounts are not converted. Account summaries include,
for accounts in another currency, an estimated base-currency balance plus the
rate used (base units per 1 account unit) and its date; the Accounts page and
the dashboard show these as "≈ ₱450,000" and "1 AUD = ₱37.50".

### Shared accounts

An owner can share one account, view only, with up to 10 other users (viewers
plus pending invites). From the account's Share dialog (web) or swipe/menu
action (iOS) the owner creates a single-use invite link, sees who has access
and removes people or cancels links. The invitee opens the link, signs in or
signs up, and accepts. Viewers see the account under "Shared with you" and on a
read-only month view (`POST /shares/month`: starting/ending balance, money in
and out including transfers, and transactions with category names but no notes
and no transfer counterpart). Viewers can leave. Archiving the account hides it
from viewers; deleting it ends its shares. Shared accounts never appear in the
viewer's own lists, budgets, calendar or transaction screens.

Endpoints (`/api/shares/*`): owner `access`, `counts`, `invite`,
`cancel-invite`, `remove`; viewer `preview`, `accept`, `leave`, `accounts`,
`month`.

### Transactions and monthly balances

Transactions support creation, editing, deletion, income/expense categories,
monthly navigation, category filtering, and budget alerts. Monthly summaries
include starting balance, current balance, income, expense, net, manual-start
state, and category aggregation.

Summaries scoped to one account are in that account's currency. All-account
summaries are in the base currency (see Currencies and exchange rates). Month
responses carry `currency` and `ratesAsOf` so the client labels them correctly.

Transfers move money between two owned accounts as two linked legs written in
one database transaction. When the accounts use different currencies the user
supplies the amount received; each leg is stored in its own account's currency.
Across all accounts, transfers are excluded from income/expense but still move
the balance, so a cross-currency transfer leaves only its estimated FX
difference.

The mobile center button and dashboard Add Transaction entry use the same
`add=1` route trigger for the Add Transaction dialog.

### Categories and budgets

Categories are ordered per user and may be sorted or dragged. Expense categories
may have a monthly budget, set in the base currency. Budget status is SAFE, NEAR,
or OVER based on monthly expense aggregation, with spending in other currencies
converted at estimated rates. Changing a budgeted category to income clears the
incompatible budget.

### Calendar and notes

`/calendar` shows a month grid (Monday first). Transactions come from
`POST /transactions/month`, paged through every cursor up to 20 pages, and are
grouped by their stored UTC date. Transfers show once per `transferId`; day
totals stay per currency and leave transfers out. Selecting a day opens a dialog
with the day's notes and the full detail of its transactions. Transactions are
added in place with the shared Add Transaction dialog: from a day it starts on
that date and returns to the day afterwards; from the page header or the mobile
add button it starts on the last day tapped in the month on screen (else today).
The month reloads on save.

Notes (`POST /notes/list|create|update|delete|done`, permissions `notes.read`
and `notes.write`) are pinned to a day. `/notes/list` takes a zero-based month and
returns each note's occurrence in it: a `MONTHLY` note falls on its start day of
the month, or on the last day of shorter months, with a `done` flag for that
occurrence. `/notes/done` ticks or unticks one occurrence; the server rejects a
day the note does not fall on. Editing or deleting a monthly note changes the
whole series; moving its date or changing its repeat clears its ticks. Notes
appear only in the app: nothing is emailed or pushed. Audit records hold the note id, never its text. A user can keep up
to 2,000 notes.

### Dashboard

The dashboard answers one question: "am I saving this month, and is any
spending over budget?" It loads account summaries, categories, recent
transactions, budget status, and an aggregate dashboard response.

- Header: All time/Year/Month switch (All time is the default), period arrows in
  Year and Month (any past month or year back to the first year with activity,
  never the future; "Today" returns), account filter, an "est." currency pill when totals include converted amounts, and
  Add transaction.
- KPI cards: total balance, income, expenses, net income, savings rate. Each has one neutral
  baseline: the previous month in Month mode, the monthly average in Year and All time.
  The current month is unfinished, so it is never coloured against a full month.
- Budgets: the shown month's spending (this month in All time) against each budget, most-used first. A
  near-limit bar is amber; an over-budget bar is red with a ▲ and the limit
  marked. Each row opens that category's transactions.
- Categories: a ranked list with share bars (Spending / Income), following the
  period switch; the rows plus "Other" sum to the period total.
- Cash flow: income vs expenses per month of the shown year (January to now for
  the current year). In All time it covers the whole history: by month up to 18
  months, by year beyond that. Only the current month or year is dashed.
- Recent activity, and account balances ranked in the base currency.

`POST /dashboard/summary` takes optional `year` and `month` (0-based). The
server builds the trend from January through December of a past year, or through
the current month for this year, and refuses future years. `month` (default:
the latest month shown) drives the *ThisMonth fields and the monthly category
breakdown. `totalBalance` is always today's. The response echoes `year`/`month`
and gives `firstYear` (earliest activity) so clients can bound navigation. The
iOS Home chart steps through years the same way.

With `allTime: true` the response also carries `allTime` (and
`withShared.allTime`): income, expense, net, category totals and the trend for
everything up to the end of the current month, the same cut-off as the balance.
It is opt-in because it costs extra queries, whose number is bounded: at most 18
monthly or 12 yearly entries, with the oldest year open-ended ("To 2015").
`POST /transactions/month` takes `period: 'all'` with the same window, so an
all-time category on the dashboard opens a page with the same total;
`period: 'year'` for the current year also stops at the end of this month. Both
still list later transactions, and the page notes that they aren't counted. Dates
before 2000 (almost certainly mistyped) count in the totals but don't set where
the history starts.

Transaction dates are the user's local wall clock, so "the current month" is
theirs too. Endpoints that report today's figures (`/dashboard/summary`,
`/transactions/month`, `/accounts/summary`, `/accounts/balances`,
`/shares/accounts`, `/shares/month`) take an optional `localMonth` (`YYYY-MM`),
which `client/src/lib/endpoints.ts` always sends. The server uses it only if that
month is current somewhere on Earth, otherwise the UTC month
(`utils/current-month.ts`).

`/dashboard/summary` and `/transactions/month` also return `deletedCategories`,
so past transactions keep their category's name. A deleted category can still
filter the list, but can't be assigned to anything.

With nothing filtered, `POST /dashboard/summary` also returns `withShared`
when accounts are shared with the caller: the same headline figures (balance,
month and year income/expense/net) including those accounts, converted to the
base currency. Shared income/expense counts only INCOME and EXPENSE (transfers
move the balance only, as across the caller's own accounts). The KPI tiles show
it as a "With shared" line; iOS Home shows a second block. It is null with
nothing shared, a one-account filter, or unavailable rates.

Explanations live in tooltips (`data-tip`, rendered by `TooltipHost`), not as
sentences on the page.

### Password vault

The vault is reached from the profile menu (`/vault`) and unlocks with a
6-digit PIN. `client/src/lib/vault-crypto.ts` stretches the PIN with
PBKDF2-HMAC-SHA256 (600,000 iterations), sends only an HMAC "PIN proof" to
`/vault/unlock`, and combines the stretched PIN with the per-user vault secret
the server returns (HKDF-SHA256) into a non-extractable AES-256-GCM key. Each
entry (name, username, password, website, notes) is one JSON blob encrypted
with a fresh 96-bit IV. The PIN and key never leave the browser.

- The server stores the PIN verifier as an HMAC under a key derived from
  `VAULT_SECRET` and the vault secret AES-GCM-wrapped under another, bound to
  the user id (`server/src/utils/vault-secret.ts`). A database copy alone
  cannot be used to test PINs or decrypt entries.
- Five wrong PINs lock the vault for 15 minutes; each further wrong PIN
  doubles the lock, up to 24 hours. Only a correct PIN resets the counter.
  Attempts are claimed (and the lock set) before comparison with an
  optimistic counter check, so parallel guesses cannot exceed the limit.
- The key lives only in `VaultPage` state. Leaving the page, signing out,
  pressing Lock, or five idle minutes discards it.
- Entries show the username in clear; passwords are masked until the user
  toggles show/hide.
- Changing the PIN requires the current PIN proof (counted toward the
  lockout), re-encrypts every entry client-side, and submits them to
  `/vault/rekey`, which atomically bumps `keyVersion`, verifies the submitted
  ids match the stored set exactly, and replaces all ciphertext. Item
  create/update carry `keyVersion` and are rejected when stale.
- Legacy master-password vaults unlock in the browser once more and are then
  converted to a PIN through the same rekey path.
- A forgotten PIN cannot be recovered; `/vault/reset` deletes the key and all
  entries. Losing or changing `VAULT_SECRET` makes every vault unreadable.
- Website links render only for `http:`/`https:` URLs.

### Preferences and profile

Users can change display name, base currency, and theme, connect or disconnect
Google, Facebook and Apple (never the last sign-in method), and delete their
account (Manage account). The base currency is
the display currency for all-account totals, budgets, and monthly
starting-balance overrides; changing it does not rewrite any stored amount.
Theme selection is stored client-side and supports system, light, and dark.

### Currencies and exchange rates

Supported currencies are the static list in `server/src/utils/currencies.ts`
(mirrored in `client/src/lib/currencies.ts`). Repositories aggregate money
grouped by currency. Services convert those groups into one display currency
through `fxService`.

- Rates come from Frankfurter (European Central Bank reference rates, no API
  key) via the `FxRateProvider` seam in `repositories/fx.repository.ts`. Only
  currency codes are sent.
- Rates are cached in process for `FX_CACHE_TTL_SECONDS` (default 12 hours).
  After that the cached rates keep serving while a background refresh runs.
  A failed refresh keeps the last good rates and backs off for five minutes.
- Single-currency users never trigger a fetch. If a conversion is needed and no
  rates have ever loaded, the request fails with `UNAVAILABLE` (503).
- Every amount converts at the latest rate, not the rate on its transaction
  date, so converted totals are estimates. Stored amounts are never converted.
- Conversion uses bigint fixed-point arithmetic, with rates scaled by 10^12 and
  rounding half away from zero to 4 decimal places.
- `POST /api/fx/rates` and `POST /api/fx/convert` expose rates and estimates to
  the UI for the settings page and the cross-currency transfer prefill.

## 8. Data access and ownership

Every user-owned repository method accepts or derives `userId`. Active queries
also include `deletedAt: null` where applicable. Ownership is not established
by fetching an arbitrary row and filtering it afterward.

Important indexes include:

- account owner and soft-delete indexes;
- transaction owner/time, owner/account/time, owner/category;
- category owner/position;
- budget owner/period and owner/category/period uniqueness;
- monthly-balance owner/year/month uniqueness;
- vault item owner/creation time;
- calendar note owner/date, and completed occurrence owner/date;
- account share uniqueness per account/viewer, viewer, and owner/account;
- audit actor/target/action with time.

Dashboard and budget reporting use database aggregates/grouping rather than
query-per-category loops.

## 9. Security and operations

- CORS permits the configured client origin with credentials.
- Security middleware sets browser hardening headers.
- JSON bodies are capped at 1 MB.
- Request IDs flow through logs and safe error responses.
- Rate-limit policies are centralized behind a rate-limiter interface. The
  current implementation is in-memory, so production remains single-node until
  a shared limiter is introduced.
- Operational logs and audit metadata exclude sensitive values.
- The health endpoint is `GET /health`.
- Environment configuration is parsed once by
  `server/src/config/env.ts`; invalid configuration prevents startup.
- The only server-initiated outbound HTTP call besides OAuth is the exchange-rate
  fetch to the configured `FX_RATES_URL`. It has a fixed URL, a 5-second
  timeout, and a validated response.

See [../SECURITY.md](../SECURITY.md) for the full security contract.

## 10. Development and verification

Root commands:

```powershell
npm run install:all
npm run dev
npm run typecheck
npm run lint
npm run build
```

Server database commands:

```powershell
npm run prisma:generate --prefix server
npm run prisma:migrate --prefix server
npm run prisma:deploy --prefix server
npm run db:seed --prefix server
```

The Vite client proxies `/api` during development. `npm run build` in `client/`
typechecks, bundles, and prerenders the public pages into `client/dist`.

Production serves the client build and proxies `/api` through nginx behind
Cloudflare, with the API under pm2. Release with `/release` in Claude Code or
`scripts/release.sh`; see [PRODUCTION.md](PRODUCTION.md).

## 11. Evolution rules

Add capabilities inside the existing seams:

- new feature: schema, DTO, repository interface/adapter, service, controller,
  route, client endpoint/type/UI;
- new persistence technology: implement repository interfaces;
- multi-node deployment: replace the in-memory limiter before scaling out;
- background processing or object storage: introduce an explicit service
  boundary rather than embedding it in controllers/pages;
- public/mobile API: add a separately versioned surface while reusing services
  and DTO mapping rules.

These are extension rules, not claims that those capabilities currently exist.
