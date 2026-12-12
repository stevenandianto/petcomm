# ProductTile

One product in the local Marketplace grid or in the post-booking cross-sell row.

- `pickupWithGrooming` shows the *Ambil saat grooming* badge in `accent` with ink text. Use it only when the product comes from the same partner as an active grooming booking.
- The name is clamped to two lines. Always show the seller (partner) under it, because the Marketplace is hyperlocal.
- Prices use `Rp 289.000` format. Strike-through and discount badges are out of scope (no flash sales).
- Two columns on mobile; the tile is 176px wide.
- Pass `onOpen` to make the photo and name open the product detail page. Every Marketplace listing should have one, because buyers need the full description, photos and variants before they buy.
- **Consumer provides:** name, partner, price, an optional image URL, `onAdd` and `onOpen`.
