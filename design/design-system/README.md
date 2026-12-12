# PetCommerce design system

A cute, fresh pet-care app for Indonesian pet parents. **Shopping (Marketplace) comes first**: product cards, prices and checkout lead, and Grooming, Hotel and Vet booking plus the Pet Passport reuse the same parts. This system covers **one mobile app design for iOS and Android** and the partner web dashboard (pet shops and clinics).

> **Source of truth:** the Claude Doc *PetCommerce design system foundations* (confirmed 13 Dec 2026). This README follows it and the PRD v2.1 (Notion, updated 13 Dec 2026).
>
> **Not updated yet:** `tokens.json`, `design-system.json` and the React bundle in `components/` still carry the older violet system (`#5B4BB7`, Bricolage Grotesque). Treat the values in this README as correct until they are regenerated.

## Who we design for

- **Pet parents, 24–40, Jabodetabek** with 1–5 dogs or cats they treat as family. Busy and phone-first; they want to restock food fast and see vaccine status clearly.
- **Partners**: independent pet shops, groomers and clinics moving off paper books and WhatsApp. They work on a laptop or tablet at the counter.

## Principles

1. **Shop first, services alongside.** Home and the Shop tab lead with products, prices and the cart. Grooming, Hotel, Vet and Pet Passport use the same cards and buttons, so the app feels like one product.
2. **Trust in every price.** Prices are always shown in full, discounts are clear, and statuses always pair a colour with a text label.
3. **Cute, not childish.** Soft radii, a fresh purple with pastel mint and cream, friendly copy. No cartoon mascots in the product UI.
4. **One saturated colour.** `brand/500` purple carries the primary action on every screen, so people always know what to tap.
5. **Accessible by default.** Text meets WCAG 2.2 AA (4.5:1 body, 3:1 large text and icons). Use only the checked pairs below.

## Content fundamentals

- **Language:** UI copy is in Bahasa Indonesia first, casual and polite; address the user as *kamu*. Indonesian runs 20–30% longer than English, so buttons and tabs need room.
- **Voice:** short, clear and reassuring. Say what happened and what to do next.
  - ✅ "Vaksin Mochi aktif sampai 12 Mar 2027."
  - ✅ "Masuk keranjang."
  - ❌ "Yay!! Berhasil banget 🎉🎉"
- **Prices:** `Rp125.000` (dot for thousands, no decimals). The struck-through old price sits next to the sale price in `caption`, `neutral/600`.
- **Numbers:** tabular figures for prices, quantities and countdown timers. Dates as `12 Mar 2027`, times as `14.00`.
- **Booking states** always use these labels: *Menunggu pembayaran → Check-in → Sedang dirawat → Siap dijemput → Selesai*.
- **Sentence case everywhere:** buttons, badges, titles. Never all caps.
- **A button says what happens,** and the result uses the same verb: *Tambah ke keranjang* produces "Masuk keranjang".

## Colour

Brand purple `brand/500` **#7B3FE4** is the primary button, active tab and link colour. White text on it passes 5.7:1.

### Brand purple

| Token | Hex | Use |
| --- | --- | --- |
| `brand/50` | `#F4EEFF` | Tinted backgrounds, selected chip fill |
| `brand/100` | `#E8DCFF` | Hover and pressed fill, badges |
| `brand/200` | `#D3BEFF` | Dividers on tinted areas, progress track |
| `brand/300` | `#B9A0F0` | Decorative only, never text |
| `brand/400` | `#9A6EEB` | Icons on dark purple, focus ring |
| `brand/500` | `#7B3FE4` | Primary button, active tab, links on white |
| `brand/600` | `#6A2FD0` | Pressed primary button, purple text on `brand/50` |
| `brand/700` | `#5A24B3` | Purple headings, text on `brand/100` |
| `brand/800` | `#441A88` | Dark promo banners |
| `brand/900` | `#2D115C` | Shadow colour; dark mode surface (later) |

