# Poker Night

[![CI](https://github.com/SantiagoUmpierrezDev/poker-night/actions/workflows/ci.yml/badge.svg)](https://github.com/SantiagoUmpierrezDev/poker-night/actions/workflows/ci.yml)

A mobile-first web app for running home poker cash games with friends.

During the night the host records buy-ins and refills. At the end they enter how much money each player leaves with, and the app works out **who pays whom with as few transfers as possible**. If what players leave with doesn't match what went in, the app flags it: the host can recount or settle anyway, splitting the difference evenly.

> Status: live at [poker-night-flame.vercel.app](https://poker-night-flame.vercel.app), deployed from `main` on Vercel + Neon. It covers a full night (groups, players, live game, refills, cash-out and settling up), plus a group leaderboard, a shareable receipt image, renaming and sharing groups, dark mode and English/Spanish.

## Stack

- **Backend:** .NET 10, ASP.NET Core Web API with controllers, EF Core 10 + Npgsql
- **Database:** PostgreSQL 17 (Docker Compose)
- **Tests:** xUnit, with integration tests against a real Postgres via Testcontainers
- **API docs:** .NET's built-in OpenAPI + Scalar
- **Frontend:** React 19 + Vite + TypeScript, TanStack Query, React Router, react-i18next (English/Spanish), light and dark themes from CSS variables
- **Frontend tests:** Vitest + Testing Library; lint with oxlint
- **CI:** GitHub Actions (backend build and tests, frontend lint, tests and build, on every push and PR)

## Running it

Requirements: [.NET 10 SDK](https://dotnet.microsoft.com/download), [Node.js](https://nodejs.org) LTS and Docker.

```bash
# 1. Database
docker compose up -d db

# 2. Connection string (user secrets, kept out of the repo)
cd backend/src/PokerNight.Api
dotnet user-secrets set "ConnectionStrings:Default" "Host=localhost;Port=5432;Database=pokernight;Username=poker;Password=poker_dev"

# 3. Migrations (needs the tool: dotnet tool install --global dotnet-ef)
dotnet ef database update

# 4. API
dotnet run --launch-profile http
```

Interactive docs are at `http://localhost:5066/scalar` (Development only).

```bash
# 5. Frontend (in another terminal, from the repo root)
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The Vite dev server proxies `/api` to the API on port 5066, so start the API first. To try it on your phone, run `npm run dev -- --host` and open the LAN address it prints (sharing falls back to a message instead of the clipboard there, since plain `http` isn't a secure context).

### Tests

```bash
cd backend
dotnet test

cd ../frontend
npm test        # Vitest
npm run lint    # oxlint
```

The integration tests start their own throwaway Postgres 17 container, so they need Docker running but never touch the development database.

End-to-end tests (Playwright, mobile Chromium) drive the whole app (groups, a game with refills and late joins, cash-out, settling with and without a difference, two devices, sharing, theme and language) against the production Docker image and a throwaway database:

```bash
docker compose --profile e2e up -d --build --wait db-e2e app   # app on http://localhost:8080
cd frontend
npx playwright install chromium   # first time only
npm run e2e
cd ..
docker compose --profile e2e rm -sfv app db-e2e
```

Name the services in `up`, and don't use `down -v`: that would also delete the development database volume. `E2E_BASE_URL` points the suite at another deployment. CI runs all three suites on every push.

## Deploy

The root `Dockerfile` builds one image: the frontend is compiled into the API's `wwwroot`, so the app and `/api` share one origin. At startup the image applies migrations (`MIGRATE_ON_STARTUP=true`), listens on `PORT` (default 80) and trusts the proxy's `X-Forwarded-*` headers, since HTTPS ends at the host. The database comes from `ConnectionStrings__Default`, or from a `postgres://` URL in `DATABASE_URL_UNPOOLED` / `DATABASE_URL` (what Neon provides).

Free setup on Vercel (Container Runtime, in beta) with Neon:

1. Sign in to [vercel.com](https://vercel.com) with GitHub (Hobby plan) and import this repo. Vercel detects the root `Dockerfile`.
2. In the project, **Storage → Create → Neon**, free plan, and connect it to the project. This adds the database variables.
3. Deploy. Every push to `main` redeploys.
4. Keep previews off the real data: in the Neon connection settings, only connect **Production** (or give previews their own database branch).

The API rate-limits requests per client IP (300 `/api` requests per minute, 20 new groups per hour; `RateLimiting` in `appsettings.json`) and answers 429 beyond that. The limits are in memory per instance, so they are approximate.

**Backups.** `.github/workflows/backup.yml` runs weekly (and on demand from the Actions tab): it dumps the database with `pg_dump` and encrypts it with a passphrase before storing it as a 90-day artifact, because artifacts of a public repo can be downloaded by anyone. It needs two repository secrets: `DATABASE_URL`, set to Neon's **unpooled** URL (`DATABASE_URL_UNPOOLED` in Vercel), and `BACKUP_PASSPHRASE`, kept somewhere safe too, since without it the backups can't be opened. The restore steps are at the top of the workflow file.

To try the image locally:

```bash
docker build -t poker-night .
docker run --rm -p 8080:80 -e DATABASE_URL="postgresql://poker:poker_dev@host.docker.internal:5432/pokernight" poker-night
```

## API

Every endpoint that changes a game returns the full state (`SessionResponse`), so the client can redraw from a single response. Errors are [ProblemDetails](https://www.rfc-editor.org/rfc/rfc9457): 400 when validation fails, 404 when something doesn't exist, 409 when the operation isn't valid in the current state.

| Method | Route | Description |
|---|---|---|
| POST | `/api/groups` | Create a group (default buy-in, max refills and currency) |
| GET | `/api/groups/{id}` | Get a group |
| GET | `/api/groups/{groupId}/sessions` | List a group's games, newest first (status, bank total, player count) |
| POST / GET | `/api/groups/{groupId}/players` | Add or list players (names are unique, case-insensitive) |
| POST | `/api/groups/{groupId}/sessions` | Start a game (creates each player's initial buy-in) |
| GET | `/api/sessions/{id}` | Live state: players, buy-ins, totals and transfers |
| POST | `/api/sessions/{id}/players` | Add a late player |
| POST | `/api/sessions/{id}/players/{playerId}/refills` | Refill |
| POST | `/api/sessions/{id}/buy-ins/{buyInId}/void` | Undo a refill |
| PUT | `/api/sessions/{id}/cash-outs` | Enter how much each player leaves with |
| POST | `/api/sessions/{id}/settle` | Settle up (`acceptDiscrepancy` to accept a difference) |
| PUT | `/api/sessions/{id}/transfers/{transferId}/paid` | Mark or unmark a transfer as paid |
| POST | `/api/sessions/{id}/close` | Close the game |
| POST | `/api/sessions/{id}/reopen` | Reopen a settled game, if nothing has been paid |

A game's lifecycle: `Open` → `Settled` → `Closed`.

## Design decisions

- **Fewest transfers.** Each player's net is `cash-out − buy-ins + adjustment`, and all nets sum to 0. A zero-sum group of k players settles with k − 1 transfers, so the minimum is `n − (most disjoint zero-sum groups)`. A dynamic program over player subsets (bitmasks, O(2ⁿ·n)) finds that maximum, and each group is settled by pairing its largest debtor with its largest creditor. Above 18 players it falls back to that greedy pairing over everyone (still at most `n − 1` transfers). For +7, +5, −5, −4, −3 the greedy alone makes 4 transfers; the optimum is 3.
- **The difference is split in whole cents.** When settling with a discrepancy, the split is computed in cents (`long`), not `decimal`, so the nets sum to *exactly* 0. The leftover cent never goes to the biggest winner.
- **Totals are computed, transfers are stored.** Totals are derived from the buy-ins, so they can never drift. Transfers are stored because they get marked as paid.
- **Nothing is deleted.** Undoing a refill sets `voided_at`, so the history stays. The initial buy-in can't be voided, and voiding twice is a no-op (it survives a double tap on "Undo"). The one exception: a game still in progress that was created by mistake can be deleted (`DELETE /api/sessions/{id}`, hard delete with its buy-ins; settled games must be reopened first).
- **Optimistic concurrency.** Every operation on a game updates its row, which uses Postgres's `xmin` system column as a version token. If two changes collide (say, a double tap on "Settle up"), one gets a 409 instead of duplicating transfers.
- **Money is validated at the boundary.** Amounts accept at most 2 decimals (`[Cents]`); otherwise Postgres would silently round them when storing into `numeric(12,2)`.
- **Case-insensitive names.** `display_name` is `citext` with a unique index per group, so "Ana" and "ana" collide in the database even when two requests arrive at once.
- **Sortable IDs.** IDs are v7 `Guid`s (`Guid.CreateVersion7()`), which sort by creation time without an extra column.
- **No accounts; the link is the key.** "My groups" lives in the browser's `localStorage`, and anyone with a game's link can update it, so the host can share it with the table.
- **The client redraws from the server.** Every mutation response replaces the cached game, the live game polls every 5 s while open, and a 409 refetches and shows a translated message. Errors are translated per action and status instead of showing the backend's English text.
- **Look: paper and red.** Light theme by default (paper `#F1F0EC`, ink `#141414`), dark theme from the toggle. The chip red `#D7263D` marks the main action, the refills and the debts; winners are green. The pot sits in a dark block with a large light amount. Amounts use Big Shoulders Display and text uses Public Sans (Google Fonts, free). The logo and favicon are a red poker chip with a spade (`Logo.tsx`, `public/favicon.svg`). Refills show as stacked chips, and the newest one drops in unless the device asks for reduced motion.
- **Money input in both locales.** The cash-out difference is computed in integer cents, and amounts accept `1.500` / `1,500` as thousands and `100,50` / `100.50` as decimals.

## Next steps

- [x] Mobile-first React frontend, with dark mode (CSS variables) and i18n (`react-i18next`)
- [x] Deployment on Vercel + Neon (free tiers), see [Deploy](#deploy)
- [x] Calculator v2: exact minimum number of transfers.
- [x] Group leaderboard, deleting an open game, and a shareable receipt image of each settled game

## License

[MIT](LICENSE)
