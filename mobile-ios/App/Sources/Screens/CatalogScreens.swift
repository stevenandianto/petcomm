import PetCommerceCore
import SwiftUI

private let grid = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]

/// Mobile · Personalised home (slide 32).
///
/// Hero, section heading and grid are all scoped to the active pet — that personalisation
/// is the UVP (FR-1.3), so the pet's own `petType` drives the catalog query rather than a
/// hardcoded "cat".
///
/// Three things on the slide are absent by decision: the promo bar's "Free shipping over
/// Rp250.000" (no free-shipping rule exists anywhere in the backend — shipping is always
/// charged), "Subscribe & save" (no recurring orders) and the vet-on-call banner (no such
/// product). Promising a price that will not be honoured is worse than a shorter header.
struct HomeScreen: View {
    @EnvironmentObject private var store: AppStore

    var onProduct: (String) -> Void
    var onSearch: (String) -> Void
    var onBrowse: (ProductCategory?) -> Void
    var onAddPet: () -> Void

    @State private var products: [Product]?
    @State private var error: String?

    private var activePet: Pet? { store.activePet }
    private var petType: PetType? { activePet?.type }

    var body: some View {
        PcScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    header

                    if store.pets.count > 1 {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(store.pets) { pet in
                                    PcChip(label: pet.name, active: pet.id == activePet?.id) {
                                        store.selectPet(pet.id)
                                    }
                                }
                            }
                        }
                    }

                    PcSearchBar { onSearch($0) }

                    if activePet == nil {
                        // Someone who tapped "I'll do it later" still needs a route in;
                        // without this the personalised home is an unexplained generic list.
                        PcEmptyState(
                            title: "Tell us who you're shopping for",
                            message: "Add a pet and the catalog narrows to what actually suits them.",
                            actionLabel: "Add your pet",
                            onAction: onAddPet
                        )
                    } else {
                        hero
                        categories
                        picked
                    }
                }
                .padding(20)
            }
        }
        .task(id: petType?.rawValue) { await load() }
    }

    private var header: some View {
        HStack(spacing: 12) {
            PetAvatar(photoUrl: activePet?.photoUrl, emoji: petType?.emoji ?? "🐾")
            VStack(alignment: .leading, spacing: 1) {
                Text(activePet != nil
                     ? "Hi \(store.user?.firstName ?? "there") — picking for"
                     : "Hi \(store.user?.firstName ?? "there")")
                    .font(.system(size: 12))
                    .foregroundColor(PcColor.inkMuted)
                Text(activePet.map { pet in
                    [pet.name, pet.breed.isEmpty ? nil : pet.breed]
                        .compactMap { $0 }
                        .joined(separator: " · ")
                } ?? "Let's set up your pet")
                    .font(.system(size: 16, weight: .bold))
                    .foregroundColor(PcColor.ink)
            }
            Spacer()
        }
    }

    private var hero: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("FOR \((activePet?.name ?? "").uppercased())")
                .font(.system(size: 10, weight: .bold))
                .foregroundColor(.white)
                .padding(.horizontal, 10)
                .padding(.vertical, 4)
                .background(Color.white.opacity(0.15))
                .clipShape(Capsule())

            Text("Picked for\n\(activePet?.name ?? "your pet").")
                .font(.system(size: 26, weight: .heavy))
                .foregroundColor(.white)

            Button {
                onBrowse(nil)
            } label: {
                Text("Shop the edit")
                    .font(.system(size: 14, weight: .bold))
                    .foregroundColor(PcColor.ink)
                    .padding(.horizontal, 18)
                    .padding(.vertical, 12)
                    .background(Color.white)
                    .clipShape(Capsule())
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(20)
        .background(PcColor.ink)
        .clipShape(RoundedRectangle(cornerRadius: 24))
    }

    private var categories: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(ProductCategory.allCases, id: \.self) { category in
                    Button { onBrowse(category) } label: {
                        Text(category.label)
                            .font(.system(size: 13, weight: .bold))
                            .foregroundColor(PcColor.ink)
                            .padding(.horizontal, 16)
                            .padding(.vertical, 12)
                            .background(PcColor.card)
                            .clipShape(RoundedRectangle(cornerRadius: 16))
                    }
                }
            }
        }
    }

    @ViewBuilder
    private var picked: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("PICKED FOR \((activePet?.name ?? "").uppercased())")
                .font(.system(size: 11, weight: .bold))
                .foregroundColor(PcColor.brand)
            Text("What \(petType?.label.lowercased() ?? "pet")s reach for")
                .font(.system(size: 22, weight: .heavy))
                .foregroundColor(PcColor.ink)

            if let error {
                PcErrorBanner(message: error) { Task { await load() } }
            } else if let products {
                if products.isEmpty {
                    PcEmptyState(
                        title: "Nothing for \(activePet?.name ?? "them") yet",
                        message: "No products match this pet type. Browse everything instead.",
                        actionLabel: "Browse the catalog",
                        onAction: { onBrowse(nil) }
                    )
                } else {
                    LazyVGrid(columns: grid, spacing: 12) {
                        ForEach(products) { product in
                            Button { onProduct(product.id) } label: {
                                ProductCardView(
                                    product: product,
                                    inCart: store.quantityInCart(product.id)
                                ) {
                                    store.addToCart(
                                        productId: product.id,
                                        quantity: 1,
                                        availableStock: product.stock
                                    )
                                }
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            } else {
                ProgressView().frame(maxWidth: .infinity).padding(24)
            }
        }
    }

    private func load() async {
        error = nil
        products = nil
        do {
            products = try await store.api.products(petCategory: petType?.rawValue)
        } catch let apiError as APIError {
            error = apiError.userMessage
        } catch {
            self.error = "Couldn't load the catalog."
        }
    }
}

/// Sort orders offered in the UI.
private enum Sort: String, CaseIterable {
    case topRated, priceLow, priceHigh

    var label: String {
        switch self {
        case .topRated: return "Top rated"
        case .priceLow: return "Price: low to high"
        case .priceHigh: return "Price: high to low"
        }
    }
}

/// Mobile · Browse (slide 33): search, pet filter, category tabs, sort, 2-column grid.
///
/// Sorting happens on the device. `/products` has one fixed order (`rating desc`) and no
/// sort parameter, and it returns the whole matching set — there is no pagination — so
/// sorting the list in hand is honest rather than a fake control. It would need to move
/// server-side the moment pagination lands.
struct BrowseScreen: View {
    @EnvironmentObject private var store: AppStore

    var initialQuery: String?
    var initialCategory: ProductCategory?
    var onProduct: (String) -> Void

    @State private var query = ""
    @State private var petType: PetType?
    @State private var category: ProductCategory?
    @State private var sort: Sort = .topRated
    @State private var products: [Product]?
    @State private var error: String?
    @State private var didSeed = false

    private var sorted: [Product] {
        guard let products else { return [] }
        switch sort {
        case .topRated: return products.sorted { $0.rating > $1.rating }
        case .priceLow: return products.sorted { $0.price < $1.price }
        case .priceHigh: return products.sorted { $0.price > $1.price }
        }
    }

    var body: some View {
        PcScreen {
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    PcSearchBar(initialQuery: initialQuery ?? "") { query = $0 }

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            PcChip(label: "All pets", active: petType == nil) { petType = nil }
                            ForEach(PetType.allCases, id: \.self) { type in
                                PcChip(label: type.label, active: petType == type) { petType = type }
                            }
                        }
                    }

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            PcChip(label: "Everything", active: category == nil) { category = nil }
                            ForEach(ProductCategory.allCases, id: \.self) { option in
                                PcChip(label: option.label, active: category == option) {
                                    category = option
                                }
                            }
                        }
                    }

                    Picker("Sort", selection: $sort) {
                        ForEach(Sort.allCases, id: \.self) { Text($0.label).tag($0) }
                    }
                    .pickerStyle(.segmented)

                    if !query.isEmpty {
                        Text("Results for “\(query)”")
                            .font(.system(size: 15, weight: .bold))
                            .foregroundColor(PcColor.ink)
                    }

                    if let error {
                        PcErrorBanner(message: error) { Task { await load() } }
                    } else if products == nil {
                        ProgressView().frame(maxWidth: .infinity).padding(24)
                    } else if sorted.isEmpty {
                        PcEmptyState(
                            title: "Nothing matches that",
                            message: "Try a different filter, or clear the search."
                        )
                    } else {
                        LazyVGrid(columns: grid, spacing: 12) {
                            ForEach(sorted) { product in
                                Button { onProduct(product.id) } label: {
                                    ProductCardView(
                                        product: product,
                                        inCart: store.quantityInCart(product.id)
                                    ) {
                                        store.addToCart(
                                            productId: product.id,
                                            quantity: 1,
                                            availableStock: product.stock
                                        )
                                    }
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
                .padding(20)
            }
        }
        .navigationTitle("Browse")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear {
            guard !didSeed else { return }
            didSeed = true
            query = initialQuery ?? ""
            category = initialCategory
        }
        // Keyed on every filter, so a slow earlier response cannot overwrite a newer one:
        // `task(id:)` cancels the previous run when the id changes.
        .task(id: "\(query)|\(petType?.rawValue ?? "")|\(category?.rawValue ?? "")") {
            await load()
        }
    }

    private func load() async {
        error = nil
        products = nil
        do {
            products = try await store.api.products(
                petCategory: petType?.rawValue,
                category: category?.rawValue,
                query: query.isEmpty ? nil : query
            )
        } catch let apiError as APIError {
            error = apiError.userMessage
        } catch {
            self.error = "Couldn't load the catalog."
        }
    }
}

