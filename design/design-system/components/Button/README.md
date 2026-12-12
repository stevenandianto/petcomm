# Button

Triggers an action such as booking, paying or adding to the cart.

- **primary** (`brand`): only one per screen, for the thing the screen is for: *Booking sekarang*, *Bayar*, *Simpan ke Passport*.
- **secondary** (outlined): alternatives next to a primary, or actions inside cards (*+ Keranjang*).
- **ghost**: low-emphasis actions such as *Batal* or *Lihat semua*.
- **danger**: destructive actions only (*Batalkan booking*). Always confirm first.
- Labels are verb-first, in Bahasa Indonesia and sentence case: *Pilih jadwal*, not *OK* or *PILIH JADWAL*.
- `md` (48px) is the default on mobile. Use `sm` (36px) only inside cards. Use `block` for the sticky bottom CTA on booking and checkout.
- **Consumer provides:** the label and `onClick`. Pass `disabled` with a reason shown nearby (e.g. *Slot penuh*).