### Pastel support

| Token | Hex | Use |
| --- | --- | --- |
| `mint/50` | `#E3F6EA` | Service cards, "in stock" and vaccine-done backgrounds |
| `mint/300` | `#9EDDB8` | Illustration only |
| `mint/700` | `#1E6B45` | Text and icons on `mint/50` |
| `cream/50` | `#FFF5E1` | Promo and voucher backgrounds, Pet Passport card |
| `cream/300` | `#FFD98F` | Illustration, star rating fill |
| `cream/700` | `#7A4E0E` | Text and icons on `cream/50` |

### Neutrals (slight purple tint)

| Token | Hex | Use |
| --- | --- | --- |
| `neutral/0` | `#FFFFFF` | Cards, sheets, inputs |
| `neutral/25` | `#FAF8FC` | App background |
| `neutral/100` | `#EFEDF3` | Skeletons, disabled fill |
| `neutral/200` | `#D9D4E2` | Borders, dividers |
| `neutral/400` | `#8E879E` | Placeholders and disabled icons only |
| `neutral/600` | `#6E6880` | Secondary text, captions |
| `neutral/700` | `#4B4559` | Body text on long pages |
| `neutral/900` | `#1E1A2B` | Titles, prices, primary text |

### Semantic

| Token | Hex | Use |
| --- | --- | --- |
| `success` | `#1B7A47` | Order placed, payment success, in stock |
| `warning` | `#9A5B00` | Low stock, booking pending, vaccine due soon |
| `error` | `#C62F2F` | Form errors, out of stock, payment failed |
| `info` | `#2563C9` | Tracking updates, tips |
| `sale` | `#C62F2F` | Discount percentage and sale price (shares error red) |

### Checked text pairs

Use only these pairs for text (WCAG 2.2 contrast):

| Text | Surface | Ratio |
| --- | --- | --- |
| `neutral/900` | `neutral/0`, `neutral/25`, `brand/50` | 15.0–17.0:1 |
| `neutral/700` | `neutral/0` | 9.2:1 |
| `neutral/600` | `neutral/25` | 5.0:1 |
| white | `brand/500` / `brand/600` | 5.7:1 / 7.2:1 |
| `brand/500` | `neutral/0` | 5.7:1 |
| `brand/600` | `brand/50` | 6.3:1 |
| `brand/700` | `brand/100` | 6.9:1 |
| `mint/700` | `mint/50` | 5.7:1 |
| `cream/700`, `warning` | `cream/50` | 6.6:1, 5.0:1 |
| white | `success`, `error` | 5.4:1, 5.5:1 |
| `error`, `info` | `neutral/0` | 5.5:1, 5.7:1 |

Never put text in `brand/300` or `neutral/200` on white.

## Typography

One typeface: **Plus Jakarta Sans** (Google Fonts), weights 400, 500, 600 and 700.

`family=Plus+Jakarta+Sans:wght@400;500;600;700`

| Token | Size / line height | Weight | Use |
| --- | --- | --- | --- |
| `display` | 28 / 36 | 700 | Home greeting, empty states |
| `title/lg` | 24 / 32 | 700 | Screen titles |
| `title/md` | 20 / 28 | 600 | Section headers |
| `title/sm` | 17 / 24 | 600 | Card and sheet titles |
| `body/lg` | 16 / 24 | 400 | Product descriptions |
| `body/md` | 14 / 20 | 400 | Default body, list rows |
| `label/md` | 14 / 20 | 600 | Buttons, tabs, chips |
| `caption` | 12 / 16 | 500 | Ratings, distance, timestamps |
| `micro` | 10 / 14 | 600 | Badges and tab-bar labels only |
| `price/lg` | 20 / 28 | 700 | Product detail price, cart total |
| `price/md` | 15 / 20 | 700 | Price on product cards |

Layouts must hold at 130% system text size; let titles wrap to two lines rather than shrink.

