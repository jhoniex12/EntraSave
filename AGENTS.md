# EntraSave Agent Guide

This repository is the authoritative EntraSave application. Treat it as a
standalone product; no other project is a source of truth for its behavior,
design, or architecture.

Read this file before changing code. Detailed design lives in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), implementation conventions in
[CODING_STANDARDS.md](CODING_STANDARDS.md), and security requirements in
[SECURITY.md](SECURITY.md).

## Repository shape

- `client/`: React 19, React Router, Vite, Tailwind CSS.
- `server/`: Node.js, Express, Zod, Prisma, SQL Server.
- `server/prisma/`: schema, migrations, and RBAC seed data.
- `docs/`: architecture and operating documentation
  ([docs/PRODUCTION.md](docs/PRODUCTION.md) for hosting and releases).
- `deploy/nginx/`, `scripts/release.sh`: production web server config and the
  release script used by the `/release` command.
- `mobile/ios/`: the native iPhone app (SwiftUI). It uses the same `/api` with
  bearer-token sessions; keep it separate from `client/` and `server/`.

The browser and API are separate trust zones. The client handles presentation,
navigation, forms, and local interaction state. The server owns authentication,
authorization, validation, business rules, money calculations, persistence,
rate limiting, and audit records.

## Mandatory server flow

Every protected API operation follows this path:

```text
React page/component
  -> client/src/lib/endpoints.ts
  -> POST /api/<resource>/<action>
  -> route
  -> controller using defineRoute()
  -> service
  -> repository interface
  -> Prisma repository
  -> SQL Server
```

Do not skip layers.

- Routes only map URLs to controllers.
- Controllers declare policy and delegate.
- Services contain business rules and compose use cases.
- Repository interfaces define persistence seams.
- `*.prisma.ts` files implement database access.
- DTOs are the only server response shapes exposed to the client.

OAuth protocol handlers are the reviewed exception to `defineRoute()`. They
handle provider redirects and token verification, then delegate account/session
decisions to `authService`.

## Non-negotiable rules

1. Import Prisma only in `repositories/*.prisma.ts`,
   `config/prisma.ts`, `repositories/rbac.repository.ts`,
   `services/audit.service.ts`, and `prisma/seed.ts`.
2. Scope every user-owned database operation by `userId` in the query. The one
   reviewed exception is read-only account sharing: viewer reads are scoped by
   the viewer's `userId` through an `AccountShare` row (see
   `repositories/share.prisma.ts` and SECURITY.md). Never add a write path to
   a shared account.
3. Store money as `Decimal(19,4)`; transport money as strings. Never use
   floating-point arithmetic for persisted money.
4. Parse every request body with Zod before it reaches a service.
5. Return DTOs, never Prisma entities or internal ownership fields.
6. Use the `entrasave_session` HttpOnly cookie on the website. Never expose
   JWTs to browser JavaScript or store them in local/session storage. The iOS
   app's bearer token (`/api/auth/mobile/*`) lives only in the iOS Keychain.
7. Keep RBAC database-backed. Do not put roles or permissions in JWT claims.
8. Never log or audit passwords, hashes, session tokens, OAuth tokens/codes,
   email addresses, raw request bodies, or money amounts.
9. Read environment variables only through `server/src/config/env.ts`.
10. The client must use `client/src/lib/api.ts` and
    `client/src/lib/endpoints.ts`; do not scatter ad-hoc `fetch` calls.
11. Preserve responsive behavior. Authenticated mobile pages include the fixed
    bottom navigation and safe-area padding; dialogs must remain usable at
    narrow widths and short viewport heights.
12. Preserve user changes in a dirty workspace. Do not reset or overwrite
    unrelated work.

## Current product surface

- Credential, Google, Facebook, and Apple authentication (Apple appears once its
  environment is configured).
- Self-service, immediate account deletion (Manage account).
- Versioned server sessions and profile management.
- Accounts with opening balances, archiving, and deletion.
- Per-account currencies with estimated conversion to the base currency
  (Frankfurter/ECB rates, cached server-side).
- Balance held in each currency (unconverted), shown on the dashboard's total
  balance and the Accounts page when more than one currency is held.
- Read-only account sharing: an owner shares one account with other users via
  single-use invite links (`/share#token`, up to 10 people per account);
  viewers see it on Accounts and a read-only page (`/shared/:shareId`), and
  their dashboard adds "With shared" figures. Viewers can never write.
