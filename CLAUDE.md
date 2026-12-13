# Poker Night

Mobile-first web app for home poker cash games: groups, live buy-ins and refills, cash-out, settling with the fewest transfers. Users are a host and friends on phones at the table, mostly in Spanish (Uruguay, UYU).

Live: https://poker-night-flame.vercel.app (Vercel Container Runtime + Neon Postgres, free tiers). The GitHub repo is **public**.

## Layout

- `backend/` .NET 10 API + EF Core + Postgres (`backend/PokerNight.slnx`). Settlement logic in `Settlement/`.
- `frontend/` React 19 + Vite + TS, TanStack Query, react-router, react-i18next (EN/ES). Unit tests in `src/`, Playwright in `e2e/`.
- `Dockerfile` (root): one image, the API serves the built frontend from `wwwroot`.

## Commands

- Dev DB: `docker compose up -d db` (Postgres 17 on 5432, volume `pgdata`).
- API: `cd backend/src/PokerNight.Api && dotnet run --launch-profile http` (port 5066).
- Frontend: `cd frontend && npm run dev` (5173, proxies `/api` to 5066).
- Backend tests: `dotnet test backend/PokerNight.slnx -c Release` (needs Docker; Release because a running API locks Debug).
- Frontend: `npm run lint` (0 warnings), `npm test`, `npm run build`.
- E2E: `docker compose --profile e2e up -d --build --wait db-e2e app`, then `npm run e2e` in `frontend/`, then `docker compose --profile e2e rm -sfv app db-e2e`.

## Never

- `docker compose down -v` or anything that removes the `pgdata` volume (dev data).
- Upload or print an unencrypted database dump (public repo: artifacts are public).
- Commit secrets; the DB URL lives in user-secrets locally and in Vercel/GitHub secrets.
- Shell commands that read stdin (bare `cat`, `read`) inside agents: they hang.

## Conventions

- Money: integer cents for any arithmetic; amounts validated to 2 decimals at the API boundary.
- API errors are ProblemDetails; the frontend translates them per action and status (`errors.<action>.<status>`). Every new UI string goes in both `en.json` and `es.json` (a test checks).
- Mutations return the full `SessionResponse`; the client replaces its cache with it.
- UI: "Papel y rojo" tokens in `src/styles/theme.css`; amounts in Big Shoulders Display, text in Public Sans. No all-caps labels, no middle-dot meta strings.
- Spanish copy is neutral rioplatense ("Esperá", "probá").
- Conventional Commits; push to `main` deploys to production.
