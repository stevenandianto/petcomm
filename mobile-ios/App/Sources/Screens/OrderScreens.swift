import PetCommerceCore
import SwiftUI
// UIPasteboard, for the copyable tracking number. SwiftUI does not re-export UIKit.
import UIKit

private enum OrderTab: String, CaseIterable {
    case active, completed, cancelled

    var label: String { rawValue.capitalized }
}

/// Mobile · Order tracking, list view (slide 39). Tabs carry a count, as on the slide.
struct OrdersScreen: View {
    @EnvironmentObject private var store: AppStore

    var onOrder: (String) -> Void
    var onBrowse: () -> Void

    @State private var orders: [Order]?
    @State private var error: String?
    @State private var tab: OrderTab = .active

    private func orders(in tab: OrderTab) -> [Order] {
        guard let orders else { return [] }
        switch tab {
        case .active: return orders.filter(\.isActive)
        case .completed: return orders.filter { $0.status == .completed }
        case .cancelled: return orders.filter { $0.status == .cancelled }
        }
    }

    var body: some View {
        PcScreen {
            VStack(alignment: .leading, spacing: 12) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(OrderTab.allCases, id: \.self) { candidate in
                            let count = orders == nil ? nil : orders(in: candidate).count
                            PcChip(
                                label: candidate.label + (count.map { " \($0)" } ?? ""),
                                active: candidate == tab
                            ) { tab = candidate }
                        }
                    }
                }
                .padding(.horizontal, 20)

                if let error {
                    PcErrorBanner(message: error) { Task { await load() } }
                        .padding(.horizontal, 20)
                } else if orders == nil {
                    ProgressView().frame(maxWidth: .infinity).padding(24)
                } else if orders(in: tab).isEmpty {
                    PcEmptyState(
                        title: emptyTitle,
                        message: "Pesananmu bakal muncul di sini dengan status terbaru.",
                        actionLabel: tab == .active ? "Lihat katalog" : nil,
                        onAction: tab == .active ? onBrowse : nil
                    )
                } else {
                    ScrollView {
                        VStack(spacing: 12) {
                            ForEach(orders(in: tab)) { order in
                                Button { onOrder(order.id) } label: { card(order) }
                                    .buttonStyle(.plain)
                            }
                        }
                        .padding(20)
                    }
                }

                Spacer()
            }
        }
        .navigationTitle("Pesanan")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private var emptyTitle: String {
        switch tab {
        case .active: return "Belum ada pesanan aktif"
        case .completed: return "Belum ada yang selesai"
        case .cancelled: return "Nggak ada pesanan dibatalkan"
        }
    }

    private func card(_ order: Order) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text("#" + order.id.prefix(8).uppercased())
                    .font(.pc(14, weight: .bold))
                    .foregroundColor(PcColor.ink)
                Spacer()
                StatusBadge(status: order.status)
            }
            if let created = formatShortDateTime(order.createdAt) {
                Text(created).font(.pc(12)).foregroundColor(PcColor.inkMuted)
            }
            Text("\(order.items.reduce(0) { $0 + $1.quantity }) barang · \(formatIDR(order.totalAmount))")
                .font(.pc(13))
                .foregroundColor(PcColor.ink)
            if !order.trackingNumber.isEmpty {
                Text("\(order.courier) · \(order.trackingNumber)")
                    .font(.pc(12, weight: .bold))
                    .foregroundColor(PcColor.brand)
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
            orders = try await store.api.orders()
        } catch let apiError as APIError {
            error = apiError.userMessage
        } catch {
            self.error = "Pesananmu belum bisa dimuat."
        }
    }
}

/// Mobile · Order detail with status timeline (slide 39).
///
/// The timeline has four real steps plus a terminal cancelled path. The slide also shows
/// "Packed by warehouse" and "Out for delivery"; both are omitted because nothing feeds
/// them — there is no warehouse integration and no courier tracking feed — so they would be
/// steps that never light up. Each step shows a real timestamp or none: the order carries a
/// nullable column per transition, and an invented time is worse than a blank.
struct OrderDetailScreen: View {
    @EnvironmentObject private var store: AppStore

    let orderId: String

    @State private var order: Order?
    @State private var error: String?
    @State private var busy = false
    @State private var copied = false

