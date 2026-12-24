import PetCommerceCore
import SwiftUI

// Service bookings (PRD Flow 3): grooming, daycare and vet at the shop, paid on site.

private let bookingKinds = ["grooming", "daycare", "vet"]

/// The UI offers two weeks; the server accepts up to 30 days.
private let daysShown = 14
private let noteMax = 300

private func message(for error: Error, fallback: String) -> String {
    (error as? APIError)?.userMessage ?? fallback
}

/// Services list, filterable by kind.
struct ServicesScreen: View {
    @EnvironmentObject private var store: AppStore

    var onService: (String) -> Void
    var onMyBookings: () -> Void

    @State private var services: [Service]?
    @State private var error: String?
    @State private var kind: String?

    private var shown: [Service] {
        (services ?? []).filter { kind == nil || $0.kind == kind }
    }

    var body: some View {
        PcScreen {
            VStack(alignment: .leading, spacing: 12) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        PcChip(label: "Semua", active: kind == nil) { kind = nil }
                        ForEach(bookingKinds, id: \.self) { candidate in
                            PcChip(label: serviceKindLabel(candidate), active: kind == candidate) {
                                kind = candidate
                            }
                        }
                    }
                }
                .padding(.horizontal, 20)

                if let error {
                    PcErrorBanner(message: error) { Task { await load() } }
                        .padding(.horizontal, 20)
                    Spacer()
                } else if services == nil {
                    ProgressView().frame(maxWidth: .infinity).padding(24)
                    Spacer()
                } else {
                    ScrollView {
                        VStack(spacing: 12) {
                            if shown.isEmpty {
                                PcEmptyState(
                                    title: "Belum ada layanan",
                                    message: "Layanan di kategori ini belum tersedia."
                                )
                            }
                            ForEach(shown) { service in
                                Button { onService(service.id) } label: { card(service) }
                                    .buttonStyle(.plain)
                            }
                            PcSecondaryButton(title: "Lihat booking-ku", action: onMyBookings)
                        }
                        .padding(20)
                    }
                }
            }
        }
        .navigationTitle("Layanan")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private func card(_ service: Service) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(service.kindLabel.uppercased())
                .font(.pc(11, weight: .bold))
                .foregroundColor(PcColor.brand)
            Text(service.name)
                .font(.pc(16, weight: .bold))
                .foregroundColor(PcColor.ink)
            if !service.shopLabel.isEmpty {
                Text(service.shopLabel)
                    .font(.pc(12))
                    .foregroundColor(PcColor.inkMuted)
            }
            if !service.description.isEmpty {
                Text(service.description)
                    .font(.pc(13))
                    .foregroundColor(PcColor.inkMuted)
            }
            Text([
                formatIDR(service.price),
                "\(service.durationMinutes) menit",
                PetType(rawValue: service.petCategory).map { "khusus \($0.label.lowercased())" },
            ].compactMap { $0 }.joined(separator: " · "))
                .font(.pc(13, weight: .bold))
                .foregroundColor(PcColor.ink)
                .padding(.top, 4)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(PcColor.card)
        .clipShape(RoundedRectangle(cornerRadius: 20))
    }

    private func load() async {
        error = nil
        do {
            services = try await store.api.services()
        } catch {
            self.error = message(for: error, fallback: "Layanan belum bisa dimuat.")
        }
    }
}

/// Book one service: pick pet, day and slot. Paid at the shop for now.
struct BookServiceScreen: View {
    @EnvironmentObject private var store: AppStore

    let serviceId: String
    var onAddPet: () -> Void
    var onBooked: () -> Void

    @State private var service: Service?
    @State private var loadError: String?

    private let days = bookingDays(count: daysShown)
    @State private var day: String = bookingDays(count: 1).first ?? ""
    @State private var slots: [Slot]?
    @State private var slotError: String?

    @State private var petId: String?
    @State private var startsAt: String?
    @State private var note = ""
    @State private var busy = false
    @State private var submitError: String?