## Space, layout, radius, elevation

- **Spacing** on a 4 dp base: `space/1` 4, `space/2` 8, `space/3` 12, `space/4` 16, `space/5` 20, `space/6` 24, `space/8` 32, `space/10` 40.
- **Layout:** reference screen 360 × 800 dp, checked up to 430 dp. 16 dp side margins. Product grid is 2 columns with a 12 dp gap (158 dp cards at 360 dp). Carousels let the last card peek past the edge. Touch targets at least 44 × 44 dp. Tab bar and sticky buy bar sit above the safe areas.
- **Radius:** `xs` 4 (badges), `sm` 8 (inputs, stepper), `md` 12 (product and service cards), `lg` 16 (banners, Pet Passport card), `xl` 24 (bottom sheet top corners), `full` (buttons, chips, search bar, avatars).
- **Elevation** (shadow colour `#2D115C`): `0` none with a `neutral/200` border; `1` 0 2 8 at 8% (cards on `neutral/25`); `2` 0 4 16 at 12% (tab bar, sticky buy bar); `3` 0 8 24 at 16% (sheets, dialogs, toasts). A card has a shadow or a border, never both. Scrim: `neutral/900` at 40%.

## Navigation

Bottom tab bar with four tabs: **Home, Services, Shop, Passport** (Indonesian labels to confirm, for example *Beranda, Layanan, Belanja, Paspor*). 64 dp tall, Lucide icon 24 dp over a `micro` label, active `brand/500`, inactive `neutral/600`, `elevation/2`.

## Core components

| Group | Components |
| --- | --- |
| Navigation | Bottom tab bar, top app bar (56 dp), search bar (44 dp, `radius/full`), segmented tabs |
| Actions | Primary button (48 dp, `brand/500`), secondary button (1.5 dp `brand/500` border), text button, icon button with count badge, floating cart bar |
| Inputs | Text field (48 dp, `radius/sm`), chip / filter (selected `brand/50` + `brand/600` text), quantity stepper, date and time slot picker |
| Commerce and services | Product card, service card (`mint/50`), category tile (64 dp circle), promo banner (16:7), Pet Passport card (`cream/50`) |
| Feedback | Badge / pill, toast, bottom sheet, empty state, skeleton loader |

Only one primary button per screen.

## Icons, photos and illustration

- **Lucide icons:** 2 px stroke, never filled, never mixed with another set. 24 dp in tab and app bars, 20 dp in buttons and fields, 16 dp next to captions. Suggested set: home, scissors (Grooming), bed (Hotel), stethoscope (Vet), shopping-bag (Shop), paw-print (Passport), syringe, shopping-cart, heart, search, map-pin, star, calendar. Every icon that acts alone needs an Indonesian label.
- **Photos (Unsplash, prototype only):** pets, groomers, vets, hotels and shops, on service cards, banners and Pet Passport avatars. Bright and natural. Record each photo link so it can be swapped for real partner photos before launch.
- **Illustrated packaging:** every Marketplace product image, because the product brands are fictional. Flat vector, 2 px `neutral/900` outlines, 1:1 frame on a pastel background. Colour by category: **food in cream, health in mint, toys and accessories in purple.** Never mix photos and packaging in one grid.

## Pet Passport

The Pet Passport is the one place with extra warmth: the pet parent's own photo of their pet in a circle, its name, breed and age, and a vaccine status row with a `success` or `warning` pill. Copy may talk about the pet by name ("Mochi kangen mandi"), but sentence case and the content rules above still apply, and every status keeps a text label and a next step.

## Open items

- Indonesian tab-bar labels
- Regenerate `tokens.json`, `design-system.json` and the React bundle from this README
- Logo (until then, the wordmark **PetCommerce** in Plus Jakarta Sans 700, `brand/500` or `neutral/900`)
- Dark theme
- Partner dashboard components: calendar, queue table, customer list
