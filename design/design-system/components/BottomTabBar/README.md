# BottomTabBar

The main navigation for the consumer PWA, with four fixed tabs: Beranda, Layanan, Belanja and Passport.

- Tabs and order are fixed to the four MVP modules. Don't add a fifth; Profile lives in the Home header.
- The active tab is `brand`, inactive tabs are `ink-muted`, and the active tab sets `aria-current="page"`.
- `badges` shows small counts in `accent` (e.g. cart items on Belanja). Use counts only, never dots without numbers.
- Pin it to the bottom of the viewport and add the safe-area inset on iOS.
- **Consumer provides:** `active` + `onChange` (or `defaultActive`) and optional `badges`.
