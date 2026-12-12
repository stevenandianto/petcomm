# PetCommerce

A soft, trustworthy pet-care companion for Indonesian pet parents: you can book grooming, daycare and vet visits, keep a digital Pet Passport, and restock food in one place. This system covers the consumer PWA and the partner web dashboard (pet shops and clinics).

> **Status: first draft.** This system is built from the PetCommerce PRD (Draft v2.0). The PRD sets out product, audience and modules, but it has no brand colours, logo or typeface. Every visual value here is a starting proposal to review, not an existing brand.

## Who we design for

- **Pet parents, 24–40, Jabodetabek** with 1–5 dogs or cats they treat as family. They are busy and phone-first, and they care most about cleanliness and clear vaccine status.
- **Partners**: independent pet shops, groomers and clinics moving off paper books and WhatsApp. They work on a laptop or tablet at the counter.

## Principles

1. **Trust before excitement.** Health data and payments come first, so the layout stays calm, statuses are always explicit, and prices are always shown in full. Nothing hidden.
2. **Service first, shop second.** Booking and the Pet Passport lead. The Marketplace shows up as a helpful cross-sell ("Ambil Sekalian Grooming") and is never a flash-sale shout.
3. **Status at a glance.** Every pet, booking and vaccine carries one clear status colour and a text label.
4. **Friendly, not childish.** Soft radii, a calm pastel palette and deep plum-ink text. No cartoon mascots inside the product UI. Character lives only in the Pet Passport, through the pet's own photo and mood (see *Pet Passport character*).
5. **Emotion lives in the Pet Passport.** That is where the pet parent's bond with their anabul shows, and where we set ourselves apart. Everywhere else (booking, payment, marketplace, partner dashboard) stays calm.

## Content fundamentals

- **Language:** UI copy is in Bahasa Indonesia, casual and polite. Address the user as *kamu*. Words that pet parents already use are fine: *anabul*, *grooming*, *pet hotel*, *daycare*.
- **Voice:** short, clear and reassuring. Say what happened and what to do next.
  - ✅ "Vaksin Mochi aktif sampai 12 Mar 2027."
  - ✅ "Slot 14.00 sudah dikunci. Bayar dalam 15 menit."
  - ❌ "Yay!! Booking kamu berhasil banget 🎉🎉"
- **Numbers:** Rupiah as `Rp 150.000` (dot thousands, no decimals). Dates as `12 Mar 2027`. Times as `14.00` (24-hour, dot).
- **Booking states** always use these exact labels: *Menunggu pembayaran → Check-in → Sedang dirawat → Siap dijemput → Selesai*.
- **Sentence case everywhere:** buttons, badges, titles (*Booking sekarang*, *Siap dijemput*). Never all caps, and no eyebrow labels above headings.
- **One fact per line.** Don't chain meta with dots ("1,2 km · 4,8 · Kemang"). Put the most useful fact in the line and move the rest to its own element, or join two facts with a comma.
- **A button says what happens,** and the result uses the same verb: *Tambah ke keranjang* produces "Masuk keranjang".

## Pet Passport character

The Pet Passport is the pet's own room: a photo of *your* pet, uploaded by you, with a mood that follows its real care. This is the only place in the product where character and warmth are allowed.

- **Scope:** Pet Passport screens and the Pet Passport card only. Booking, payment, prices, order and booking status, the marketplace and the partner dashboard never show the pet's moods or playful copy.
- **Photo:** the pet parent's own photo of their pet, in a circle (`radius-pill`). No photo yet: a paw icon in `brand` on `brand-soft`. We tried a drawn, customizable avatar first and dropped it in December 2026: it looked crude, and a real photo is more personal. Revisit illustrated or 3D avatars only with a proper illustration set.
- **Mood ring:** a ring around the photo in the mood's colour, with the mood's label right under it: *Lagi happy* (`success`), *Lagi merayakan* (`brand`), *Butuh perhatian* (`warning`), *Kurang sehat* (`danger`).
- **Mood comes from real data only:** vaccine status, last grooming, food running out, vet visits, birthday and adoption day. No virtual hunger, no decay timers, no guilt. If everything is in order the pet is happy.
- **Every mood has a label and a next step,** using the status mapping below: *Vaksin Mochi kedaluwarsa* (`danger`) leads to *Booking vet*; *Mochi kangen mandi* (`warning`) leads to *Booking grooming*; *Pakan Mochi tinggal 3 hari* (`warning`) leads to *Restock*. The ring colour is never the only cue.
- **Copy:** may be warmer and talk about the pet by name, in the third person ("Mochi kangen mandi", "Mochi ulang tahun ke-3 hari ini"). Sentence case and the rest of Content fundamentals still apply: no all caps, no exclamation chains, no emoji.