    private var eligible: [Pet] {
        guard let service else { return [] }
        return store.pets.filter { service.accepts($0) }
    }

    /// One eligible pet needs no choosing.
    private var chosenPet: String? { petId ?? (eligible.count == 1 ? eligible.first?.id : nil) }

    var body: some View {
        PcScreen {
            if let loadError {
                VStack {
                    PcErrorBanner(message: loadError) { Task { await loadService() } }
                    Spacer()
                }
                .padding(20)
            } else if let service {
                form(service)
            } else {
                ProgressView()
            }
        }
        .navigationTitle(service?.name ?? "Booking")
        .navigationBarTitleDisplayMode(.inline)
        .task { await loadService() }
        .task(id: day) { await loadSlots() }
    }

    private func form(_ service: Service) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if let shop = service.partner {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("di \(shop.label)")
                            .font(.pc(13, weight: .bold))
                            .foregroundColor(PcColor.ink)
                        if !shop.address.isEmpty {
                            Text(shop.address)
                                .font(.pc(12))
                                .foregroundColor(PcColor.inkMuted)
                        }
                    }
                }
                Text("\(formatIDR(service.price)) · \(service.durationMinutes) menit · bayar online atau di tempat")
                    .font(.pc(13))
                    .foregroundColor(PcColor.inkMuted)

                section("Hewan")
                if eligible.isEmpty {
                    Text(
                        PetType(rawValue: service.petCategory)
                            .map { "Layanan ini khusus \($0.label.lowercased()). Tambah hewannya dulu." }
                            ?? "Tambah hewanmu dulu buat booking."
                    )
                    .font(.pc(13))
                    .foregroundColor(PcColor.inkMuted)
                    PcSecondaryButton(title: "Tambah hewan", action: onAddPet)
                } else {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(eligible) { pet in
                                PcChip(
                                    label: "\(pet.type?.emoji ?? "🐾") \(pet.name)",
                                    active: chosenPet == pet.id
                                ) { petId = pet.id }
                            }
                        }
                    }
                }

                section("Tanggal")
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(days, id: \.self) { candidate in
                            PcChip(label: formatDayChip(candidate), active: candidate == day) {
                                day = candidate
                            }
                        }
                    }
                }

                section("Jam (WIB)")
                slotPicker

                section("Catatan (opsional)")
                TextField("Misal: bulunya gampang kusut", text: $note, axis: .vertical)
                    .font(.pc(14))
                    .lineLimit(2...5)
                    .padding(12)
                    .background(PcColor.card)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                    .onChange(of: note) { value in
                        if value.count > noteMax { note = String(value.prefix(noteMax)) }
                    }
                Text("\(note.count)/\(noteMax)")
                    .font(.pc(11))
                    .foregroundColor(PcColor.inkMuted)

                if let submitError {
                    PcErrorBanner(message: submitError)
                }

                PcPrimaryButton(
                    title: "Booking sekarang",
                    loading: busy,
                    enabled: chosenPet != nil && startsAt != nil
                ) {
                    Task { await submit() }
                }
                .padding(.top, 8)
            }
            .padding(20)
        }
    }

    @ViewBuilder
    private var slotPicker: some View {
        if let slotError {
            PcErrorBanner(message: slotError) { Task { await loadSlots() } }
        } else if let slots {
            if slots.isEmpty {
                Text("Nggak ada jam tersisa di tanggal ini. Coba tanggal lain.")
                    .font(.pc(13))
                    .foregroundColor(PcColor.inkMuted)
            } else {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 96), spacing: 8)], spacing: 8) {
                    ForEach(slots, id: \.startsAt) { slot in
                        slotButton(slot)
                    }
                }
            }
        } else {
            ProgressView().frame(maxWidth: .infinity)
        }
    }

    private func slotButton(_ slot: Slot) -> some View {
        let label = formatSlotTime(slot.startsAt) ?? slot.startsAt
        let full = slot.available <= 0
        let active = startsAt == slot.startsAt
        return Button { startsAt = slot.startsAt } label: {
            Text(full ? "\(label) · penuh" : label)
                .font(.pc(13, weight: .bold))
                .foregroundColor(active ? .white : (full ? PcColor.border : PcColor.ink))
                .frame(maxWidth: .infinity)
                .padding(.vertical, 10)
                .background(active ? PcColor.brand : PcColor.card)
                .clipShape(Capsule())
        }
        .disabled(full)
    }

    private func section(_ title: String) -> some View {
        Text(title)
            .font(.pc(15, weight: .bold))
            .foregroundColor(PcColor.ink)
            .padding(.top, 8)
    }

    private func loadService() async {
        loadError = nil
        do {
            service = try await store.api.services().first { $0.id == serviceId }
            if service == nil { loadError = "Layanan itu udah nggak tersedia." }
        } catch {
            loadError = message(for: error, fallback: "Layanan belum bisa dimuat.")
        }
    }

    private func loadSlots() async {
        slots = nil
        slotError = nil
        startsAt = nil
        do {
            slots = try await store.api.slots(serviceId: serviceId, date: day)
        } catch {
            slotError = message(for: error, fallback: "Jadwal belum bisa dimuat.")
        }
    }

    private func submit() async {
        guard let pet = chosenPet, let slot = startsAt else { return }
        busy = true
        submitError = nil
        defer { busy = false }
        do {
            _ = try await store.api.createBooking(BookingRequest(
                serviceId: serviceId,
                petId: pet,
                startsAt: slot,
                note: note.trimmingCharacters(in: .whitespacesAndNewlines)
            ))
            onBooked()
        } catch {
            submitError = message(for: error, fallback: "Booking belum berhasil. Coba lagi.")
            // A 409 means the slot filled meanwhile; show fresh counts.
            if case .conflict? = error as? APIError { await loadSlots() }
        }
    }
}