/// Mobile · Product detail (slide 34).
///
/// Everything on the slide that would be fixed markup dressed up as data is left out,
/// matching the web PDP cleanup:
///
/// - **Size variants** (0.75 / 1.5 / 3 kg at their own prices) — deferred with D3. A
///   product row has one price, one stock count and one weight, so a size picker could not
///   change what goes in the cart; a customer could pick 3 kg and be charged for 0.75 kg.
/// - **Star histogram** — the API returns an average and a count, so a per-star breakdown
///   is not derivable.
/// - **Delivery ETA with a date and postcode** — shipping is only priced once a
///   destination is known, which happens at checkout.
/// - **Subscribe & save, instalments, bundle discounts** — no backend, no pricing rule.
struct ProductDetailScreen: View {
    @EnvironmentObject private var store: AppStore

    let productId: String
    var onViewCart: () -> Void

    @State private var product: Product?
    @State private var error: String?
    @State private var quantity = 1
    @State private var added = false

    private var inCart: Int { store.quantityInCart(productId) }

    var body: some View {
        PcScreen {
            if let error {
                VStack {
                    PcErrorBanner(message: error) { Task { await load() } }
                    Spacer()
                }
                .padding(20)
            } else if let product {
                VStack(spacing: 0) {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 10) {
                            ProductVisual(seed: product.id, label: product.category)
                                .aspectRatio(1, contentMode: .fit)

                            HStack(spacing: 8) {
                                if !product.petCategory.isEmpty {
                                    badge(product.petCategory.capitalized)
                                }
                                if !product.category.isEmpty {
                                    badge(product.category.capitalized)
                                }
                            }

                            Text(product.brand.uppercased())
                                .font(.system(size: 11, weight: .bold))
                                .foregroundColor(PcColor.inkMuted)
                            Text(product.name)
                                .font(.system(size: 24, weight: .heavy))
                                .foregroundColor(PcColor.ink)

                            if product.rating > 0 {
                                Text(String(
                                    format: "★ %.1f · %d reviews",
                                    product.rating,
                                    product.reviewCount
                                ))
                                .font(.system(size: 13))
                                .foregroundColor(PcColor.inkMuted)
                            }

                            Text(formatIDR(product.price))
                                .font(.system(size: 26, weight: .heavy))
                                .foregroundColor(PcColor.ink)
                            Text("\(product.weightGrams) g")
                                .font(.system(size: 12))
                                .foregroundColor(PcColor.inkMuted)

                            Text(stockLabel(product))
                                .font(.system(size: 13, weight: .bold))
                                .foregroundColor(product.stock <= 5 ? PcColor.coral : PcColor.inkMuted)

                            if !product.description.isEmpty {
                                Text(product.description)
                                    .font(.system(size: 14))
                                    .foregroundColor(PcColor.ink)
                                    .padding(.top, 6)
                            }

                            if inCart > 0 {
                                Text("\(inCart) already in your cart")
                                    .font(.system(size: 13, weight: .bold))
                                    .foregroundColor(PcColor.brand)
                            }
                        }
                        .padding(20)
                    }

                    buyBar(product)
                }
            } else {
                ProgressView()
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .task(id: productId) { await load() }
    }

