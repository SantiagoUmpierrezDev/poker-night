# Poker Night

[![CI](https://github.com/SantiagoUmpierrezDev/poker-night/actions/workflows/ci.yml/badge.svg)](https://github.com/SantiagoUmpierrezDev/poker-night/actions/workflows/ci.yml)

A mobile-first web app for running home poker cash games with friends.

During the night the host records buy-ins and refills. At the end they enter how much money each player leaves with, and the app works out **who pays whom with as few transfers as possible**. If what players leave with doesn't match what went in, the app flags it: the host can recount or settle anyway, splitting the difference evenly.

> Status: the backend is complete (groups, players, live game and close-out). The React frontend is on its way.

## Stack

- **Backend:** .NET 10, ASP.NET Core Web API with controllers, EF Core 10 + Npgsql
- **Database:** PostgreSQL 17 (Docker Compose)
- **Tests:** xUnit, with integration tests against a real Postgres via Testcontainers
- **API docs:** .NET's built-in OpenAPI + Scalar
- **CI:** GitHub Actions (build and tests on every push and PR)
- **Frontend (coming soon):** React + Vite, with dark mode and English/Spanish

## Running it

Requirements: [.NET 10 SDK](https://dotnet.microsoft.com/download) and Docker.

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

### Tests

```bash
cd backend
dotnet test
```

The integration tests start their own throwaway Postgres 17 container, so they need Docker running but never touch the development database.

## API

Every endpoint that changes a game returns the full state (`SessionResponse`), so the client can redraw from a single response. Errors are [ProblemDetails](https://www.rfc-editor.org/rfc/rfc9457): 400 when validation fails, 404 when something doesn't exist, 409 when the operation isn't valid in the current state.

| Method | Route | Description |
|---|---|---|
| POST | `/api/groups` | Create a group (default buy-in, max refills and currency) |
| GET | `/api/groups/{id}` | Get a group |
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

- **Fewer transfers.** Each player's net is `cash-out − buy-ins + adjustment`, and all nets sum to 0. A greedy two-pointer algorithm pairs the largest debtor with the largest creditor, which guarantees at most `n − 1` transfers. It isn't always optimal; see [Next steps](#next-steps).
- **The difference is split in whole cents.** When settling with a discrepancy, the split is computed in cents (`long`), not `decimal`, so the nets sum to *exactly* 0. The leftover cent never goes to the biggest winner.
- **Totals are computed, transfers are stored.** Totals are derived from the buy-ins, so they can never drift. Transfers are stored because they get marked as paid.
- **Nothing is deleted.** Undoing a refill sets `voided_at`, so the history stays. The initial buy-in can't be voided, and voiding twice is a no-op (it survives a double tap on "Undo").
- **Optimistic concurrency.** Every operation on a game updates its row, which uses Postgres's `xmin` system column as a version token. If two changes collide (say, a double tap on "Settle up"), one gets a 409 instead of duplicating transfers.
- **Money is validated at the boundary.** Amounts accept at most 2 decimals (`[Cents]`); otherwise Postgres would silently round them when storing into `numeric(12,2)`.
- **Case-insensitive names.** `display_name` is `citext` with a unique index per group, so "Ana" and "ana" collide in the database even when two requests arrive at once.
- **Sortable IDs.** IDs are v7 `Guid`s (`Guid.CreateVersion7()`), which sort by creation time without an extra column.

## Next steps

- [ ] Mobile-first React frontend, with dark mode (CSS variables) and i18n (`react-i18next`)
- [ ] Deployment
- [ ] Calculator v2: dynamic programming over bitmasks for the true optimum (the most subgroups that sum to 0), using the greedy within each subgroup and as a fallback for many players. A counterexample for the greedy: +7, +5, −5, −4, −3, where the optimum is 3 transfers and the greedy makes 4.
- [ ] PWA (optional)

## License

[MIT](LICENSE)
