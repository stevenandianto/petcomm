# PetCommerce design

Snapshot of the PetCommerce design work made in Claude (December 2026).

| Folder | What | Live version |
| --- | --- | --- |
| `design-system/` | Brand book (`README.md`, current), plus older tokens and React 18 components (`components/bundle.js`, `bundle.css`, `index.d.ts`) still on the previous violet system | Claude Doc *PetCommerce design system foundations* (confirmed 13 Dec 2026) |
| `prototype/` | Older mobile prototype (iOS and Android) plus the three home-screen colour tests (violet, pastel green, pastel cream) | https://claude.ai/code/artifact/8bf776c4-45e2-495a-b4bf-9a0aac0a7d71 |

## Notes

- The foundations doc is the source of truth for colour, type, spacing and components. `design-system/README.md` follows it. `tokens.json`, `design-system.json`, the React bundle and `prototype/` are older copies and still need to be regenerated.
- `prototype/*.dc.html` are Design canvas artboards. They run inside the canvas editor, not as standalone pages. Image paths like `/_blob/<id>` point at the canvas's asset store and do not resolve outside it.
- `prototype/ds/petcommerce/` is the canvas's installed copy of the design system.
- To use the components in `web/`, load `design-system/components/bundle.css` and `bundle.js` after React 18; they expose `window.PetCommerce`. Their token values (`design-system/tokens.json`) are the older violet set, so take colours and fonts from `design-system/README.md`.
- Brand colour is purple `brand/500` `#7B3FE4`, with pastel mint and cream; one typeface, Plus Jakarta Sans. Product packaging is illustrated because the product brands are fictional.
- Product positioning follows PRD v2.1: shopping first, one mobile app design for iOS and Android, partner web dashboard.
