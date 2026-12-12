# BookingCard

Shows one service booking and where it is in its lifecycle. Used on Home (*Status Booking Aktif*) and in the bookings list.

- `status` sets both the label and the colour. The labels are fixed:
  `unpaid` → *Menunggu pembayaran* (warning), `checkin` → *Check-in*, `inprogress` → *Sedang dirawat* (progress), `ready` → *Siap dijemput* (success), `done` → *Selesai*.
- One action at most, as a `Button size="sm"`. For `unpaid` it's *Bayar sekarang*; for `ready` it's *Lihat e-ticket*.
- When the status is `ready` and the partner sells products, show the Marketplace cross-sell directly below the card.
- **Consumer provides:** partner, service, pet, date (`12 Des 2026`), time (`14.00`), status, price (a number, formatted as Rp) and an optional action.
