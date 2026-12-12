# PetPassportCard

A digital health summary for one pet: identity, vaccine and parasite-treatment status, and boarding eligibility.

- The header badge is computed. It shows *Layak boarding* when no vaccine has expired and *Belum layak* otherwise. This card is attached to pet hotel and vet bookings.
- Each row shows the item, its valid-until date and a status (`valid` *Aktif*, `due` *Segera*, `expired` *Kedaluwarsa*). The app decides what counts as "due" (suggested: within 14 days).
- The card ground is `brand-soft` so the Passport stands apart from booking and shop cards.
- The avatar is the pet's initial until photo upload exists.
- **Consumer provides:** name, species, breed, weight (`4,2 kg`), vaccines and optional allergies.