    var body: some View {
        PcScreen {
            if let error {
                VStack {
                    PcErrorBanner(message: error) { Task { await load() } }
                    Spacer()
                }
                .padding(20)
            } else if let order {
                VStack(spacing: 0) {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 16) {
                            StatusBadge(status: order.status)

                            if !order.trackingNumber.isEmpty {
                                tracking(order)
                            }

                            Timeline(order: order)

                            section("Pengiriman") {
                                Text(order.recipientName)
                                    .font(.pc(13))
                                    .foregroundColor(PcColor.ink)
                                Text([order.addressLine, order.city, order.postalCode]
                                    .filter { !$0.isEmpty }
                                    .joined(separator: ", "))
                                    .font(.pc(13))
                                    .foregroundColor(PcColor.inkMuted)
                                Text(order.phone)
                                    .font(.pc(13))
                                    .foregroundColor(PcColor.inkMuted)
                            }

                            section("Pembayaran") {
                                line("Produk", formatIDR(order.productsTotal))
                                line("Ongkir", formatIDR(order.shippingCost))
                                HStack {
                                    Text("Total")
                                        .font(.pc(15, weight: .heavy))
                                        .foregroundColor(PcColor.ink)
                                    Spacer()
                                    Text(formatIDR(order.totalAmount))
                                        .font(.pc(15, weight: .heavy))
                                        .foregroundColor(PcColor.ink)
                                }
                            }
                        }
                        .padding(20)
                    }

                    // The buyer confirms delivery — they are the only party here who knows
                    // the parcel arrived. Offered only when the order has shipped, which is
                    // also what the server enforces.
                    if order.status == .shipped {
                        VStack {
                            PcPrimaryButton(title: "Pesanan sudah diterima", loading: busy) {
                                Task { await confirmReceived() }
                            }
                        }
                        .padding(16)
                        .background(PcColor.card)
                    } else if order.status == .waitingForPayment {
                        Text("Pesanan ini masih menunggu pembayaran.")
                            .font(.pc(13))
                            .foregroundColor(PcColor.inkMuted)
                            .frame(maxWidth: .infinity)
                            .padding(16)
                            .background(PcColor.card)
                    }
                }
            } else {
                ProgressView()
            }
        }
        .navigationTitle(order.map { "#" + $0.id.prefix(8).uppercased() } ?? "Pesanan")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private func tracking(_ order: Order) -> some View {
        Button {
            // Copyable, as on the slide: a tracking number that has to be retyped into a
            // courier's site is friction for no reason.
            UIPasteboard.general.string = order.trackingNumber
            copied = true
        } label: {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(order.courier.isEmpty ? "Kurir" : order.courier)
                        .font(.pc(12))
                        .foregroundColor(PcColor.inkMuted)
                    Text(order.trackingNumber)
                        .font(.pc(15, weight: .bold))
                        .foregroundColor(PcColor.ink)
                }
                Spacer()
                Text(copied ? "Tersalin" : "Salin")
                    .font(.pc(13, weight: .bold))
                    .foregroundColor(PcColor.brand)
            }
            .padding(14)
            .background(PcColor.card)
            .clipShape(RoundedRectangle(cornerRadius: 16))
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder
    private func section<Content: View>(
        _ title: String,
        @ViewBuilder content: () -> Content
    ) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.pc(15, weight: .bold)).foregroundColor(PcColor.ink)
            content()
        }
    }

    private func line(_ label: String, _ value: String) -> some View {
        HStack {
            Text(label).font(.pc(13)).foregroundColor(PcColor.inkMuted)
            Spacer()
            Text(value).font(.pc(13)).foregroundColor(PcColor.ink)
        }
    }

    private func load() async {
        error = nil
        do {
            order = try await store.api.order(id: orderId)
        } catch let apiError as APIError {
            error = apiError.userMessage
        } catch {
            self.error = "Pesanan belum bisa dimuat."
        }
    }

    private func confirmReceived() async {
        busy = true
        defer { busy = false }
        do {
            try await store.api.confirmReceived(orderId: orderId)
            await load()
        } catch let apiError as APIError {
            error = apiError.userMessage
        } catch {
            self.error = "Pesanan belum bisa dikonfirmasi."
        }
    }
}

private struct Timeline: View {
    let order: Order

    private struct Step {
        let label: String
        let at: String?
        let done: Bool
    }

    private var steps: [Step] {
        if order.status == .cancelled {
            return [
                Step(label: "Pesanan dibuat", at: formatShortDateTime(order.createdAt), done: true),
                Step(
                    label: "Dibatalkan, stok dilepas",
                    at: formatShortDateTime(order.cancelledAt),
                    done: true
                ),
            ]
        }
        return [
            Step(label: "Pesanan dibuat", at: formatShortDateTime(order.createdAt), done: true),
            Step(
                label: "Pembayaran diterima",
                at: formatShortDateTime(order.paidAt),
                done: order.paidAt != nil
            ),
            Step(
                label: "Dikirim",
                at: formatShortDateTime(order.shippedAt),
                done: order.shippedAt != nil
            ),
            Step(
                label: "Diterima",
                at: formatShortDateTime(order.completedAt),
                done: order.completedAt != nil
            ),
        ]
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(steps.enumerated()), id: \.offset) { index, step in
                HStack(alignment: .top, spacing: 12) {
                    VStack(spacing: 0) {
                        Circle()
                            .fill(dotColour(index: index, step: step))
                            .frame(width: 14, height: 14)
                        if index < steps.count - 1 {
                            Rectangle()
                                .fill(steps[index + 1].done ? PcColor.brand : PcColor.brandSoft)
                                .frame(width: 2, height: 36)
                        }
                    }
                    VStack(alignment: .leading, spacing: 1) {
                        Text(step.label)
                            .font(.pc(14, weight: step.done ? .bold : .regular))
                            .foregroundColor(step.done ? PcColor.ink : PcColor.inkMuted)
                        // Blank rather than a guess when the transition has not happened.
                        if let at = step.at {
                            Text(at).font(.pc(12)).foregroundColor(PcColor.inkMuted)
                        }
                    }
                    Spacer()
                }
            }
        }
    }

    private func dotColour(index: Int, step: Step) -> Color {
        if order.status == .cancelled && index > 0 { return PcColor.coral }
        return step.done ? PcColor.brand : PcColor.brandSoft
    }
}

