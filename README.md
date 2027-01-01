# EntraSave

EntraSave is a responsive personal-finance application built with a React/Vite
client, a Node/Express API, Prisma, and SQL Server.

Project guidance:

- [AGENTS.md](AGENTS.md)
- [CODING_STANDARDS.md](CODING_STANDARDS.md)
- [SECURITY.md](SECURITY.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/PRODUCTION.md](docs/PRODUCTION.md) — how entrasave.com is hosted, released and rolled back
- [docs/WINDOWS_SERVER_SETUP.md](docs/WINDOWS_SERVER_SETUP.md) — alternative install on Windows Server (IIS + SQL Server)

## Features

- Credential, Google, and Facebook sign-in
- Account creation, editing, opening balances, archiving, and deletion
- Per-account currencies, with all-account totals converted to your base
  currency at estimated exchange rates
- Income and expense transactions, and transfers between accounts (including
  across currencies)
- Transaction editing, deletion, monthly navigation, and category filtering
- Manual monthly starting balances
- Ordered categories and monthly category budgets
- Budgets page with near/over-budget alerts
- Calendar of each day's activity, with the full detail of a day on click, and
  notes or monthly reminders on any day
- Dashboard summaries for all time, a year or a month, budget watch, category
  breakdown, cash-flow trend, recent activity, and account balances
- Profile, currency, and theme preferences
- Personal password vault, encrypted in the browser and unlocked with a 6-digit PIN
- Responsive desktop and mobile navigation and dialogs
- Public landing page and Privacy, Terms, Cookie and Data deletion pages,
  prerendered to static HTML with search, social and structured-data metadata

## Structure

```text
client/    React 19, React Router, Vite, Tailwind CSS
server/    Express, Zod, Prisma, SQL Server
docs/      Architecture and operations documentation
deploy/    Production nginx configuration
scripts/   Production release script
```

The API is the trust boundary. The client never receives the session JWT and
does not make authorization decisions.

## Requirements

- Node.js 20.11 or newer
- SQL Server reachable through `DATABASE_URL`
- A configured `server/.env` based on `server/.env.example`

## Install and run

From the repository root:

```powershell
npm run install:all
npm run prisma:generate --prefix server
npm run dev
```

Default development addresses:

- Client: http://localhost:5173
- API: http://localhost:4001
- Health: http://localhost:4001/health

The Vite development server proxies `/api` to the Express server.

For a new database:

```powershell
npm run prisma:deploy --prefix server
npm run db:seed --prefix server
```

To apply new migrations to an existing database and regenerate the Prisma
client, stop `npm run dev` (it locks the Prisma engine on Windows) and run:

```powershell
npm run migrate
```

## Verification

```powershell
npm run typecheck
npm run lint
npm run build
```

`npm run build` also prerenders the public pages and writes `sitemap.xml` into
`client/dist`.

## Releasing

Production is released from `origin/main`. In Claude Code, type `/release`;
otherwise run `ssh bbrrelay 'bash -s' < scripts/release.sh`. See
[docs/PRODUCTION.md](docs/PRODUCTION.md) for what it does and how to roll back.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for request flow, domain
boundaries, and deployment constraints.
