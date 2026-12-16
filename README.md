# PetCommerce Launchpad (MVP)

A pet-supplies marketplace with a personalised, vet-curated catalog. This monorepo
implements the PetCommerce PRD across four codebases:

| Path             | Stack                                              | Status |
|------------------|----------------------------------------------------|--------|
| `backend/`       | Go 1.22 · Gin · GORM · PostgreSQL · Redis          | **Working — 26 routes, compiles clean, 88 tests** |
| `web/`           | Next.js 14 (App Router, TypeScript, Tailwind)      | **Working — full buy flow + admin panel, 34 tests** |
| `mobile-android/`| Kotlin · Jetpack Compose                           | ⚠️ 13 screens written, **never compiled** — see below |
| `mobile-ios/`    | Swift · SwiftUI                                    | ⚠️ 13 screens written, **never compiled** — see below |

> **The mobile caveat is load-bearing.** Both apps were written on a machine with no
> Android SDK, no Gradle and no Xcode, so no line of mobile code has been through a
> compiler. The `Android`, `iOS core` and `iOS app` jobs in
> [CI](.github/workflows/ci.yml) exist precisely so the next push is that first
> verification. Expect compile fixes on the first iteration. `docs/TASK-BREAKDOWN.md` §9
> has the detail.
>
> Web and backend carry no such caveat: both are verified by CI, including a concurrent-
> checkout stock-safety test that runs against a real PostgreSQL.

## Architecture

Decoupled, per the PRD: a Next.js frontend (SSR/ISR for the public catalog so
shared product links get proper previews) talks to a Golang REST API, which owns
business logic, auth, and the PostgreSQL database.

Stock safety under concurrent checkout comes from `SELECT … FOR UPDATE` inside a single
PostgreSQL transaction — **not** a distributed lock. Redis backs the auth rate limiter and
nothing else; the hot-product cache and session store this README used to claim do not
exist.

```
web (Next.js)     ┐
android (Compose) ├──HTTPS/JSON──▶  backend (Go/Gin)  ──▶  PostgreSQL (row locks)
ios (SwiftUI)     ┘                      │   │
                                         │   └──▶ Redis (auth rate limiting)
                                         └──▶ Midtrans Snap (payments)
                                              local estimator (shipping — see below)
```

Two integrations are not real yet: **shipping** is a local weight-and-zone estimator with
no outbound HTTP (`RAJAONGKIR_KEY` is never read), and **payments** are wired to Midtrans
Snap but have only ever been tested against a stub gateway — there is no sandbox account.
Authentication is native clients' `X-Auth-Token` header plus a browser httpOnly cookie,
both carrying the same 7-day HS256 JWT.

## Quick start

### Backend + Postgres + Redis (Docker)
```bash
docker compose up --build
# API on http://localhost:8080  (health: GET /health)
```

### Backend (local Go)
```bash
cd backend
cp .env.example .env          # edit secrets
go mod tidy
go run ./cmd/api
```

### Online test server (Railway or Render)
The root `Dockerfile` runs the API and the web app in one container: the site,
the admin panel (`/admin`) and the API (`/api/v1`) share one URL. CI builds and
boots it.

- **Railway** (free plan, no card): New Project > Deploy from GitHub repo >
  petcomm. Add a PostgreSQL database to the project. On the petcomm service set
  `DATABASE_URL` to `${{Postgres.DATABASE_URL}}`, plus `ADMIN_EMAIL` and
  `ADMIN_PASSWORD`, and `PORT` to `10000`. Then Settings > Networking > Generate
  Domain, port `10000`.
- **Render** (asks for a card): New > Blueprint > petcomm, using `render.yaml`.

An Android debug APK pointed at the Railway server is published on the
`test-apk` pre-release (GitHub > Releases) after each change to the app. Run the
"Android test APK" workflow by hand to build one for another server URL.
Each test APK is signed with the repo's debug key (`mobile-android/app/debug.keystore`),
so a newer one installs over the last without uninstalling.

### Web
```bash
cd web
cp .env.example .env.local    # points at http://localhost:8080/api/v1
npm install
npm run dev                   # http://localhost:3000
```
The web app reads the catalog from the backend through `src/lib/api.ts`, so start
the backend first (see above) or pages show their empty and error states.

### Mobile
See `mobile-android/README.md` and `mobile-ios/README.md`.

## Screen ↔ slide mapping
- Web (slides 22–26): landing `/`, sign up `/signup`, sign in `/signin`,
  personalised home `/home`, product list `/products`, product detail `/products/[id]`.
- Mobile (slides 27–39): welcome → sign in → sign up → meet your pet → pet profile
  → home → browse → product → cart → checkout → payment → order confirmed → tracking.

## API surface (PRD §4B)
| Method | Path | Auth |
|--------|------|------|
| POST | `/api/v1/auth/register` | – |
| POST | `/api/v1/auth/login` | – |
| GET  | `/api/v1/products` (filter `petCategory`,`category`,`q`) | – |
| GET  | `/api/v1/products/:id` | – |
| POST | `/api/v1/pets` | ✓ |
| GET  | `/api/v1/pets` | ✓ |
| POST | `/api/v1/orders/checkout` | ✓ |
| GET  | `/api/v1/orders` | ✓ |
| POST | `/api/v1/payments/webhook` | token |
| POST/PUT/DELETE | `/api/v1/admin/products[...]` | ✓ (add role gate) |
| GET  | `/api/v1/admin/orders/paid` | ✓ |
| PUT  | `/api/v1/admin/orders/:id/ship` | ✓ |

## Pushing this to GitHub

This project targets `https://github.com/stevenandianto/petcomm`.

```bash
cd petcomm
git init
git add .
git commit -m "PetCommerce Launchpad MVP: web (Next.js), backend (Go), mobile scaffolds"
git branch -M main
git remote add origin https://github.com/stevenandianto/petcomm.git
git push -u origin main
```
If the repo already has commits, either `git pull --rebase origin main` first, or
push to a branch and open a PR:
```bash
git checkout -b feat/mvp-foundation
git push -u origin feat/mvp-foundation
```

## What's left (honest status)
- Backend is written to compile against Go 1.22 but was **not** compiled in the
  authoring environment (no Go toolchain). Run `go mod tidy && go build ./...`
  and expect minor fixups.
- Mobile apps have theme + data + API layers and the Welcome screen; the remaining
  slides (28–39) are stubbed with `TODO`s and a navigation map.
- Payment signature verification, address book, and the admin UI are stubbed/marked
  `TODO(production)`.