/// Profile — the fifth tab.
///
/// Not in the design deck (the slides show the tab but never the screen), so this is a
/// deliberate minimum: who you are, your pets, and a way out. The admin panel is not
/// reachable from here even for an admin account — it is a web surface, and the role is
/// granted out of band.
struct ProfileScreen: View {
    @EnvironmentObject private var store: AppStore

    var onEditPet: (String) -> Void
    var onAddPet: () -> Void
    var onServices: () -> Void
    var onBookings: () -> Void
    var onPassport: () -> Void

    var body: some View {
        PcScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if let user = store.user {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(user.name)
                                .font(.pc(20, weight: .heavy))
                                .foregroundColor(PcColor.ink)
                            Text(user.email)
                                .font(.pc(13))
                                .foregroundColor(PcColor.inkMuted)
                            if !user.phone.isEmpty {
                                Text(user.phone)
                                    .font(.pc(13))
                                    .foregroundColor(PcColor.inkMuted)
                            }
                            if !user.city.isEmpty {
                                Text(user.city)
                                    .font(.pc(13))
                                    .foregroundColor(PcColor.inkMuted)
                            }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(16)
                        .background(PcColor.card)
                        .clipShape(RoundedRectangle(cornerRadius: 20))
                    }

                    HStack {
                        Text("Hewanmu")
                            .font(.pc(16, weight: .bold))
                            .foregroundColor(PcColor.ink)
                        Spacer()
                        Button("+ Tambah", action: onAddPet)
                            .font(.pc(14, weight: .bold))
                            .foregroundColor(PcColor.brand)
                    }

                    if store.pets.isEmpty {
                        Text("Belum ada hewan. Tambah satu biar katalognya pas buatmu.")
                            .font(.pc(13))
                            .foregroundColor(PcColor.inkMuted)
                    } else {
                        ForEach(store.pets) { pet in
                            Button { onEditPet(pet.id) } label: {
                                HStack(spacing: 12) {
                                    PetAvatar(
                                        photoUrl: pet.photoUrl,
                                        emoji: pet.type?.emoji ?? "🐾"
                                    )
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(pet.name)
                                            .font(.pc(15, weight: .bold))
                                            .foregroundColor(PcColor.ink)
                                        Text([
                                            pet.type?.label,
                                            pet.breed.isEmpty ? nil : pet.breed,
                                            pet.ageYears > 0 ? "\(pet.ageYears) thn" : nil,
                                        ]
                                        .compactMap { $0 }
                                        .joined(separator: " · "))
                                            .font(.pc(12))
                                            .foregroundColor(PcColor.inkMuted)
                                    }
                                    Spacer()
                                }
                                .padding(12)
                                .background(PcColor.card)
                                .clipShape(RoundedRectangle(cornerRadius: 16))
                            }
                            .buttonStyle(.plain)
                        }
                    }

                    Text("Layanan")
                        .font(.pc(16, weight: .bold))
                        .foregroundColor(PcColor.ink)
                        .padding(.top, 8)
                    profileLink("Booking grooming, daycare, klinik", action: onServices)
                    profileLink("Booking-ku", action: onBookings)
                    profileLink("Pet Passport (vaksin & obat)", action: onPassport)

                    PcSecondaryButton(title: "Keluar") {
                        Task { await store.signOut() }
                    }
                    .padding(.top, 8)

                    // Honest about what signing out does and does not do: the JWT stays
                    // valid server-side until it expires — there is no denylist yet.
                    Text("Keluar dari perangkat ini. Keranjangmu tetap tersimpan.")
                        .font(.pc(11))
                        .foregroundColor(PcColor.inkMuted)
                }
                .padding(20)
            }
        }
        .navigationTitle("Profil")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func profileLink(_ title: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack {
                Text(title)
                    .font(.pc(15, weight: .bold))
                    .foregroundColor(PcColor.ink)
                Spacer()
                Image(systemName: "chevron.right").foregroundColor(PcColor.brand)
            }
            .padding(16)
            .background(PcColor.card)
            .clipShape(RoundedRectangle(cornerRadius: 16))
        }
        .buttonStyle(.plain)
    }
}
