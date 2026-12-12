# PetCommerce design

Snapshot of the PetCommerce design work made in Claude (December 2026).

| Folder | What | Live version |
| --- | --- | --- |
| `design-system/` | Tokens, brand book (`README.md`) and React 18 components (`components/bundle.js`, `bundle.css`, `index.d.ts`) | https://claude.ai/code/artifact/2a607908-035a-45a8-81db-035e399f5d02 |
| `prototype/` | Mobile prototype (iOS and Android) plus the three home-screen colour tests (violet, pastel green, pastel cream) | https://claude.ai/code/artifact/8bf776c4-45e2-495a-b4bf-9a0aac0a7d71 |

## Notes

- The live artifacts are the source of truth. This folder is a copy; re-export it after design changes.
- `prototype/*.dc.html` are Design canvas artboards. They run inside the canvas editor, not as standalone pages. Image paths like `/_blob/<id>` point at the canvas's asset store and do not resolve outside it.
- `prototype/ds/petcommerce/` is the canvas's installed copy of the design system.
- To use the components in `web/`, load `design-system/components/bundle.css` and `bundle.js` after React 18; they expose `window.PetCommerce`. Token values are in `design-system/tokens.json`.
- Brand colour is violet (`brand`). Product packaging is illustrated because the product brands are fictional.
