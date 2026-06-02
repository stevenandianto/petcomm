# PetCommerce Launchpad (MVP)

A pet-supplies marketplace with a personalised, vet-curated catalog. This monorepo
implements the PetCommerce PRD across four codebases:

| Path             | Stack                                              | Status |
|------------------|----------------------------------------------------|--------|
| `web/`           | Next.js 14 (App Router, TypeScript, Tailwind)      | **Built — screens for slides 22–26** |
| `backend/`       | Go 1.22 · Gin · GORM · PostgreSQL · Redis          | **Built — full API, unverified compile** |
| `mobile-android/`| Kotlin · Jetpack Compose                           | Scaffold — theme, models, API, Welcome screen |
| `mobile-ios/`    | Swift · SwiftUI                                    | Scaffold — theme, models, API, Welcome screen |

## Architecture

Decoupled, per the PRD: a Next.js frontend (SSR/ISR for the public catalog so
shared product links get proper previews) talks to a Golang REST API, which owns
business logic, auth, and the PostgreSQL database. Redis backs sessions, hot-product
caching, and the distributed lock used to keep stock safe under concurrent checkout.

```
web (Next.js)  ┐
android (Compose) ├──HTTPS/JSON──▶  backend (Go/Gin)  ──▶  PostgreSQL
ios (SwiftUI)  ┘                         │   │
                                         │   └──▶ Redis (sessions, cache, locks)
                                         └──▶ Midtrans/Xendit (payments)
                                              RajaOngkir/Biteship (shipping)
```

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

### Web
```bash
cd web
cp .env.example .env.local    # points at http://localhost:8080/api/v1
npm install
npm run dev                   # http://localhost:3000
```
The web app ships with mock catalog data, so it runs and renders every screen
**without** the backend. Swap `src/lib/mock-data.ts` usage for `src/lib/api.ts`
calls once the API is up.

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
