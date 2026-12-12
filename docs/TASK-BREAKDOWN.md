# PetCommerce Launchpad — Task Breakdown & Checklist

> Disusun 2026-08-08 dari audit langsung terhadap PRD, design deck (39 slide), dan seluruh source di
> `backend/`, `web/`, `mobile-android/`, `mobile-ios/` pada commit `21cfb5a` + working tree.
> Semua klaim status di dokumen ini punya referensi `file:line`. Estimasi: **S** ≤1 hari, **M** 2–3 hari,
> **L** 4–8 hari, untuk 1 engineer.

---

## 1. Ringkasan status (fakta terverifikasi)

| Codebase | Ukuran | Build | Status riil |
|---|---|---|---|
| `backend/` | 952 LOC Go, 17 file | ✅ `go build ./...` + `go vet ./...` **lolos** (go1.25.5) | 11 dari 15 route jalan penuh |
| `web/` | 1.554 LOC, 6 route | ✅ Next.js 14 | 3 screen jalan, 2 UI-only, 0 auth |
| `mobile-android/` | 285 LOC Kotlin | ❌ **tidak bisa dibuild** | 1 dari 13 screen |
| `mobile-ios/` | 240 LOC Swift | ❌ **tidak bisa dibuild** | 1 dari 13 screen |

