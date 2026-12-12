# Chip

A toggle for filters and quick choices: service category, pet type, distance.

- Selected chips use the `brand-soft` fill with a `brand` border, and set `aria-pressed`.
- Keep labels to one or two words.
- Use a horizontally scrolling row on mobile. Don't wrap more than two lines.
- **Consumer provides:** `selected` state and `onClick`. The chip doesn't manage its own state.