- Income and expense transactions, and transfers (including cross-currency).
- Monthly starting-balance overrides.
- Transaction editing, deletion, category filtering, and monthly navigation.
- Ordered income/expense categories.
- Monthly category budgets and near/over-budget alerts.
- Base-currency preference (display currency for all-account totals and
  budgets) and light/dark/system theme.
- Personal password vault: client-side encryption unlocked by a 6-digit PIN,
  server-enforced wrong-PIN lockout, PIN change, auto-lock, and vault reset.
- Dashboard summaries for all time (the default), a year or a month, category
  summary, cash-flow trend (whole history, or the shown year), recent activity, and account balances.
- Responsive desktop and mobile navigation and dialogs.
- Budgets page (monthly performance by category).
- Calendar page: a month grid of each day's transactions and transfers, with a
  dialog showing the full detail of a selected day, plus calendar notes and
  monthly reminders that can be ticked off per occurrence (shown in the app
  only; no email or push notifications).
- Public landing page and privacy, terms, cookies, and data-deletion pages,
  prerendered at build time with per-page metadata, JSON-LD, sitemap,
  robots.txt, and llms.txt.

Do not document unimplemented features as if they exist.

## Where changes belong

| Change | Location |
|---|---|
| Request validation | `server/src/schemas/<feature>.schema.ts` |
| API response contract | `server/src/dto/<feature>.dto.ts` |
| Persistence interface | `server/src/repositories/<feature>.repository.ts` |
| Prisma query | `server/src/repositories/<feature>.prisma.ts` |
| Business rule/use case | `server/src/services/<feature>.service.ts` |
| Endpoint policy | `server/src/controllers/<feature>.controller.ts` |
| URL mapping | `server/src/routes/<feature>.routes.ts` |
| Client transport contract | `client/src/lib/types.ts` and `endpoints.ts` |
| Shared UI | `client/src/components/` |
| Route-level UI | `client/src/pages/` |
| Global responsive/theme CSS | `client/src/index.css` |
| Public page titles/descriptions, site URL, legal date | `client/src/lib/seo.ts` |
| New public (indexable) page | route in `App.tsx`, entry in `lib/seo.ts`, `deploy/nginx/entrasave.conf` needs no change |
| Legal text | `client/src/pages/{privacy,terms,cookies,data-deletion}.tsx`; bump `LEGAL_UPDATED` in `lib/seo.ts` |
| Production web server | `deploy/nginx/entrasave.conf` (then apply on the server, see docs/PRODUCTION.md) |
| Database change | `server/prisma/schema.prisma` plus a new migration |

Cross-feature server code may call another feature's public service and use its
DTOs. It must not reach into another feature's repository implementation.

## Database changes

- Create a new migration; never edit an applied migration.
- Review generated SQL, especially SQL Server cascade paths and filtered unique
  indexes for nullable OAuth provider IDs.
- Keep month values zero-based where the current API/schema uses zero-based
  months.
- Preserve soft-delete filters and ownership indexes.
- Update DTOs, schemas, repositories, client types, and documentation together.

## UI changes

- Reuse existing visual primitives and utility patterns.
- New UI uses the design tokens (`bg-card`, `text-ink`, `text-muted`,
  `border-line`, `money`, `down`, `warn`; see `client/tailwind.config.ts` and
  `client/src/index.css`). Each token has a light and a dark value; never add a
  raw hex colour. Shared primitives live in `client/src/components/ui.tsx`.
- Keep touch targets at least 44px where practical.
- Test both below and above the `sm` breakpoint.
- Avoid horizontal page overflow. Use `min-w-0`, truncation, or contained
  scrolling at the component that owns wide content.
- Fixed mobile UI must respect `env(safe-area-inset-bottom)`.
- Modal overlays render through a portal, lock body scrolling, close on Escape,
  and remain scrollable on small screens.
- Mutations refresh every affected summary/list after success.

## Completion checks

Run from the repository root:

```powershell
npm run typecheck
npm run lint
npm run build
```

For a database change, also run from `server/`:

```powershell
npx prisma validate
npx prisma generate
```

Report checks that were not run or did not pass. A change is not complete while
known type, build, migration, or security regressions remain.

## Releasing

Release only when the user asks, and only `origin/main`: use the `/release`
command (`.claude/skills/release/SKILL.md`), which wraps `scripts/release.sh`.
Do not edit files on the production server by hand; the release script refuses
to run over local edits. The server hosts other applications: touch only the
`entrasave` pm2 app and nginx site, and reload nginx rather than restarting it.
Keep legal pages, the landing FAQ and `client/public/llms.txt` factual when
features or data handling change.