/// The signed-in user's bookings, newest first, with cancel while still confirmed.
struct BookingsScreen: View {
    @EnvironmentObject private var store: AppStore

    var onServices: () -> Void

    @State private var bookings: [Booking]?
    @State private var error: String?
    @State private var cancelling: String?
    @State private var paying: String?
    @State private var openedPayment = false
    @Environment(\.openURL) private var openURL

    var body: some View {
        PcScreen {
            VStack(spacing: 12) {
                if let error {
                    PcErrorBanner(message: error) { Task { await load() } }
                        .padding(.horizontal, 20)
                }
                if openedPayment {
                    // Midtrans confirms to the server, not the app, so the customer checks back.
                    PcSecondaryButton(title: "Udah bayar, cek status") { Task { await load() } }
                        .padding(.horizontal, 20)
                }
                if let bookings {
                    if bookings.isEmpty {
                        PcEmptyState(
                            title: "Belum ada booking",
                            message: "Booking grooming, daycare, atau klinik bakal muncul di sini.",
                            actionLabel: "Lihat layanan",
                            onAction: onServices
                        )
                        Spacer()
                    } else {
                        ScrollView {
                            VStack(spacing: 12) {
                                ForEach(bookings) { card($0) }
                            }
                            .padding(20)
                        }
                    }
                } else if error == nil {
                    ProgressView().frame(maxWidth: .infinity).padding(24)
                    Spacer()
                } else {
                    Spacer()
                }
            }
        }
        .navigationTitle("Booking-ku")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private func card(_ booking: Booking) -> some View {
        let colors: (Color, Color) = {
            switch booking.status {
            case "cancelled": return (PcColor.peach, PcColor.coral)
            case "completed": return (PcColor.mint, PcColor.mintInk)
            default: return (PcColor.brandSoft, PcColor.brand)
            }
        }()
        return VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .top) {
                Text(booking.service?.name ?? "Layanan")
                    .font(.pc(15, weight: .bold))
                    .foregroundColor(PcColor.ink)
                Spacer()
                Text(booking.statusLabel)
                    .font(.pc(11, weight: .bold))
                    .foregroundColor(colors.1)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 4)
                    .background(colors.0)
                    .clipShape(Capsule())
            }
            Text([
                formatSlotDate(booking.startsAt),
                formatSlotTime(booking.startsAt).map { "\($0) WIB" },
            ].compactMap { $0 }.joined(separator: " · "))
                .font(.pc(13))
                .foregroundColor(PcColor.ink)
            if let shop = booking.service?.shopLabel, !shop.isEmpty {
                Text(shop)
                    .font(.pc(12))
                    .foregroundColor(PcColor.inkMuted)
            }
            Text([booking.pet?.name, formatIDR(booking.price), booking.isPaid ? "Lunas" : "belum dibayar"]
                .compactMap { $0 }
                .joined(separator: " · "))
                .font(.pc(12, weight: booking.isPaid ? .bold : .regular))
                .foregroundColor(booking.isPaid ? PcColor.mintInk : PcColor.inkMuted)
            if booking.status == "confirmed", let vaccine = booking.vaccineLabel {
                Text(vaccine)
                    .font(.pc(12, weight: .bold))
                    .foregroundColor(booking.vaccineStatus == "active" ? PcColor.mintInk : PcColor.coral)
            }
            if !booking.note.isEmpty {
                Text("“\(booking.note)”")
                    .font(.pc(12))
                    .foregroundColor(PcColor.inkMuted)
            }
            // Shop orders collected at this visit ("Ambil sekalian grooming").
            let pickupItems = booking.pickupOrders.flatMap(\.items)
            if booking.canPickup(), !pickupItems.isEmpty {
                Text("Diambil saat datang: " + pickupItems
                    .map { "\($0.quantity)× \($0.productName.isEmpty ? "Produk" : $0.productName)" }
                    .joined(separator: ", "))
                    .font(.pc(12, weight: .bold))
                    .foregroundColor(PcColor.brand)
            }
            if booking.canPay() {
                PcPrimaryButton(title: "Bayar sekarang", loading: paying == booking.id) {
                    Task { await pay(booking.id) }
                }
                .padding(.top, 6)
            }
            if booking.isPaid && booking.status == "confirmed" {
                Text("Sudah dibayar. Mau batal? Hubungi toko untuk refund.")
                    .font(.pc(12))
                    .foregroundColor(PcColor.inkMuted)
            }
            if booking.canCancel() {
                PcSecondaryButton(title: cancelling == booking.id ? "Membatalkan…" : "Batalkan") {
                    Task { await cancel(booking.id) }
                }
                .disabled(cancelling != nil)
                .padding(.top, 6)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(PcColor.card)
        .clipShape(RoundedRectangle(cornerRadius: 20))
    }

    private func load() async {
        error = nil
        do {
            bookings = try await store.api.bookings()
        } catch {
            self.error = message(for: error, fallback: "Booking-mu belum bisa dimuat.")
        }
    }

    private func pay(_ id: String) async {
        paying = id
        defer { paying = nil }
        do {
            let session = try await store.api.payBooking(id: id)
            if let url = URL(string: session.redirectUrl) {
                openedPayment = true
                openURL(url)
            }
        } catch APIError.unavailable {
            self.error = "Pembayaran online belum diatur di server ini. Bayar di tempat dulu, ya."
        } catch {
            self.error = message(for: error, fallback: "Pembayaran gagal dimulai.")
        }
    }

    private func cancel(_ id: String) async {
        cancelling = id
        defer { cancelling = nil }
        do {
            try await store.api.cancelBooking(id: id)
            await load()
        } catch {
            self.error = message(for: error, fallback: "Booking belum bisa dibatalkan.")
        }
    }
}
