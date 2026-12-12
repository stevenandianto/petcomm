# PetCommerce Web (Next.js)

Implements the web designs from slides 22–26.

## Run
```bash
cp .env.example .env.local
npm install
npm run dev      # http://localhost:3000
npm run build    # production build (verified passing)
```

## Routes
| Route | Slide | Notes |
|-------|-------|-------|
| `/` | 22 | Landing — hero, pet picker, how-it-works, CTA |
| `/signup` | 23 | 3-step stepper, password strength meter |
| `/signin` | 24 | Dark brand panel, social + passwordless |
| `/home` | 25 | Personalised home, category rail, product grid |
| `/products` | – | Filterable catalog (FR-2.1) |
| `/products/[id]` | 26 | Product detail, SSR/ISR for share previews |

## Structure
- `src/app/` — App Router pages
- `src/components/` — Logo, SiteHeader, ProductCard, ProductVisual
- `src/lib/types.ts` — shared types mirroring the backend
- `src/lib/api.ts` — REST client for the Go backend

## Design system
Tokens in `tailwind.config.ts` follow `design/design-system/README.md`: brand purple
`#7B3FE4` (50–900 scale), neutrals, mint and cream pastels, semantic colours, radius
xs–xl and the type scale. Font: Plus Jakarta Sans. Icons: `lucide-react`, 2px stroke.

## Wiring to the backend
Pages call `api.listProducts()` / `api.getProduct(id)` etc. The client sends credentials (httpOnly JWT cookie) and reads `NEXT_PUBLIC_API_URL`.