## Visual foundations

### Colour

| Role | Token | Use |
| --- | --- | --- |
| Ground | `surface-100` | Soft off-white page background |
| Cards | `surface-0` + `border` | White cards with a hairline border or `shadow-card` |
| Text | `ink`, `ink-muted` | Deep plum-ink primary and secondary text |
| Action | `brand` (violet) | Primary buttons, active tab, links, focus ring, hero headers |
| Selected | `brand-soft` (lavender) | Selected chips, slots and cards, Pet Passport card |
| Marketplace | `accent` (peach) | Restock card, pickup badge, cart count. Ink text only |
| Pastel tiles | `pastel-mint`, `pastel-butter`, `pastel-sky` | Category tiles, promos, info surfaces. Ink text |

**The pastel rule:** pastels are grounds, never text or the only cue. Text on any pastel is `ink`. The one saturated colour, `brand` violet, carries every primary action, so the user always knows what to tap. Give each pastel one job on a screen (one per category tile, the peach restock card) and never use a pastel as pure decoration.

**Why violet:** in December 2026 we showed pet parents the same home screen in three palettes (A violet, B pastel green, C pastel cream) with neutral product packaging so no version got an unfair match. They picked violet for looking cute and fresh. It also keeps us apart from the green of Indonesia's big super-apps and the beige of generic pet brands. Don't swap the brand hue without running a test like that again.

**Status mapping** (always colour + label, never colour alone):

| Meaning | Token | Example label |
| --- | --- | --- |
| Valid / ready | `success` | Vaksin aktif, Siap dijemput |
| Due soon / pending | `warning` | Jatuh tempo 7 hari, Sisa 6 |
| Expired / failed | `danger` | Kedaluwarsa, Pembayaran gagal |
| In progress | `brand` | Sedang dirawat |

Use only one `brand` button per screen. `accent` (peach) never carries white or `ink-muted` text.

### Type

Two families, each with one job:

- **Bricolage Grotesque** (`--font-display`) for `display` and `title` only. Its ink traps and slightly wonky widths give headlines warmth without going cartoonish. Set it big and tight (−1px at 36px). It's the voice of the brand.
- **Plus Jakarta Sans** (`--font-sans`) for everything else. It's quiet, legible at 12–15px, and named after the city we launch in.

Load both from Google Fonts: `family=Bricolage+Grotesque:opsz,wght@12..96,600..800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800`. Seven styles: `display`, `title`, `heading`, `body`, `body-strong`, `caption`, `label`. Body text never goes below 15px on mobile, and line length stays under 80 characters.

### Space & shape

- The 4px base runs through `space-1`, `space-2`, `space-4`, `space-6` and `space-8`. Mobile screens get `space-4` side margins.
- Cards use `radius-lg`, buttons use `radius-md`, inputs and slots use `radius-sm`, and chips, badges and pet avatars use `radius-pill`.
- **Cards are flat:** a white fill and a `border` hairline. `shadow-card` is reserved for things that float above the page (tab bar, sheets, cart bar, toasts), so a shadow always means "this sits on top".
- Tap targets are at least 44px tall.

## Iconography

No icon set has been chosen yet. Use one rounded line set with a 2px stroke throughout and draw icons in `ink` or `brand`. The four modules each get a fixed icon: Home, Services, Marketplace and Pet Passport. Emoji are fine in the PRD, but they don't go in the product UI.

## Logo

There is no logo yet. Until one exists, write the wordmark as **PetCommerce** in Plus Jakarta Sans 800, in `ink` or `brand`.

## Components

React 18 components ship in `components/bundle.js` as `window.PetCommerce`, with styles in `components/bundle.css` (class prefix `pc-`). Load tokens.css, then the Plus Jakarta Sans font, then bundle.css, then React 18, then bundle.js.

| Group | Components |
| --- | --- |
| Actions | Button, Chip |
| Status | StatusBadge |
| Booking | BookingCard, TimeSlotPicker |
| Pet Passport | PetPassportCard |
| Marketplace | ProductTile |
| Navigation | BottomTabBar |

`PetCommerce.formatRupiah(185000)` returns `Rp 185.000`.

## Open items

- Real brand colours and logo, if they exist
- Icon set choice (the four tab icons in BottomTabBar are simple placeholders)
- A dark theme (not defined yet)
- Partner dashboard components: calendar, queue table, customer list
- PetPhoto component (photo with mood ring and label) in the bundle
