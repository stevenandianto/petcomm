import PetCommerceCore
import SwiftUI

/// Stand-in for a product photograph.
///
/// `web/public/` is empty and no product row carries an image URL, so all three clients
/// render a deterministic gradient derived from the product id. Deterministic matters: a
/// random gradient would change on every scroll, which reads as a loading bug.
struct ProductVisual: View {
    let seed: String
    var label: String?

    private static let palettes: [[Color]] = [
        [Color(red: 0.97, green: 0.65, blue: 0.36), Color(red: 0.95, green: 0.41, blue: 0.24)],
        [Color(red: 0.85, green: 0.73, blue: 0.55), Color(red: 0.73, green: 0.54, blue: 0.31)],
        [Color(red: 0.81, green: 0.91, blue: 0.85), Color(red: 0.56, green: 0.78, blue: 0.65)],
        [Color(red: 0.98, green: 0.87, blue: 0.83), Color(red: 0.95, green: 0.71, blue: 0.60)],
        [Color(red: 0.75, green: 0.75, blue: 1.00), Color(red: 0.54, green: 0.55, blue: 0.94)],
        [Color(red: 0.96, green: 0.77, blue: 0.19), Color(red: 0.88, green: 0.63, blue: 0.02)],
    ]

    private var palette: [Color] {
        // A stable, non-negative index. Swift's String.hashValue is seeded per process,
        // so it would give a different gradient on every launch; summing UTF-8 bytes is
        // stable across launches and platforms.
        let sum = seed.utf8.reduce(0) { ($0 + Int($1)) % 4096 }
        return Self.palettes[sum % Self.palettes.count]
    }

    var body: some View {
        ZStack(alignment: .bottomLeading) {
            LinearGradient(colors: palette, startPoint: .topLeading, endPoint: .bottomTrailing)
            if let label, !label.isEmpty {
                Text(label.uppercased())
                    .font(.system(size: 10, weight: .bold))
                    .foregroundColor(.white.opacity(0.85))
                    .padding(10)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }
}

/// Circular pet avatar; falls back to the species emoji when there is no photo.
struct PetAvatar: View {
    let photoUrl: String?
    let emoji: String
    var size: CGFloat = 44

    var body: some View {
        ZStack {
            Circle().fill(PcColor.peach)
            if let url = absoluteURL(photoUrl, apiBaseURL: ApiConfiguration.baseURL) {
                AsyncImage(url: url) { phase in
                    if let image = phase.image {
                        image.resizable().scaledToFill()
                    } else {
                        Text(emoji).font(.system(size: size / 2))
                    }
                }
            } else {
                Text(emoji).font(.system(size: size / 2))
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
    }
}

/// Catalog card (slides 32, 33).
///
/// The design's wishlist heart is absent: there is no wishlist endpoint, and on the web
/// the same heart sat inside the card's tap target, so tapping it navigated to the product
/// instead — a control that lied twice. Add-to-cart takes its place.
struct ProductCardView: View {
    let product: Product
    var inCart: Int = 0
    let onAdd: (() -> Void)?

    private var soldOut: Bool { product.stock <= 0 }
    private var maxed: Bool { inCart >= product.stock }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ProductVisual(seed: product.id, label: product.category)
                .aspectRatio(1, contentMode: .fit)

            Text(product.brand.uppercased())
                .font(.system(size: 10, weight: .bold))
                .foregroundColor(PcColor.inkMuted)

            Text(product.name)
                .font(.system(size: 14, weight: .bold))
                .foregroundColor(PcColor.ink)
                .lineLimit(2)

            HStack(alignment: .bottom) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(formatIDR(product.price))
                        .font(.system(size: 15, weight: .heavy))
                        .foregroundColor(PcColor.ink)
                    // Shown only when the API returned one; a hardcoded five stars was
                    // among the fake-data problems cleaned out of the web PDP.
                    if product.rating > 0 {
                        Text(String(format: "★ %.1f · %d", product.rating, product.reviewCount))
                            .font(.system(size: 11))
                            .foregroundColor(PcColor.inkMuted)
                    }
                }
                Spacer()
                if let onAdd {
                    Button(action: onAdd) {
                        Image(systemName: "plus")
                            .font(.system(size: 14, weight: .bold))
                            .foregroundColor(soldOut || maxed ? PcColor.brand : .white)
                            .frame(width: 34, height: 34)
                            .background(soldOut || maxed ? PcColor.brandSoft : PcColor.brand)
                            .clipShape(Circle())
                    }
                    .disabled(soldOut || maxed)
                    .accessibilityLabel("Add \(product.name) to cart")
                }
            }

            if soldOut {
                Text("Sold out")
                    .font(.system(size: 11, weight: .bold))
                    .foregroundColor(PcColor.coral)
            } else if product.stock <= 5 {
                Text("Only \(product.stock) left")
                    .font(.system(size: 11))
                    .foregroundColor(PcColor.coral)
            }
        }
        .padding(10)
        .background(PcColor.card)
        .clipShape(RoundedRectangle(cornerRadius: 20))
    }
}