Yang sudah **benar-benar bagus** dan jangan disentuh: checkout transactional dengan
`SELECT … FOR UPDATE` di [orders.go:48-56](../backend/internal/handlers/orders.go#L48-L56) — ini
memenuhi PRD §4A (race-condition prevention) dengan benar. JWT HS256 dengan alg-pinning di
[middleware/auth.go:41-43](../backend/internal/middleware/auth.go#L41-L43) juga benar. Structured
logging zap (PRD §6.2) ada di [main.go:20-25](../backend/cmd/api/main.go#L20-L25).

### Koreksi terhadap README

README root mengklaim beberapa hal yang sekarang tidak akurat:

- "backend … **unverified compile**" → **sudah diverifikasi, compile bersih.** Tapi `go.sum` tadinya
  **tidak ada** sama sekali (build non-reproducible, Dockerfile pakai `go mod download || true`).
  Sudah digenerate — 138 baris, plus blok indirect deps di `go.mod`.
- "web ships with mock catalog data … swap `mock-data.ts` for `api.ts`" → **sudah dikerjakan** di
  working tree yang belum di-commit. `mock-data.ts` (107 baris) sekarang **yatim, nol referensi**.
- "screens for slides 22–26" → slide 22–26 itu **5 screen** (Landing, Sign up, Sign in, Home, Product
  detail). Tidak ada slide untuk product **list**, padahal `/products` ada di code.
- Mobile: README tidak menyebut bahwa **tidak ada Gradle file / AndroidManifest / .xcodeproj sama
  sekali**. Welcome screen yang "built" tidak bisa ditampilkan di device mana pun.

---

## 2. Temuan penting soal design deck

Deck punya **dua design direction lengkap**, bukan satu:

- **Direction A "Snuggle"** — slide 2–20. Cream/terracotta, serif display.
- **Direction B "Pounce"** — slide 21–39. Electric indigo `#3B30F0` + buttery yellow, grotesk.

Keduanya cover screen set yang sama (5 web + 13 mobile). Yang diexport ke
`docs/petcommerce design/` **hanya Direction B**, dan code sudah pakai Direction B — token
`brand: #3B30F0`, `cream: #F2EFE9` di [tailwind.config.ts](../web/tailwind.config.ts), dan token yang
sama persis direplikasi di [Theme.kt:17-28](../mobile-android/app/src/main/java/id/petcommerce/app/ui/theme/Theme.kt#L17-L28)
dan [Theme.swift:4-15](../mobile-ios/PetCommerce/Sources/Theme/Theme.swift#L4-L15). **Tapi tidak ada
artefak yang mencatat keputusan ini.** Lihat D1.

### Screen yang ADA di design (Direction B)

| Slide | Screen | Platform | Status code |
|---|---|---|---|
| 22 | Landing | Web | ✅ [page.tsx](../web/src/app/page.tsx) — statis, semua copy hardcoded |
| 23 | Sign up (3-step wizard) | Web | ⚠️ UI step 1 saja, **nol API call** |
| 24 | Sign in | Web | ⚠️ UI saja, **nol API call** |
| 25 | Personalised home | Web | ✅ [home/page.tsx](../web/src/app/home/page.tsx) — API real, ISR 60s |
| 26 | Product detail | Web | ✅ [products/[id]/page.tsx](../web/src/app/products/[id]/page.tsx) — API real, ISR 300s |
| 27 | Welcome | Mobile | ✅ Android + iOS (tapi tak bisa dibuild) |
| 28–39 | Sign in → Order tracking (12 screen) | Mobile | ❌ **nol code** di kedua platform |

### Screen yang TIDAK ADA di design — tapi dibutuhkan PRD

Ini gap desain, bukan gap engineering. Harus di-solve sebelum task-nya bisa dikerjakan:

- **Web cart, checkout, payment, order tracking** — PRD §5A **secara eksplisit** mensyaratkan
  `/cart`, `/checkout`, `/profile` sebagai halaman CSR di web. Design tidak punya satu pun.
- **Admin panel** — PRD §4 mensyaratkan product management + order management. **Nol slide.**
- **Web product list / browse** — `/products` sudah ada di code tanpa acuan desain.
- **Address book / add address** — checkout mobile (slide 36) menampilkan address picker, tapi
  screen untuk *menambah* alamat tidak ada.
- **Forgot password / reset** — dilink dari slide 24 & 28, screen-nya tidak ada.
- **Search results** — FR-2.2 minta text search; tidak ada screen hasil pencarian.

### Fitur di design yang MELEBIHI PRD (scope creep — harus diputuskan)

Design menjual 11 hal yang tidak ada di PRD sama sekali. Beberapa punya konsekuensi skema database:

| Fitur design | Muncul di | Konsekuensi |
|---|---|---|
| **Varian ukuran produk** (0.75/1.5/3 kg, harga beda) | Slide 26, 34 | 🔴 **Blocker skema.** PRD §3 dan [models.go:45](../backend/internal/models/models.go#L45) cuma punya satu `price`/`stock`/`weight_grams` per produk. Varian butuh tabel baru + ubah cart, checkout, dan kalkulasi ongkir. Sekarang di-fake hardcoded di [products/[id]/page.tsx:11-15](../web/src/app/products/[id]/page.tsx#L11-L15) — sama untuk semua produk. |
| **Subscribe & save** (auto-deliver 4–6 minggu) | Slide 22, 25, 26 | Butuh recurring order + scheduler + recurring payment |
| **Promo code / voucher** | Slide 35 | Butuh tabel promo + validasi + pengaruh ke total |
| **Reviews & rating** | Slide 26 | `Rating`/`ReviewCount` ada di model tapi **seed-only, tidak pernah ditulis**. Histogram di [[id]/page.tsx:17-23](../web/src/app/products/[id]/page.tsx#L17-L23) hardcoded 78/14/5/2/1% untuk semua produk |
| **Wishlist / favourite** | Slide 25, 26, 33, 34 | Tombol hati ada di UI, **nol handler** |
| **Apple + Facebook SSO** | Slide 23, 24, 28, 29 | PRD FR-1.1 cuma bilang "Email atau Google Sign-In" |
| **Magic link / passwordless** | Slide 24, 28 | Butuh email delivery + one-time token |
| **Installment** (3× Rp26.000) | Slide 26 | Butuh dukungan payment gateway |
| **Free-shipping threshold** (Rp250k) | Slide 22, 25, 35 | Aturan bisnis di kalkulasi ongkir |
| **COD** | Slide 37 | Alur order non-prepaid |
| **Vet-on-call chat** | Slide 22, 25 | Produk terpisah |
| **Personality chips** pet | Slide 31 | PRD FR-1.2 cuma Nama/Jenis/Ras/Umur/Foto |

Kalau semua ini masuk MVP, ini bukan lagi launchpad — dan tidak ada satu pun yang punya endpoint
backend hari ini.

---

## 3. Keputusan yang harus diambil DULU

Task di bawah tidak bisa diestimasi tanpa ini. Ini bukan technical debt, ini scope gate.

- [ ] **D1 — Lock design direction.** Code sudah pakai Direction B. Konfirmasi resmi, lalu export
      slide 21–39 sebagai satu-satunya acuan dan arsipkan Direction A supaya tidak ada ambiguitas.
- [ ] **D2 — Mobile masuk MVP atau tidak?** **PRD tidak menyebut mobile app sama sekali** — §5
      bilang "Frontend Monolith (Next.js)". Tapi 13 dari 18 screen di design adalah mobile, dan
      keduanya tidak bisa dibuild. Kalau mobile masuk MVP, itu tambahan ~24 screen (12×2 platform)
      dari nol plus dua project setup. Rekomendasi: **web-only untuk launchpad**, mobile jadi fase 2.
- [ ] **D3 — Varian produk masuk atau tidak?** Kalau ya, skema berubah dan cart/checkout/ongkir
      ikut berubah. Kalau tidak, product detail harus di-redesign tanpa size grid. Ini keputusan
      paling mahal di daftar ini.
- [ ] **D4 — 11 fitur di luar PRD: mana yang masuk?** Default: semua defer, tapi copy di landing
      page dan home harus dibersihkan supaya tidak menjanjikan fitur yang tidak ada.
- [ ] **D5 — Strategi auth.** PRD §2 menyarankan Firebase Auth / NextAuth "mengurangi beban kelola
      password di DB". Backend justru sudah implement bcrypt + JWT sendiri. Pilih satu; kalau tetap
      self-managed, semua item auth di §5 wajib. Kalau Firebase/NextAuth, auth handler backend
      dirombak dan Google SSO jadi lebih murah.
- [ ] **D6 — Admin panel: build atau off-the-shelf?** Tidak ada desain. Backend sudah punya 5
      endpoint admin yang jalan. Opsi termurah: satu halaman internal minimal, bukan produk.

---

## 4. ✅ P0 — Security blocker — **SELESAI** (sprint S1)

Kelima item exploitable sudah ditutup. Verifikasi: `go build`, `go vet`, `gofmt -l` bersih;
48 test/subtest lolos (`go test ./...`); `tsc --noEmit` web bersih.

- [x] **P0-1 — Admin route sama sekali tidak ada role gating.** `L`
      Group `/api/v1/admin` di [main.go:96-97](../backend/cmd/api/main.go#L96-L97) pakai
      `auth.Required()` — **middleware yang sama persis** dengan group customer di
      [main.go:87](../backend/cmd/api/main.go#L87). Tidak ada `RequireAdmin`. Lebih parah: **tidak
      ada field `Role`/`IsAdmin` di model User** ([models.go:12-19](../backend/internal/models/models.go#L12-L19))
      dan **tidak ada role claim di JWT** ([middleware/auth.go:21-25](../backend/internal/middleware/auth.go#L21-L25)),
      jadi datanya untuk nge-gate pun belum ada.
      Dampak: **siapa pun yang register via endpoint publik langsung jadi admin** — bisa
      `DELETE` produk, dan bisa baca **seluruh paid order semua customer** termasuk PII
      ([admin.go:61](../backend/internal/handlers/admin.go#L61)).
      - [x] Tambah kolom `role` ke `users` + migration — `models.UserRole`, [0002_user_role.sql](../backend/migrations/0002_user_role.sql) (dengan CHECK constraint + index)
      - [x] Masukkan `role` ke JWT claims — `GenerateToken(userID, role)`
      - [x] Tulis middleware `RequireAdmin`, pasang di group admin — **cek role dari DB, bukan dari claim**, supaya pencabutan admin langsung berlaku dan tidak nunggu token 7 hari expire
      - [x] Cara seed admin pertama (CLI/env, bukan endpoint publik) — `database.EnsureAdmin` via `ADMIN_EMAIL`/`ADMIN_PASSWORD`, create-or-promote, idempoten. `registerReq` tidak punya field role, jadi admin tidak bisa self-assign lewat HTTP
      - [ ] ⚠️ Test: user biasa dapat 403 di kelima route admin — **belum**, butuh DB test. Yang sudah ada: `RequireAdmin` menolak 401 kalau chain-nya salah urut (tanpa `Required`). Lihat catatan test DB di §8

- [x] **P0-2 — Payment webhook tanpa verifikasi signature, di route publik.** `M`
      [payments.go:38](../backend/internal/handlers/payments.go#L38) TODO. `ServerKey`
      ([payments.go:15](../backend/internal/handlers/payments.go#L15)) di-wire tapi **tidak pernah
      dipakai**; field `SignatureKey` di-parse lalu diabaikan. Route publik di
      [main.go:83](../backend/cmd/api/main.go#L83).
      Dampak: **siapa pun bisa menandai order apa pun sebagai `paid`** cuma dengan POST
      `{"order_id":"<uuid>","transaction_status":"settlement"}`. `GrossAmount` juga di-parse tanpa
      dicek terhadap total order.
      - [x] Verifikasi `sha512(order_id + status_code + gross_amount + ServerKey)`, reject kalau beda — pakai `subtle.ConstantTimeCompare`
      - [x] Validasi `gross_amount` == `order.total_amount` → 409 kalau beda
      - [x] Cek `RowsAffected` — replay balas `200 {"note":"already processed"}` supaya gateway berhenti retry, bukan `{"ok":true}` palsu
      - [x] Test: payload dengan signature salah ditolak — 4 varian forged, plus test bahwa **tiap** komponen memengaruhi digest
      - [x] **Bonus:** `ServerKey` kosong → **503, bukan fall-open.** Webhook yang tak bisa diverifikasi tidak bisa dibedakan dari yang dipalsukan, jadi ditolak
      - [x] **Bonus:** `fraud_status=challenge` tidak dianggap lunas (capture yang masih direview bukan uang masuk)

- [x] **P0-3 — Ongkir bisa di-bypass jadi gratis.** `S`
      [orders.go:83-85](../backend/internal/handlers/orders.go#L83-L85): ongkir dihitung
      server-side **hanya kalau** `req.DestCity != ""`; kalau error atau kosong, fallback ke
      `req.ShippingCost` **dari client**. Komentar di
      [orders.go:30](../backend/internal/handlers/orders.go#L30) mengklaim "recomputed server-side" —
      itu cuma benar sebagian.
      - [x] Jadikan `destCity` wajib, hapus jalur `shippingCost` dari client sepenuhnya — field `shippingCost` **dihapus dari `checkoutReq`**, jadi tidak ada lagi jalur untuk mengirimnya. Gagal hitung ongkir → 502, bukan fallback ke tebakan
      - [x] **Bonus:** `CalculateCost` sekarang error untuk courier/kota yang tak bisa dihargai, bukan diam-diam pakai default 12000. `destCity` benar-benar berpengaruh (zone multiplier — **placeholder berlabel**, bukan tarif asli). `SupportedCouriers(city)` ditambah untuk dipakai UI checkout di S5

- [x] **P0-4 — `JWT_SECRET` diam-diam default ke nilai publik.** `S`
      [config.go:29](../backend/internal/config/config.go#L29) fallback ke
      `"dev-secret-change-me"`, tanpa validasi dan tanpa guard `APP_ENV=production`.
      `docker-compose.yml` juga set `JWT_SECRET: change-me`. Deploy yang lupa set env var akan
      **boot sukses dengan signing key yang diketahui publik** → forge token untuk user mana pun.
      - [x] Fail-fast kalau `APP_ENV=production` dan secret masih default / < 32 char — `Config.Validate()` dipanggil di `main` **sebelum apa pun bind port**. Juga mewajibkan `MIDTRANS_SERVER_KEY` di production, dan melaporkan **semua** masalah sekaligus supaya deploy yang salah config cukup satu restart untuk dibetulkan

- [x] **P0-5 — Password plaintext ke-commit sebagai form default.** `S`
      [signin/page.tsx:88](../web/src/app/signin/page.tsx#L88) — `defaultValue="supersecret"`, plus
      email di [:80](../web/src/app/signin/page.tsx#L80). Demo artifact, tapi jangan sampai ikut ke
      repo publik.
      - [x] Hapus semua `defaultValue` demo di signin & signup — ganti `placeholder` + `type="email"` + `autoComplete`. Centang ✓ hijau palsu di field email juga dihapus (dulu selalu tampil, bahkan saat kosong)

---

## 5. 🔴 P0 — Menutup loop PRD (web tidak bisa transaksi)

Web hari ini cuma bisa **browse katalog + lihat product detail**. Tidak ada satu pun langkah dari
"mau beli" ke "sudah bayar". Ini yang membuat PRD Epic 3 & 4 belum tercapai.

### 5.1 ✅ Auth wiring (FR-1.1) — **SELESAI** (sprint S2)

`api.login` dan `api.register` **ada** di [api.ts:23-26](../web/src/lib/api.ts#L23-L26) dengan
**nol call site**. Tombol "Sign in" di [signin/page.tsx:108-110](../web/src/app/signin/page.tsx#L108-L110)
adalah `<Link href="/home">` — sekadar navigasi. Tidak ada `localStorage`, `cookie`, token, atau
session di seluruh `web/src`. Tidak ada `middleware.ts` → **nol route protection**.

- [x] Wire `/signin` ke `POST /auth/login` — form state, error dibedakan (401 vs 429 vs network), loading state. Pesan 401 sengaja tidak menyebut mana yang salah, supaya tidak mengonfirmasi email mana yang terdaftar
- [x] Wire `/signup` ke `POST /auth/register` — 409 (email sudah ada) dan 429 punya pesan sendiri, checkbox terms benar-benar menggate submit
- [x] Auth context/provider + fetch current user — `AuthProvider` + `useAuth`, status **3-nilai** (`loading`/`authenticated`/`anonymous`). Menggabung `loading` ke `anonymous` itu yang bikin header berkedip lewat kondisi signed-out tiap load
- [x] `middleware.ts` untuk proteksi `/cart`, `/checkout`, `/orders`, `/profile` (+ `/pet-profile`, `/admin`) — redirect membawa `?next=` supaya user kembali ke tujuan awal. **Ini kenyamanan redirect, bukan autentikasi**: cuma cek keberadaan cookie, tidak verifikasi signature (secret-nya milik backend, jangan diduplikasi ke edge runtime). Otorisasi tetap di API. User yang sudah login juga dibalikkan dari `/signin`/`/signup`
- [x] Ganti "Hi Andini" hardcoded dengan state asli. `Cart · 3` juga dihapus angkanya — belum ada cart state (S4), dan angka palsu lebih buruk daripada tidak ada angka
- [x] **Backend:** `POST /auth/logout` `S`
- [x] **Backend:** `GET /auth/me` `S` — preload Pets supaya home ter-personalisasi punya datanya di first paint (dipakai S3)
- [x] **Backend:** rate limit di login `S` — Redis-backed, 10/15 menit untuk login dan 5/jam untuk register. **Ini juga mengakhiri Redis yang cuma di-connect lalu dibuang** (`_ = rdb`)
- [x] **Bonus — `X-Forwarded-For` bisa dipalsukan.** gin default-nya mempercayai semua proxy, jadi client bisa menyetel IP-nya sendiri dan dapat kuota baru tiap request — rate limiter jadi hiasan. Sekarang `SetTrustedProxies` dari env `TRUSTED_PROXIES`, default tidak percaya siapa pun
- [x] **Bonus — "Keep me signed in" tadinya dekoratif.** Cookie selalu 7 hari. Sekarang tidak dicentang → session cookie yang mati saat browser ditutup
- [x] **Bonus — `ALLOWED_ORIGINS` tidak di-trim** ([main.go lama](../backend/cmd/api/main.go)), jadi `"a, b"` diam-diam gagal match origin kedua. Sekarang `Config.OriginList()`
- [x] **Bonus — signup mengumpulkan phone & city lalu membuangnya**, persis pola `destCity`. Sekarang tersimpan (`users.phone`, `users.city`, migration [0004](../backend/migrations/0004_user_contact.sql)) dan akan dipakai untuk prefill checkout di S5
- [x] **Bonus — consent newsletter juga dibuang.** Sekarang `users.marketing_opt_in`. Consent yang dikumpulkan tapi tak pernah disimpan adalah consent yang tidak bisa dibuktikan
- [x] **Bonus — SSO Google/Apple/Facebook** tadinya 3 tombol yang kelihatan bisa diklik tapi diam. Sekarang `disabled` dengan keterangan. PRD FR-1.1 cuma menyebut Google, dan belum ada implementasinya
- [ ] ⚠️ **Token revocation masih belum.** Logout menghapus cookie, tapi JWT-nya tetap sah sampai expire (7 hari) — tidak ada denylist. Redis sekarang sudah tersedia untuk ini
- [ ] ⚠️ **CSRF masih belum.** Cookie auth + `AllowCredentials: true`, mitigasi cuma `SameSite=Lax`

### 5.2 ✅ Pet profile (FR-1.2, FR-1.3) — **SELESAI** (sprint S3)

UVP produk ini. Sebelum S3: `/pet-profile` **404**, `api.createPet` nol call site, dan
personalisasi `/home` **hardcoded** `petCategory: "cat"` + nama "Mochi" literal.

- [x] Screen `/pet-profile` — ikut struktur slide 31 (species picker 6 tile, nama, ras, umur,
      foto) dengan tone Direction B. Bisa create, edit, hapus, dan ganti foto. Chip
      "personality" dari slide 31 **tidak** dibuat: itu di luar PRD FR-1.2 (per D4), dan belum
      ada rec engine yang memakainya
- [x] Wire ke `POST /pets` — plus `PUT`, `DELETE`, dan upload foto
- [x] `/home` ambil pet user asli, drive banner + rekomendasi dari `petType`-nya. Termasuk
      **pet switcher** kalau punya lebih dari satu, dan **empty state** yang mengarahkan ke
      `/pet-profile` untuk user yang menekan "I'll do it later"
- [x] **Backend:** endpoint upload foto pet `M` — `POST /pets/:id/photo`, multipart, maks 5 MB.
      Nama file dan `Content-Type` dari client **tidak dipercaya**: nama dibuang total dan
      diganti UUID, tipe di-sniff dari byte awal file. SVG sengaja tidak masuk allowlist —
      SVG bisa memuat script, jadi menyajikannya dari origin API adalah stored-XSS
- [x] **Backend:** `PUT`/`DELETE /pets/:id` `S` — dengan cek ownership. Pet orang lain dan pet
      yang tidak ada dua-duanya balas **404**, bukan 403, supaya pet id tidak bisa dienumerasi
- [x] **Web:** `api.listPets()` + `updatePet` + `deletePet` + `uploadPetPhoto` `S`
- [x] **Bonus — `petType` sama sekali tidak divalidasi.** String apa pun diterima, padahal
      nilainya harus persis sama dengan `pet_category` produk. Typo berarti personalisasi ke
      **nol produk**, tanpa error. Sekarang dibatasi enum, umur dibatasi 0–40
- [x] **Bonus — file foto tidak jadi sampah.** Ganti foto menghapus yang lama, hapus pet
      menghapus fotonya, dan upload yang ditolak tidak meninggalkan file
- [x] **Bonus — `/home` jadi CSR.** Tadinya static ISR 60s, artinya halaman "personal" itu
      di-bake saat build. PRD §5A sendiri bilang data privat per user pakai CSR
- [x] **Bonus — `/home` masuk route terproteksi.** Ini home untuk yang sudah login (slide 25);
      visitor anonim tempatnya di landing `/`
- [x] **Bonus — copy yang menjanjikan fitur tak ada, dihapus.** Promo bar mengklaim "Free
      shipping over Rp250.000" padahal `CalculateCost` **selalu** menagih ongkir, dan kartu
      "Subscribe & save 10%" + "Vet-on-call" tidak punya mekanisme apa pun. Janji harga tanpa
      backing lebih buruk daripada header yang lebih pendek. Aturan bisnisnya harus datang dari
      tim, bukan saya karang

### 5.3 ✅ Cart (FR-3.1) — **SELESAI** (sprint S4)

- [x] Desain screen cart untuk web — ikut slide 35 dengan tone Direction B. Promo code
      dari slide itu **tidak** dibuat (di luar PRD, per D4), dan free-shipping tracker juga
      tidak: aturan ongkir gratisnya tidak ada
- [x] Cart state — `CartProvider` + localStorage. **Keputusan: client-side, bukan tabel DB.**
      Skema PRD §3 tidak punya tabel cart dan §5A menetapkan `/cart` sebagai CSR.
      Konsekuensinya: **cart tidak ikut antar device.** Kalau itu perlu, butuh tabel
      `cart_items` + 4 endpoint
- [x] **Yang disimpan hanya id + qty, bukan harga.** Harga di localStorage akan basi dan user
      melihat total yang berbeda dari yang ditagih server (backend menghitung tiap baris dari
      row produk saat checkout). Halaman cart selalu membaca harga dari API
- [x] Halaman `/cart`: line item, qty stepper, hapus item, subtotal
- [x] **Validasi qty > stok** — dilakukan di tiga titik: PDP (headroom memperhitungkan yang
      sudah di cart, jadi dua kali add tidak bisa melewati stok), kartu produk, dan
      rekonsiliasi saat halaman cart dibuka (stok bisa turun setelah item dimasukkan).
      Produk yang stoknya habis atau ditarik dari katalog dihapus dengan pemberitahuan
- [x] Badge cart di header pakai count asli — dirender hanya setelah localStorage dibaca,
      supaya markup server dan client tidak berbeda
- [x] Wire tombol "Add to cart" di PDP — sebagai client island kecil, supaya halamannya tetap
      server component dengan ISR (PRD §5A ingin katalog server-rendered untuk share preview)
- [x] **Bonus — tombol wishlist di kartu produk itu rusak.** Tidak ada handler, tidak ada
      endpoint, dan karena bersarang **di dalam** `<Link>` kartu, mengkliknya justru
      menavigasi ke halaman produk. Diganti inline add-to-cart (slide 33)
- [x] **Bonus — konten palsu di PDP dibersihkan.** Yang dihapus, semuanya markup tetap yang
      menyerupai data: size grid 0.75/1.5/3 kg dengan harga sendiri (identik untuk **semua**
      produk — varian ditunda per D3, jadi memilih ukuran tidak akan berpengaruh ke cart),
      histogram bintang 78/14/5/2/1 (API cuma mengembalikan rata-rata dan jumlah, jadi ini
      mustahil nyata), `★★★★★` literal yang mengabaikan `product.rating`, "−12% bundle",
      "3× instalments", ETA "Arrives Wed, May 27 … 4h 12m … Jakarta Selatan 12410" lengkap
      dengan tanggal dan kode pos hardcoded, "Subscribe & save 10%", tiga thumbnail galeri
      tambahan yang menampilkan placeholder yang sama, dan literal `S` yang nyangkut setelah
      nama kategori

### 5.4 ✅ Checkout (FR-3.2) — **SELESAI** (sprint S5)

- [x] Desain screen checkout web — ikut slide 36 (stepper Cart→Shipping→Payment, address
      picker, opsi kurir dengan ETA + harga, ringkasan)
- [x] Address selection + form tambah alamat inline — **address book** (`addresses`,
      migration [0005](../backend/migrations/0005_addresses.sql)) karena FR-3.2 bilang
      "**memilih** alamat pengiriman" dan slide 36 memang menampilkan alamat tersimpan.
      Invariant "maksimal satu default per user" ditegakkan di transaksi handler **dan**
      lewat partial unique index. Hapus alamat default akan mempromosikan yang lain,
      supaya checkout tidak pernah tanpa pilihan
- [x] **Endpoint quote ongkir baru.** `CalculateCost` tadinya cuma bisa dipanggil dari
      dalam checkout, jadi UI tidak punya cara menampilkan harga yang akan ditagih.
      `GET /shipping/quotes?city=&weightGrams=` mengembalikan tiap kurir dengan biaya +
      ETA. Kota yang tidak dilayani dijawab 200 dengan penjelasan dan daftar kota yang
      dilayani — bukan error, karena user mengetik kota yang tidak dilayani itu normal
- [x] **Kota di form jadi `<select>`, bukan free text** — hanya kota yang bisa dihargai
      yang ditawarkan, supaya alamat tersimpan tidak ditolak checkout belakangan
- [x] Prefill dari `users.phone`/`users.city` yang sudah dikumpulkan sejak S2
- [x] **`GET /orders/:id`** — supaya checkout punya tempat mendarat, bukan 404. Order
      orang lain dan order tak ada dua-duanya 404
- [x] Wire `api.checkout` (nol call site sejak awal). Cart dikosongkan **setelah** order
      berhasil dibuat — mengosongkan lebih dulu akan menghilangkan cart kalau request gagal
- [x] **Bonus — tipe `Order` di `types.ts` tidak cocok dengan API.** Ada `productName` per
      item dan array `timeline` yang **tidak pernah dikirim backend**, jadi kode apa pun
      yang memakainya akan membaca `undefined`. Sudah disamakan dengan model Go
- [x] **Bonus — konflik stok punya pesan sendiri.** 409 dari backend (stok habis diambil
      orang lain saat checkout) dan 502 (ongkir tak bisa dihitung) tidak lagi jadi pesan
      error generik
- [x] ✅ **Backend: order menyimpan alamat** (selesai S1). `Order` dapat `RecipientName`, `Phone`,
      `AddressLine`, `City`, `PostalCode` — semua wajib di `checkoutReq.Address`, migration
      [0003_order_address.sql](../backend/migrations/0003_order_address.sql). Didenormalisasi ke order
      dengan sengaja: alamat tujuan paket yang sudah dikirim tidak boleh berubah kalau user
      mengedit address book-nya nanti. **Address book (CRUD alamat tersimpan) masih belum** — itu
      bagian dari screen "tambah alamat" di atas
- [x] ✅ Pilihan kurir dengan harga + ETA — checkbox ini usang sejak S5; `quotes.map` di
      [checkout/page.tsx:470](../web/src/app/checkout/page.tsx#L470) merender tiap kurir
      dengan biaya + ETA
- [x] ✅ Ringkasan: total produk + ongkir = total bayar (FR-3.2) — `total = productsTotal +
      shippingCost` di [checkout/page.tsx:163](../web/src/app/checkout/page.tsx#L163)
- [x] ✅ Wire `api.checkout` — dipanggil di
      [checkout/page.tsx:192](../web/src/app/checkout/page.tsx#L192)

### 5.5 ⚠️ Payment (FR-4.1) — **KODE SELESAI, BELUM DIUJI KE GATEWAY ASLI** (sprint S6)

Sebelum S6: backend **nol outbound HTTP** dan checkout mengembalikan string literal
`"paymentHint": "create Midtrans/Xendit charge with order.id as external_id"` sebagai
ganti payment session.

- [x] Pilih gateway — **Midtrans**, bukan preferensi: webhook yang sudah diamankan di S1
      memang sudah mengimplementasikan formula signature Midtrans dan mem-parse payload
      berbentuk Midtrans. Pindah ke Xendit berarti membongkar bagian yang sudah terverifikasi
- [ ] 🔴 **Akun sandbox belum ada.** Semua di bawah diuji terhadap gateway tiruan. Itu
      membuktikan request yang dibangun dan response yang ditangani benar, **bukan** bahwa
      Midtrans menerimanya. Perlu `MIDTRANS_SERVER_KEY` asli untuk memastikan
- [x] **Backend: Snap session creation** `L` — satu-satunya outbound HTTP di codebase.
      Snap, bukan Core API: Midtrans yang meng-host halaman bayar, jadi data kartu **tidak
      pernah menyentuh service ini** dan tidak ada permukaan PCI yang bertambah
- [x] **Endpoint terpisah, bukan bagian dari checkout.** `POST /orders/:id/payment`.
      Menyisipkan panggilan jaringan ke pihak ketiga ke dalam transaksi checkout berarti
      timeout gateway bisa meninggalkan order dengan stok tertahan dan tanpa cara membayar.
      Di endpoint terpisah, kegagalan cuma perlu diulang
- [x] **Idempoten.** Session disimpan di order ([migration 0006](../backend/migrations/0006_order_payment_session.sql)),
      karena Midtrans **menolak** transaksi kedua untuk `order_id` yang sudah dipegangnya.
      Mengakalinya dengan suffix akan merusak webhook, yang me-resolve notifikasi dengan
      mem-parse `order_id` sebagai UUID order
- [x] Screen pilih metode pembayaran — **tidak dibuat, sengaja.** Slide 37 menampilkan
      picker milik kita sendiri (QRIS/GoPay/OVO/ShopeePay/VA). Dengan Snap, halaman itu milik
      Midtrans. Membuat sendiri berarti Core API per-metode plus menangani data kartu. Ini
      **deviasi desain yang disengaja** demi tidak menambah permukaan PCI
- [x] **Penanganan kembali dari gateway.** Konfirmasi datang lewat webhook secara async, jadi
      status bisa masih `waiting_for_payment` beberapa detik setelah user selesai bayar.
      Menampilkannya begitu saja akan terlihat seperti pembayaran gagal — halaman order
      mendeteksi parameter return Midtrans dan polling singkat sambil bilang "sedang
      mengonfirmasi"
- [x] **Timeout pada HTTP client.** Client default Go **tidak punya timeout sama sekali**;
      gateway yang menerima koneksi lalu diam akan menahan request selamanya
- [x] **`MIDTRANS_SNAP_URL`** untuk mengarahkan ke gateway tiruan saat development —
      **diabaikan kalau `APP_ENV=production`**, karena env var yang bisa mengalihkan
      pembayaran sungguhan ke host sembarang jangan sampai bisa dijangkau di prod
- [x] ✅ **Restock kalau pembayaran gagal/expire** (selesai S1). `deny`/`expire`/`cancel`/`failure`
      → transaksi dengan row lock: stok dikembalikan per item, order jadi `cancelled`. Hanya
      berlaku kalau order masih `waiting_for_payment`, jadi retry gateway tidak dobel-restock.
      Status `cancelled` ditambahkan (design slide 39 memang punya tab "Cancelled")
- [ ] Job expiry order `waiting_for_payment`

### 5.6 ✅ Order tracking (FR-4.2) — **SELESAI** (sprint S7)

- [x] Screen `/orders` + `/orders/[id]` — tab Active/Completed/Cancelled sesuai slide 39,
      dengan jumlah per tab, dan tab tersimpan di URL
- [x] `api.listOrders()` + `getOrder()` + `confirmReceived()`
- [x] Timeline status + nomor resi
- [x] ✅ **Status `Completed` sekarang bisa dicapai.** `POST /orders/:id/received` —
      pembeli yang mengonfirmasi, bukan admin atau feed kurir, karena pembeli satu-satunya
      pihak di sini yang tahu paketnya sampai. Ditolak kalau order belum `shipped`,
      no-op saat diulang
- [x] **Backend:** `GET /orders/:id` (sudah di S5) `S`
- [x] **Bonus — timestamp per transisi** ([migration 0007](../backend/migrations/0007_order_timestamps.sql)).
      Order cuma punya `created_at`, jadi timeline hanya bisa menunjukkan langkah mana yang
      selesai, **bukan kapan** — dan timeline dengan jam karangan lebih buruk daripada tanpa
      timeline. Kolomnya nullable: NULL berarti transisinya belum terjadi, sesuatu yang
      timestamp nol tidak bisa menyatakan. Baris lama **tidak** di-backfill dengan tebakan
- [x] **Dua langkah di slide 39 sengaja tidak dibuat**: "Packed by warehouse" dan "Out for
      delivery" adalah event gudang dan kurir yang **tidak punya sumber data** — tidak ada
      integrasi gudang, tidak ada feed tracking kurir. Menampilkannya berarti langkah yang
      tidak akan pernah menyala. Timeline-nya 4 langkah nyata: dibuat → dibayar → dikirim →
      diterima, plus jalur terminal `cancelled` yang menjelaskan stok dilepas

### 5.7 ✅ Search (FR-2.2) — **SELESAI** (sprint S2)

- [x] Wire search input, halaman hasil pencarian — search box sekarang punya state dan
      submit ke `/products?q=…`, dengan header hasil + tombol clear.
- [x] **Bonus — filter dipindah ke URL.** `/products` tadinya pakai local state dan
      **default `pet` di-hardcode `"cat"`** apa pun cara masuknya, jadi link berfilter tidak
      mungkin. Sekarang `pet`/`category`/`q`/`sort` dibaca dari URL, jadi listing bisa
      di-share dan di-bookmark — sejalan dengan maksud PRD §5A soal share preview.
      6 label nav di header yang dulu semua menuju `/products` yang sama sekarang benar-benar
      memfilter.
- [x] **Bonus — tombol sort "Most loved" tadinya dekoratif.** Sekarang `<select>` asli
      (rating / harga naik / harga turun).
- [x] **Bonus — race pada fetch.** Ganti filter cepat-cepat bisa membuat response lama
      menimpa yang baru; sekarang ada guard `cancelled`.
- [ ] **Backend:** `/products` belum ada pagination/limit — full table scan tiap request `S`

---

## 6. ✅ Admin panel (PRD §4) — **SELESAI** (sprint S8)

Backend-nya sudah jalan sejak awal, tapi **tidak ada cara operasional untuk memakainya** —
endpoint-nya cuma bisa dipanggil lewat curl, jadi dalam praktiknya tidak ada order yang
bisa keluar dari status menunggu-dikirim. Itulah yang sebenarnya memblokir launch.

- [x] Guard admin — pakai auth yang sudah ada. Non-admin dapat penjelasan yang menyebut
      bahwa role admin di-set out-of-band, bukan lewat aplikasi. **Cek di UI ini
      presentational**; otorisasi sungguhan tetap di server dan membaca role dari DB
- [x] Product management: tambah, edit, update stok (stepper inline, karena stok yang
      paling sering berubah), hapus dengan konfirmasi yang menyebut bahwa order lama
      tidak akan bisa lagi menampilkan namanya
- [x] Order management: queue "To ship" + filter status lain, form nomor resi yang
      **prefill courier yang customer benar-benar pilih dan bayar**, dan menampilkan semua
      yang dibutuhkan gudang untuk paketnya (penerima, telepon, alamat, kota, kode pos)
- [x] **Backend:** `DELETE /admin/products/:id` sekarang balas 404 kalau produknya tidak
      ada `S` — sebelumnya typo pada id terlihat seperti penghapusan yang berhasil.
      Masih hard delete; soft delete belum
- [x] **Backend:** `UpdateProduct` tidak lagi pakai `Updates(map)` `S` — dan ternyata
      `CreateProduct` **lebih parah**: dia bind langsung ke `models.Product`, jadi client
      bisa memilih `id`, menyetel `version` (counter optimistic-lock), dan mengarang
      `rating`/`reviewCount`. Sekarang keduanya lewat satu struct ber-allowlist
- [x] **Bonus — nol validasi produk.** Harga/stok negatif, berat nol, dan kategori
      sembarang semuanya diterima. Dua yang paling merugikan: **berat wajib ≥ 1** karena
      ongkir dihitung dari berat, dan **`petCategory` dibatasi enum** — nilai di luar enum
      membuat produknya **tidak terlihat oleh personalisasi**, kebalikan persis dari bug
      `petType` di S3
- [x] **Bonus — `GET /admin/orders?status=`** dengan batas 200. PRD cuma minta lihat order
      `paid`, tapi operator yang tidak bisa melihat apa yang sudah dia kirim tidak bisa
      memeriksa kerjaannya sendiri, atau menemukan order yang ditanyakan customer lewat
      telepon. Status tak dikenal dijawab **400**, bukan diam-diam mengembalikan semuanya
- [x] **Bonus — `ShipOrder` tidak memvalidasi apa pun.** Nomor resi kosong diterima, dan
      id yang bukan UUID langsung jadi error DB. Sekarang minimal 4 karakter dan id
      di-parse. Kirim dua kali tetap 409 dan **tidak menimpa resi pertama**

---

## 7. 🟠 P1 — Integrasi jadi nyata

- [ ] ⚠️ **Ongkir: masih estimasi lokal, bukan quote asli.** `M`
      Diperbaiki di S1: courier & kota yang tak bisa dihargai sekarang **error** (dulu diam-diam
      jatuh ke default 12000), `destCity` berpengaruh via zone multiplier, GoSend dibatasi
      same-city, dan `SupportedCouriers(city)` tersedia untuk UI checkout.
      **Masih belum:** nol outbound HTTP — `APIKey` tetap tidak pernah dibaca, jadi set key asli
      belum mengubah apa pun. Zone multiplier itu **placeholder berlabel, bukan tarif** — harus
      dihapus begitu RajaOngkir/Biteship di-wire. Kontrak fungsi (`(int64, error)`) sudah dibentuk
      supaya penggantian body-nya tidak menyentuh caller
- [ ] Redis: **connect lalu dibuang.** [main.go:47](../backend/cmd/api/main.go#L47) → `_ = rdb`.
      Nol `Set`/`Get`/`SetNX`/`Expire` di seluruh backend. Komentar di
      [main.go:42](../backend/cmd/api/main.go#L42) menjanjikan "sessions, hot product cache,
      distributed locks" — **ketiganya tidak ada**. Putuskan: pakai untuk product cache + login rate
      limit, atau **buang dari `docker-compose.yml` dan dari klaim arsitektur.** `M`
- [x] ✅ `MIDTRANS_SERVER_KEY` dan `RAJAONGKIR_KEY` di-plumbing ke service `api` di
      `docker-compose.yml` — usang sejak S6; keduanya ada di
      [docker-compose.yml](../docker-compose.yml) bersama 8 env var payment/admin lain.
      Yang **masih** benar: `RAJAONGKIR_KEY` tetap tidak dibaca kode mana pun, jadi
      menyetelnya belum mengubah apa pun (lihat item ongkir di atas)

---

## 8. 🟡 P2 — Quality gate

- [x] ✅ **Test.** Backend **88 test/subtest**, web **34**. Mobile masih nol (di luar scope MVP).
      - [x] 🔴→✅ **Race condition concurrent checkout** — satu-satunya hal yang PRD sebut
            "critical". 40 pembeli bersamaan terhadap stok 10: tepat 10 sukses, 30 conflict,
            stok berakhir 0, dan jumlah order item cocok dengan stok yang keluar. **Divalidasi
            dengan mencabut row lock-nya sementara**: tanpa lock, 40 checkout sukses dan 40 unit
            terjual dari stok 10 — test-nya benar-benar bisa gagal, bukan lolos hampa
      - [x] Rollback: order multi-item yang gagal di produk kedua tidak boleh memotong stok
            produk pertama
      - [x] 403 admin untuk user biasa, plus **admin yang dicabut langsung kehilangan akses**
            walau token lamanya masih sah
      - [x] `markPaid` idempoten (replay tidak menarik order shipped balik ke paid),
            mismatch nominal, restock saat expire yang **tidak dobel** saat retry
      - [x] Web: cart + klamping stok FR-3.1, buy box headroom, order timeline, dan
            localStorage sebagai **input tak terpercaya** (JSON rusak, qty negatif, qty
            non-numerik, qty absurd)
      - [x] Harness DB **skip dengan pesan yang jelas** kalau Postgres tidak ada, supaya
            `go test ./...` tetap jalan di mesin tanpa DB — dan CI **gagal** kalau test itu
            ter-skip, karena skip diam-diam akan meloloskan regresi oversell
- [x] ✅ **Bug ditemukan saat menulis test web: cart bisa bocor antar user.** `CartProvider`
      melacak pemilik cart cuma di memori. Kalau sesi berakhir **tanpa** sign-out — token
      expired, cookie dibersihkan, orang lain buka tab baru — halaman berikutnya tidak punya
      memori user sebelumnya tapi `localStorage` masih penuh cart-nya. Sekarang pemiliknya
      dicatat di storage: cart orang lain dibuang, cart anonim diklaim oleh yang login
- [x] ✅ **CI** — [.github/workflows/ci.yml](../.github/workflows/ci.yml), tiga job:
      - **backend**: `gofmt` (dengan cek output, karena `gofmt -l` **exit 0 walau ada file
        belum terformat**), `go build`, `go vet`, `go test -race` terhadap service Postgres,
        plus verifikasi `go mod tidy` tidak menghasilkan diff. `-race` khususnya penting di
        sini karena test stock-safety menjalankan checkout bersamaan
      - **web**: `npm ci`, `typecheck`, `lint`, `test`, `build`
      - **migrations**: menerapkan seluruh file SQL berurutan **dua kali**, membuktikan
        urutannya benar dan aman di-rerun. Ini **tidak** membuktikan SQL-nya sepakat dengan
        AutoMigrate — divergensi itu masih gap yang diketahui
      - Diverifikasi lokal sejauh mungkin: `-race` butuh cgo yang tidak tersedia di mesin ini,
        jadi suite-nya dijalankan di container `golang:1.22` Linux terhadap Postgres asli —
        nol data race
- [x] ✅ `web/package.json` sekarang punya `typecheck`, `test`, dan `test:watch`
- [ ] **Tidak ada migration runner.** Cuma satu file
      [0001_init.sql](../backend/migrations/0001_init.sql) yang harus dijalankan manual via `psql`,
      tanpa down-migration dan tanpa `schema_migrations`. Jalur live sebenarnya GORM AutoMigrate
      ([database.go:35-43](../backend/internal/database/database.go#L35-L43)) — dan keduanya
      **divergen**: AutoMigrate tidak membuat FK `ON DELETE CASCADE` maupun extension `pgcrypto`
      yang ada di SQL. `M`
- [ ] Tidak ada graceful shutdown: `r.Run()` di [main.go:108](../backend/cmd/api/main.go#L108) tanpa
      signal handling dan tanpa read/write/idle timeout (Slowloris-exposed) `S`
- [ ] Model tidak punya `UpdatedAt`/`DeletedAt` — nol soft delete, nol audit trail `S`
- [ ] Tidak ada CSRF protection padahal cookie auth + `AllowCredentials: true`
      ([main.go:71](../backend/cmd/api/main.go#L71)); mitigasi hanya `SameSite=Lax` `M`
- [x] ✅ **`.gitattributes` ditambahkan** (selesai S1) dan seluruh file Go dinormalkan ke LF via
      `gofmt -w`. Ini bukan kosmetik: dengan CRLF, `gofmt -l` menandai **setiap** file Go, jadi
      gate formatting di CI tidak akan pernah bisa lolos

---

## 9. ⚠️ Mobile — **DITULIS PENUH, BELUM PERNAH DIKOMPILASI** (sprint S9)

**D2 diputuskan: mobile masuk scope.** Keputusan pemilik produk, bukan rekomendasi dokumen
ini — §3 masih mencatat bahwa PRD tidak menyebut mobile app sama sekali.

🔴 **Peringatan terpenting di dokumen ini:** seluruh isi §9 ditulis di mesin **tanpa Android
SDK, tanpa Gradle, dan tanpa macOS/Xcode**. Toolchain Swift di Windows juga tak lengkap
(tanpa MSVC/Windows SDK), jadi `swift build` maupun `swiftc -typecheck` gagal di tahap
toolchain. Artinya: **nol baris kode mobile di bawah ini pernah dikompilasi.** Klaim
"selesai" di sini berarti "ditulis lengkap dan konsisten dengan kontrak API", **bukan**
"terbukti jalan". Job CI baru (`Android`, `iOS core`, `iOS app`) ada justru supaya push
berikutnya yang menjadi verifikasi pertama — harapkan perbaikan kompilasi di iterasi
pertama.

### Android — 13 screen, infra build lengkap
- [x] ✅ Infra build: `settings.gradle.kts`, `build.gradle.kts`, version catalog
      [libs.versions.toml](../mobile-android/gradle/libs.versions.toml), `gradle.properties`,
      `AndroidManifest.xml` (dengan permission `INTERNET` dan `allowBackup="false"` karena app
      menyimpan bearer token), `res/` lengkap dengan adaptive launcher icon, proguard rules
- [ ] ⚠️ **`gradle-wrapper.jar` tidak ada** — file biner, tidak bisa dibuat dari sini. Jalankan
      `gradle wrapper --gradle-version 8.9` sekali, atau buka di Android Studio. CI memanggil
      `gradle` langsung
- [x] ✅ Moshi sekarang bisa decode — `@JsonClass(generateAdapter = true)` di semua model +
      `ksp(moshi-kotlin-codegen)`. Adapter refleksi **sengaja tidak dipasang**: model tanpa
      anotasi jadi gagal kompilasi, bukan gagal saat runtime
- [x] ✅ 13 screen (slide 27–39) + nav graph lengkap dengan bottom nav 5 tab
- [x] ✅ Cleartext HTTP dibatasi ke debug + host loopback saja; release wajib `https://` dan
      **gagal di configuration time** kalau `petcommerce.apiBaseUrl.release` tidak diset
- [x] ✅ 5 unit test JVM ([WireDecodingTest.kt](../mobile-android/app/src/test/java/id/petcommerce/app/data/WireDecodingTest.kt))
      — menguji langsung dua bug decode di bawah

### iOS — direstrukturisasi jadi core package + app target
- [x] ✅ **`mobile-ios/PetCommerce/` dihapus**, diganti `Sources/PetCommerceCore/` (SwiftPM,
      Foundation-only) + `App/` (SwiftUI). Alasannya bukan estetika arsitektur: semua bug
      client lama ada di layer yang **tidak butuh simulator**, jadi layer itu sekarang punya
      test yang bisa dijalankan CI di runner Linux
- [x] ✅ `Package.swift` + `App/project.yml` (XcodeGen) + `Info.plist`. `.xcodeproj` **sengaja
      tidak di-commit** — pbxproj itu file mesin penuh UUID, konflik merge-nya mudah
      diselesaikan secara salah
- [x] ✅ Query string rusak **diperbaiki** — `Endpoint.url(base:)` pakai `URLComponents`, dan
      ada test yang memastikan `%3F` tidak muncul. Ini bug yang membuat **semua** fetch produk
      berfilter 404 sementara yang tanpa filter jalan
- [x] ✅ `Order.items` sekarang `decodeIfPresent ?? []` — cocok dengan `omitempty` backend
- [x] ✅ API client lengkap: 21 endpoint, bukan 3
- [x] ✅ 13 screen (slide 27–39) + `TabView` dengan `NavigationStack` per tab
- [x] ✅ 26 unit test ([PetCommerceCoreTests.swift](../mobile-ios/Tests/PetCommerceCoreTests/PetCommerceCoreTests.swift))
      — URL building, decoding, error mapping, auth, cart, formatting

### Keduanya
- [x] ✅ **Auth sekarang mungkin jalan.** Backend mengirim JWT sebagai cookie httpOnly
      `pc_token` **dan** header `X-Auth-Token`. Kedua client sekarang memakai header dan
      **memungut** token itu — bagian yang dulu hilang, penyebab keempat route ber-auth balas
      401 apa pun cara login. Tidak ada `CookieJar`/cookie storage dipasang, jadi sumber state
      sesi cuma satu
- [x] ✅ **"Keep me signed in" benar-benar berpengaruh** — tidak dicentang berarti token cuma
      di memori (mati bersama proses), meniru session cookie browser. iOS menyimpan di Keychain
      `ThisDeviceOnly` supaya restore backup tidak membawa sesi hidup ke device lain
- [x] ✅ **Status `cancelled` ditambahkan ke kedua enum.** Sebelumnya tidak ada, dan enum tanpa
      fallback melempar error saat decode — satu order cancelled akan **mengosongkan seluruh
      daftar order**. Sekarang ada `Unknown`/`unknown` sebagai fallback juga
- [x] ✅ **`photoUrl` di-resolve ke origin, bukan ke base URL API.** Upload dilayani dari root
      host (`/uploads/…`), jadi menggabungnya ke `…/api/v1/` menghasilkan 404
- [x] ✅ Navigasi: semua destinasi benar-benar terhubung. iOS pakai enum `Route` dengan
      associated value, jadi destinasi yang tidak ditangani = error kompilasi
- [x] ✅ **Cart tidak bocor antar user** di kedua platform — pemilik cart dicatat di storage,
      bug yang sama yang ditemukan saat menulis test cart web
- [ ] ⚠️ **Nol test UI di kedua platform.** Yang ada cuma unit test layer data
- [ ] ⚠️ **Belum pernah dijalankan di emulator/simulator mana pun**, jadi belum ada satu pun
      alur yang terbukti end-to-end terhadap backend hidup

---

## 10. Housekeeping working tree

Kerjaan yang belum di-commit adalah **mock → API real** untuk tiga surface katalog, plus font swap.

- [ ] Commit kerjaan yang ada — sekarang 10 file dirty tanpa commit
- [x] Hapus `web/src/lib/mock-data.ts` (107 baris, **nol referensi** sekarang)
- [ ] Kedua server page **menelan error fetch**: [home/page.tsx:24-26](../web/src/app/home/page.tsx#L24-L26)
      render grid kosong di bawah heading "View all 124 →"; [[id]/page.tsx:30-32](../web/src/app/products/[id]/page.tsx#L30-L32)
      mengubah **error apa pun** (network, 500, JSON rusak) jadi 404
- [ ] Bersihkan copy hardcoded yang berpura-pura jadi data: `SIZES` dan `RATING_BARS` per-produk,
      `★★★★★` literal di [[id]/page.tsx:83](../web/src/app/products/[id]/page.tsx#L83) yang tidak
      pernah mencerminkan `product.rating`, `−12% bundle`, `Arrives Wed, May 27 … Jakarta Selatan
      12410`, "Trusted by 49,000+", "View all 124"
- [ ] Bug kecil: [[id]/page.tsx:72](../web/src/app/products/[id]/page.tsx#L72) render
      `{product.petCategory} S` — ada literal `S` nyangkut
- [ ] Nav di [SiteHeader.tsx:26-36](../web/src/components/SiteHeader.tsx#L26-L36) — 6 label
      berbeda semua melink ke `/products` yang sama tanpa filter param
- [x] Update README root + `web/README.md` (masih menyarankan mock-data, masih menyebut font
      Bricolage Grotesque yang sudah diganti Plus Jakarta Sans)
- [x] ✅ Tambah `.gitattributes` sebelum commit berikutnya (selesai S1)
- [ ] `web/public/` kosong — nol image, nol favicon. Semua "foto produk" adalah CSS gradient
      ([ProductVisual.tsx](../web/src/components/ProductVisual.tsx)). Butuh keputusan asset/CDN

---

## 11. Release gate — definisi "MVP bisa launch"

Menurut PRD ("end-to-end dari onboarding, pencarian produk curated, sampai penyelesaian pembayaran
dan pelacakan order"), semua ini wajib hijau:

- [ ] Semua item §4 (P0 security) selesai
- [ ] Satu user bisa: register → buat pet profile → lihat home ter-personalisasi → cari produk →
      add to cart → checkout dengan alamat + kurir → **bayar dengan uang nyata** → lihat status
      berubah `paid` → admin input resi → user lihat `shipped` + nomor resi → order jadi `completed`
- [ ] Admin bisa CRUD produk dan update stok
- [ ] Race condition checkout punya test yang lolos
- [ ] CI hijau di ketiga codebase yang masuk scope
- [ ] Nol dead link di web (sekarang minimal 2: `/cart`, `/pet-profile`)

**Jalur kritis terpanjang:** D3 (varian) → skema → cart → checkout → integrasi payment → tracking.
Kalau D3 memutuskan varian masuk, jalur ini melar signifikan karena menyentuh setiap langkah
sesudahnya.
