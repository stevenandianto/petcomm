# TimeSlotPicker

A grid of real-time arrival slots for grooming, daycare and vet bookings. It's a radio group, so only one slot can be picked.

- Four columns on mobile. Every slot is at least 44px tall.
- Unavailable slots stay visible but disabled and struck through, so the user can see the day is busy rather than empty.
- The selected slot is filled with `brand`.
- Use 24-hour times with a dot: `14.00`.
- **Consumer provides:** `slots` (`{ time, available }`), and either `value` + `onChange` or `defaultValue`. Put the date picker above it.