/// Quantity stepper (slide 35). At quantity 1 the minus becomes a delete.
struct QtyStepper: View {
    let quantity: Int
    let max: Int
    let onChange: (Int) -> Void

    var body: some View {
        HStack(spacing: 4) {
            Button {
                onChange(quantity - 1)
            } label: {
                Image(systemName: quantity <= 1 ? "trash" : "minus")
                    .font(.system(size: 13, weight: .bold))
                    .foregroundColor(PcColor.ink)
                    .frame(width: 30, height: 30)
            }
            .accessibilityLabel(quantity <= 1 ? "Remove item" : "Decrease quantity")

            Text("\(quantity)")
                .font(.system(size: 14, weight: .bold))
                .foregroundColor(PcColor.ink)
                .frame(minWidth: 20)

            Button {
                onChange(quantity + 1)
            } label: {
                Image(systemName: "plus")
                    .font(.system(size: 13, weight: .bold))
                    .foregroundColor(quantity < max ? PcColor.ink : PcColor.inkMuted)
                    .frame(width: 30, height: 30)
            }
            // Capped at stock, so the cart can never ask for more than exists.
            .disabled(quantity >= max)
            .accessibilityLabel("Increase quantity")
        }
        .background(PcColor.cream)
        .clipShape(RoundedRectangle(cornerRadius: 12))
    }
}

struct StatusBadge: View {
    let status: OrderStatus

    private var appearance: (String, Color, Color) {
        switch status {
        case .waitingForPayment: return ("AWAITING PAYMENT", PcColor.gold, PcColor.ink)
        case .paid: return ("PAID · PROCESSING", PcColor.brandSoft, PcColor.brand)
        case .shipped: return ("SHIPPED", PcColor.mint, Color(red: 0.08, green: 0.32, blue: 0.18))
        case .completed: return ("COMPLETED", PcColor.mint, Color(red: 0.08, green: 0.32, blue: 0.18))
        case .cancelled: return ("CANCELLED", PcColor.peach, PcColor.coral)
        // A status this build does not know. Showing the raw value would leak an
        // internal name; "processing" is honest and non-committal.
        case .unknown: return ("PROCESSING", PcColor.cream, PcColor.inkMuted)
        }
    }

    var body: some View {
        let (label, background, foreground) = appearance
        Text(label)
            .font(.system(size: 10, weight: .bold))
            .foregroundColor(foreground)
            .padding(.horizontal, 10)
            .padding(.vertical, 4)
            .background(background)
            .clipShape(Capsule())
    }
}

/// Chip used by every filter row, so pet and category filters cannot drift apart.
struct PcChip: View {
    let label: String
    let active: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label)
                .font(.system(size: 13, weight: .bold))
                .foregroundColor(active ? .white : PcColor.ink)
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .background(active ? PcColor.brand : PcColor.card)
                .clipShape(Capsule())
        }
    }
}

struct PcEmptyState: View {
    let title: String
    // Not named `body`: that is `View`'s own requirement, and shadowing it here is a
    // compile error rather than a style question.
    let message: String
    var actionLabel: String?
    var onAction: (() -> Void)?

    var body: some View {
        VStack(spacing: 8) {
            Text("🐾").font(.system(size: 40))
            Text(title)
                .font(.system(size: 18, weight: .bold))
                .foregroundColor(PcColor.ink)
            Text(message)
                .font(.system(size: 14))
                .foregroundColor(PcColor.inkMuted)
                .multilineTextAlignment(.center)
            if let actionLabel, let onAction {
                PcPrimaryButton(title: actionLabel, action: onAction)
                    .padding(.top, 12)
            }
        }
        .padding(24)
    }
}

/// Search field that submits on the keyboard action (slides 32, 33).
///
/// Submit-driven rather than search-as-you-type: the backend has no pagination and runs
/// three ILIKE comparisons per row, so a request per keystroke is a table scan per
/// keystroke.
struct PcSearchBar: View {
    @State private var query: String
    let onSubmit: (String) -> Void

    init(initialQuery: String = "", onSubmit: @escaping (String) -> Void) {
        self._query = State(initialValue: initialQuery)
        self.onSubmit = onSubmit
    }

    var body: some View {
        HStack {
            Image(systemName: "magnifyingglass").foregroundColor(PcColor.inkMuted)
            TextField("Search \"salmon kibble\", \"feather wand\"…", text: $query)
                .font(.system(size: 14))
                .submitLabel(.search)
                .onSubmit { onSubmit(query.trimmingCharacters(in: .whitespaces)) }
                .autocorrectionDisabled()
            if !query.isEmpty {
                Button {
                    query = ""
                    onSubmit("")
                } label: {
                    Image(systemName: "xmark.circle.fill").foregroundColor(PcColor.inkMuted)
                }
                .accessibilityLabel("Clear search")
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .background(PcColor.card)
        .clipShape(Capsule())
    }
}

/// A screen background that matches the launch window, so there is no cream-to-white flash.
struct PcScreen<Content: View>: View {
    @ViewBuilder let content: Content

    var body: some View {
        ZStack {
            PcColor.cream.ignoresSafeArea()
            content
        }
    }
}