    private func badge(_ text: String) -> some View {
        Text(text)
            .font(.system(size: 11, weight: .bold))
            .foregroundColor(PcColor.brand)
            .padding(.horizontal, 10)
            .padding(.vertical, 4)
            .background(PcColor.brandSoft)
            .clipShape(Capsule())
    }

    private func stockLabel(_ product: Product) -> String {
        if product.stock <= 0 { return "Sold out" }
        if product.stock <= 5 { return "Only \(product.stock) left" }
        return "\(product.stock) in stock"
    }

    private func buyBar(_ product: Product) -> some View {
        // Headroom accounts for what the cart already holds, so adding twice cannot
        // exceed stock.
        let headroom = max(0, product.stock - inCart)

        return HStack(spacing: 12) {
            QtyStepper(quantity: quantity, max: Swift.max(headroom, 1)) { next in
                quantity = min(Swift.max(1, next), Swift.max(headroom, 1))
            }

            if added {
                PcPrimaryButton(title: "View cart", action: onViewCart)
            } else {
                PcPrimaryButton(
                    title: product.stock <= 0
                        ? "Sold out"
                        : (headroom <= 0
                           ? "All stock in cart"
                           : "Add · \(formatIDR(product.price * quantity))"),
                    enabled: headroom > 0
                ) {
                    let count = store.addToCart(
                        productId: product.id,
                        quantity: quantity,
                        availableStock: product.stock
                    )
                    if count > 0 { added = true }
                }
            }
        }
        .padding(16)
        .background(PcColor.card)
    }

    private func load() async {
        error = nil
        do {
            product = try await store.api.product(id: productId)
        } catch let apiError as APIError {
            error = apiError.userMessage
        } catch {
            self.error = "Couldn't load that product."
        }
    }
}
