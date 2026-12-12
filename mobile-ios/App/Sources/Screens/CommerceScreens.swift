import PetCommerceCore
import SwiftUI

/// Mobile · Cart (slide 35).
///
/// Prices and stock are re-read from the API every time this opens, never taken from local
/// storage. Storage holds ids and quantities only, so what is shown is what the server will
/// charge — the backend recomputes each line from the product row at checkout, and a cached
/// price would mean the total silently disagreeing with the bill.
///
/// Reconciliation is the other half: stock can fall after an item goes in the cart.
/// Products gone from the catalog or out of stock are removed with a notice; lines above
/// remaining stock are clamped to it.
///
/// Not built, from the slide: the promo-code row (no promo table, no validation) and the
/// free-shipping tracker with "You're saving" (no free-shipping threshold exists —
/// shipping is always charged).
struct CartScreen: View {
    @EnvironmentObject private var store: AppStore

    var onCheckout: () -> Void
    var onBrowse: () -> Void
    var onProduct: (String) -> Void

    @State private var products: [String: Product] = [:]
    @State private var loading = true
    @State private var error: String?
    @State private var notice: String?

    private var subtotal: Int {
        store.cart.reduce(0) { total, line in
            total + (products[line.productId]?.price ?? 0) * line.quantity
        }
    }

    var body: some View {
        PcScreen {
            if let error {
                VStack {
                    PcErrorBanner(message: error) { Task { await load() } }
                    Spacer()
                }
                .padding(20)
            } else if store.cart.isEmpty {
                PcEmptyState(
                    title: "Your cart is empty",
                    message: "Everything you add shows up here, priced live.",
                    actionLabel: "Browse the catalog",
                    onAction: onBrowse
                )
            } else if loading {
                ProgressView()
            } else {
                VStack(spacing: 0) {
                    ScrollView {
                        VStack(spacing: 12) {
                            if let notice {
                                // Stock moved under the user's feet; saying so beats a
                                // total that quietly changed.
                                PcErrorBanner(message: notice)
                            }
                            ForEach(store.cart) { line in
                                if let product = products[line.productId] {
                                    row(product: product, quantity: line.quantity)
                                }
                            }
                        }
                        .padding(20)
                    }
                    summary
                }
            }
        }
        .navigationTitle(store.cartItemCount > 0 ? "Cart · \(store.cartItemCount) items" : "Cart")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private func row(product: Product, quantity: Int) -> some View {
        HStack(spacing: 12) {
            Button { onProduct(product.id) } label: {
                ProductVisual(seed: product.id)
                    .frame(width: 72, height: 72)
            }
            .buttonStyle(.plain)

            VStack(alignment: .leading, spacing: 2) {
                Text(product.brand.uppercased())
                    .font(.system(size: 10, weight: .bold))
                    .foregroundColor(PcColor.inkMuted)
                Text(product.name)
                    .font(.system(size: 14, weight: .bold))
                    .foregroundColor(PcColor.ink)
                    .lineLimit(2)
                Text(formatIDR(product.price * quantity))
                    .font(.system(size: 15, weight: .heavy))
                    .foregroundColor(PcColor.ink)
            }

            Spacer()

            QtyStepper(quantity: quantity, max: product.stock) { next in
                store.setCartQuantity(productId: product.id, quantity: next)
            }
        }
        .padding(12)
        .background(PcColor.card)
        .clipShape(RoundedRectangle(cornerRadius: 20))
    }

    private var summary: some View {
        VStack(spacing: 8) {
            HStack {
                Text("Subtotal · \(store.cartItemCount) items")
                    .font(.system(size: 14))
                    .foregroundColor(PcColor.inkMuted)
                Spacer()
                Text(formatIDR(subtotal))
                    .font(.system(size: 15, weight: .bold))
                    .foregroundColor(PcColor.ink)
            }
            // Set at checkout, where a destination exists to price against.
            Text("Shipping is calculated at checkout.")
                .font(.system(size: 12))
                .foregroundColor(PcColor.inkMuted)
                .frame(maxWidth: .infinity, alignment: .leading)

            PcPrimaryButton(title: "Checkout · \(formatIDR(subtotal))", action: onCheckout)
        }
        .padding(20)
        .background(PcColor.card)
    }

    private func load() async {
        guard !store.cart.isEmpty else {
            loading = false
            return
        }
        loading = true
        error = nil

        var fetched: [String: Product] = [:]
        var stock: [String: Int] = [:]
        var names: [String: String] = [:]

        for line in store.cart {
            do {
                let product = try await store.api.product(id: line.productId)
                fetched[product.id] = product
                stock[product.id] = product.stock
                names[product.id] = product.name
            } catch APIError.notFound {
                // Pulled from the catalog. Dropping it is the only honest option; it
                // cannot be ordered.
                continue
            } catch let apiError as APIError {
                error = apiError.userMessage
                loading = false
                return
            } catch {
                self.error = "Couldn't refresh your cart."
                loading = false
                return
            }
        }

        products = fetched
        let changes = store.reconcileCartStock(stockByProduct: stock, namesByProduct: names)

        var parts: [String] = []
        if !changes.removed.isEmpty {
            parts.append("Removed: \(changes.removed.joined(separator: ", ")).")
        }
        if !changes.clamped.isEmpty {
            parts.append("Reduced to available stock: \(changes.clamped.joined(separator: ", ")).")
        }
        notice = parts.isEmpty ? nil : parts.joined(separator: " ")
        loading = false
    }
}

/// Mobile · Checkout (slide 36): Cart ✓ → Shipping → Payment.
///
/// The totals here are the ones the server will charge. Shipping is never computed on the
/// device: `GET /shipping/quotes` prices each courier for the destination and the cart's
/// total weight, and the chosen courier is what checkout re-derives server-side. There is
/// no field for a client-supplied shipping cost, on either side.
///
/// City is a picker sourced from `GET /shipping/cities` — only destinations that can be
/// priced. Free text is how you end up with a saved address checkout later refuses.
struct CheckoutScreen: View {
    @EnvironmentObject private var store: AppStore

    var onPlaced: (String) -> Void

    @State private var products: [String: Product] = [:]
    @State private var addresses: [Address] = []
    @State private var cities: [String] = []
    @State private var selectedAddressId: String?
    @State private var quotes: [ShippingQuote] = []
    @State private var quoteNote: String?
    @State private var courier: String?
    @State private var loadingQuotes = false
    @State private var loading = true
    @State private var placing = false
    @State private var error: String?
    @State private var showAddForm = false

    private var selectedAddress: Address? {
        addresses.first { $0.id == selectedAddressId }
    }

    private var totalWeight: Int {
        store.cart.reduce(0) { $0 + (products[$1.productId]?.weightGrams ?? 0) * $1.quantity }
    }

    private var productsTotal: Int {
        store.cart.reduce(0) { $0 + (products[$1.productId]?.price ?? 0) * $1.quantity }
    }

    private var shippingCost: Int {
        quotes.first { $0.courier == courier }?.cost ?? 0
    }

    private var canPlace: Bool {
        selectedAddress != nil && courier != nil && !store.cart.isEmpty && !placing && !loadingQuotes
    }

    var body: some View {
        PcScreen {
            if loading {
                ProgressView()
            } else {
                VStack(spacing: 0) {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 16) {
                            stepIndicator

                            if let error {
                                PcErrorBanner(message: error)
                            }

                            Text("Deliver to")
                                .font(.system(size: 16, weight: .bold))
                                .foregroundColor(PcColor.ink)

                            ForEach(addresses) { address in
                                addressRow(address)
                            }

                            Button(showAddForm ? "Cancel" : "+ Add a new address") {
                                showAddForm.toggle()
                            }
                            .font(.system(size: 14, weight: .bold))
                            .foregroundColor(PcColor.brand)

                            if showAddForm {
                                AddAddressForm(cities: cities) { saved in
                                    addresses.append(saved)
                                    selectedAddressId = saved.id
                                    showAddForm = false
                                } onError: { message in
                                    error = message
                                }
                            }

                            Text("Courier")
                                .font(.system(size: 16, weight: .bold))
                                .foregroundColor(PcColor.ink)
                            Text(String(format: "%.1f kg total", Double(totalWeight) / 1000))
                                .font(.system(size: 12))
                                .foregroundColor(PcColor.inkMuted)

                            if selectedAddress == nil {
                                Text("Choose an address to see courier options.")
                                    .font(.system(size: 13))
                                    .foregroundColor(PcColor.inkMuted)
                            } else if loadingQuotes {
                                ProgressView()
                            } else if quotes.isEmpty {
                                PcErrorBanner(
                                    message: quoteNote ?? "No courier can deliver to that address yet."
                                )
                            } else {
                                ForEach(quotes) { quote in
                                    courierRow(quote)
                                }
                            }
                        }
                        .padding(20)
                    }
                    summary
                }
            }
        }
        .navigationTitle("Checkout")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        // Re-quote whenever the destination or the weight changes.
        .task(id: "\(selectedAddress?.city ?? "")|\(totalWeight)") { await quote() }
    }

    private var stepIndicator: some View {
        HStack(spacing: 8) {
            ForEach(Array([("Cart", true), ("Shipping", true), ("Payment", false)].enumerated()),
                    id: \.offset) { _, step in
                VStack(alignment: .leading, spacing: 4) {
                    Capsule()
                        .fill(step.1 ? PcColor.brand : PcColor.brandSoft)
                        .frame(height: 4)
                    Text(step.0)
                        .font(.system(size: 11, weight: .bold))
                        .foregroundColor(step.1 ? PcColor.brand : PcColor.inkMuted)
                }
            }
        }
    }

    private func addressRow(_ address: Address) -> some View {
        Button {
            selectedAddressId = address.id
        } label: {
            VStack(alignment: .leading, spacing: 2) {
                HStack {
                    Text(address.label)
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(PcColor.ink)
                    if address.isDefault {
                        Text("DEFAULT")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundColor(PcColor.brand)
                    }
                    Spacer()
                }
                Text(address.recipientName)
                    .font(.system(size: 13))
                    .foregroundColor(PcColor.ink)
                Text([address.addressLine, address.city, address.postalCode]
                    .filter { !$0.isEmpty }
                    .joined(separator: ", "))
                    .font(.system(size: 12))
                    .foregroundColor(PcColor.inkMuted)
                Text(address.phone)
                    .font(.system(size: 12))
                    .foregroundColor(PcColor.inkMuted)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(14)
            .background(PcColor.card)
            .overlay(
                RoundedRectangle(cornerRadius: 16)
                    .stroke(
                        address.id == selectedAddressId ? PcColor.brand : .clear,
                        lineWidth: 2
                    )
            )
            .clipShape(RoundedRectangle(cornerRadius: 16))
        }
        .buttonStyle(.plain)
    }

    private func courierRow(_ quote: ShippingQuote) -> some View {
        Button {
            courier = quote.courier
        } label: {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(quote.courier)
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(PcColor.ink)
                    Text(quote.eta)
                        .font(.system(size: 12))
                        .foregroundColor(PcColor.inkMuted)
                }
                Spacer()
                Text(formatIDR(quote.cost))
                    .font(.system(size: 14, weight: .bold))
                    .foregroundColor(PcColor.ink)
            }
            .padding(14)
            .background(PcColor.card)
            .overlay(
                RoundedRectangle(cornerRadius: 16)
                    .stroke(quote.courier == courier ? PcColor.brand : .clear, lineWidth: 2)
            )
            .clipShape(RoundedRectangle(cornerRadius: 16))
        }
        .buttonStyle(.plain)
    }

    private var summary: some View {
        VStack(spacing: 6) {
            summaryLine("Products", formatIDR(productsTotal))
            summaryLine(
                "Shipping" + (courier.map { " · \($0)" } ?? ""),
                courier == nil ? "—" : formatIDR(shippingCost)
            )
            HStack {
                Text("Total").font(.system(size: 16, weight: .heavy)).foregroundColor(PcColor.ink)
                Spacer()
                Text(formatIDR(productsTotal + shippingCost))
                    .font(.system(size: 16, weight: .heavy))
                    .foregroundColor(PcColor.ink)
            }
            PcPrimaryButton(title: "Continue to payment", loading: placing, enabled: canPlace) {
                Task { await place() }
            }
        }
        .padding(20)
        .background(PcColor.card)
    }

    private func summaryLine(_ label: String, _ value: String) -> some View {
        HStack {
            Text(label).font(.system(size: 13)).foregroundColor(PcColor.inkMuted)
            Spacer()
            Text(value).font(.system(size: 13)).foregroundColor(PcColor.ink)
        }
    }

    private func load() async {
        error = nil
        var fetched: [String: Product] = [:]
        for line in store.cart {
            if let product = try? await store.api.product(id: line.productId) {
                fetched[product.id] = product
            }
        }
        products = fetched

        do {
            cities = try await store.api.shippingCities()
            let book = try await store.api.addresses()
            addresses = book
            selectedAddressId = book.first(where: \.isDefault)?.id ?? book.first?.id
            showAddForm = book.isEmpty
        } catch let apiError as APIError {
            error = apiError.userMessage
        } catch {
            self.error = "Couldn't load your delivery details."
        }
        loading = false
    }

    private func quote() async {
        guard let city = selectedAddress?.city, !city.isEmpty, totalWeight > 0 else {
            quotes = []
            courier = nil
            return
        }
        loadingQuotes = true
        quoteNote = nil
        defer { loadingQuotes = false }

        do {
            let response = try await store.api.shippingQuotes(city: city, weightGrams: totalWeight)
            quotes = response.quotes
            quoteNote = response.error
            // The chosen courier is cleared if it is no longer on offer, so a stale
            // selection cannot be submitted.
            courier = response.quotes.first { $0.courier == courier }?.courier
                ?? response.quotes.first?.courier
        } catch let apiError as APIError {
            quotes = []
            quoteNote = apiError.userMessage
        } catch {
            quotes = []
            quoteNote = "Couldn't price shipping."
        }
    }

    private func place() async {
        guard let address = selectedAddress, let chosen = courier else { return }
        error = nil
        placing = true
        defer { placing = false }

        do {
            let order = try await store.api.checkout(
                CheckoutRequest(
                    items: store.cart.map { CheckoutItem(productId: $0.productId, quantity: $0.quantity) },
                    courier: chosen,
                    address: CheckoutAddress(address: address)
                )
            )
            // Cleared only after the order exists. Clearing first would lose the cart if
            // the request failed.
            store.clearCart()
            onPlaced(order.id)
        } catch let apiError as APIError {
            switch apiError {
            case .outOfStock(_, _, let message):
                error = "\(message) Go back to your cart to adjust it."
            case .shippingUnavailable:
                error = "We couldn't price shipping to that address. Try another courier."
            default:
                error = apiError.userMessage
            }
        } catch {
            self.error = "Couldn't place that order."
        }
    }
}

/// Inline "add address" form.
///
/// The design has no screen for adding an address even though slide 36 shows a picker, so
/// this is a deliberate addition rather than a design implementation.
private struct AddAddressForm: View {
    @EnvironmentObject private var store: AppStore

    let cities: [String]
    let onSaved: (Address) -> Void
    let onError: (String) -> Void

    @State private var label = "Home"
    @State private var recipient = ""
    @State private var phone = ""
    @State private var addressLine = ""
    @State private var city = ""
    @State private var postalCode = ""
    @State private var saving = false

    private var canSave: Bool {
        !recipient.isEmpty && !phone.isEmpty && !addressLine.isEmpty && !city.isEmpty && !saving
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            TextField("Label (Home, Office…)", text: $label).textFieldStyle(.roundedBorder)
            TextField("Recipient name", text: $recipient).textFieldStyle(.roundedBorder)
            TextField("Phone", text: $phone)
                .textFieldStyle(.roundedBorder)
                .keyboardType(.phonePad)
            TextField("Street address", text: $addressLine, axis: .vertical)
                .textFieldStyle(.roundedBorder)

            Text("City").font(.system(size: 12, weight: .bold)).foregroundColor(PcColor.ink)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    // Only cities the shipping service can price.
                    ForEach(cities, id: \.self) { option in
                        PcChip(label: option, active: option == city) { city = option }
                    }
                }
            }

            TextField("Postal code (optional)", text: $postalCode)
                .textFieldStyle(.roundedBorder)
                .keyboardType(.numberPad)

            PcPrimaryButton(title: "Save address", loading: saving, enabled: canSave) {
                Task { await save() }
            }
        }
        .onAppear { if city.isEmpty { city = cities.first ?? "" } }
    }

    private func save() async {
        saving = true
        defer { saving = false }
        do {
            let saved = try await store.api.createAddress(
                AddressRequest(
                    label: label.trimmingCharacters(in: .whitespaces).isEmpty
                        ? "Home"
                        : label.trimmingCharacters(in: .whitespaces),
                    recipientName: recipient.trimmingCharacters(in: .whitespaces),
                    phone: phone.trimmingCharacters(in: .whitespaces),
                    addressLine: addressLine.trimmingCharacters(in: .whitespaces),
                    city: city,
                    postalCode: postalCode.trimmingCharacters(in: .whitespaces)
                )
            )
            onSaved(saved)
        } catch let apiError as APIError {
            onError(apiError.userMessage)
        } catch {
            onError("Couldn't save that address.")
        }
    }
}

/// Mobile · Payment (slide 37).
///
/// The slide draws our own method picker — QRIS, GoPay, OVO, ShopeePay, VA. That is **not**
/// what this builds, and the deviation is deliberate and matches the web client: the
/// backend uses Midtrans **Snap**, where Midtrans hosts the payment page. A native picker
/// would mean the Core API, one integration per method, and card data passing through our
/// own surface. Snap keeps this app entirely outside PCI scope.
///
/// The page opens in the system browser rather than an in-app web view: Indonesian payment
/// flows routinely hand off to a banking or e-wallet app, and an embedded web view is where
/// those hand-offs break.
///
/// Confirmation is asynchronous — Midtrans notifies the backend by webhook — so the order
/// can still read `waiting_for_payment` seconds after the customer paid. Showing that as-is
/// looks like failure, so this polls briefly and says it is confirming.
struct PaymentScreen: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.openURL) private var openURL

    let orderId: String
    var onPaid: () -> Void

    @State private var redirectUrl: URL?
    @State private var amount: Int?
    @State private var status: OrderStatus?
    @State private var error: String?
    @State private var unavailable = false
    @State private var opened = false
    @State private var confirming = false

    var body: some View {
        PcScreen {
            VStack(alignment: .leading, spacing: 16) {
                if let amount {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Amount due")
                            .font(.system(size: 13))
                            .foregroundColor(PcColor.inkMuted)
                        Text(formatIDR(amount))
                            .font(.system(size: 30, weight: .heavy))
                            .foregroundColor(PcColor.ink)
                    }
                }

                if let error {
                    PcErrorBanner(message: error) { Task { await prepare() } }
                } else if unavailable {
                    PcErrorBanner(
                        message: "Payments aren't configured on this deployment yet, so this "
                            + "order can't be paid from the app. Your order is saved and still "
                            + "holds its stock."
                    )
                } else if let status, status != .waitingForPayment {
                    Text(status == .cancelled
                         ? "This order was cancelled and its stock released."
                         : "This order is already paid.")
                        .font(.system(size: 14))
                        .foregroundColor(PcColor.ink)
                    PcPrimaryButton(title: "View order", action: onPaid)
                } else if confirming {
                    ProgressView()
                    Text("Confirming your payment… this can take a few seconds.")
                        .font(.system(size: 13))
                        .foregroundColor(PcColor.inkMuted)
                } else if let redirectUrl {
                    Text("You'll finish paying on Midtrans' secure page, then come back here.")
                        .font(.system(size: 14))
                        .foregroundColor(PcColor.ink)

                    PcPrimaryButton(
                        title: opened
                            ? "Open payment page again"
                            : "Pay \(amount.map(formatIDR) ?? "")"
                    ) {
                        opened = true
                        openURL(redirectUrl)
                    }

                    if opened {
                        PcSecondaryButton(title: "I've paid — check status") {
                            Task { await pollForConfirmation() }
                        }
                    }

                    Text("Secured by Midtrans. Card details never touch PetCommerce.")
                        .font(.system(size: 11))
                        .foregroundColor(PcColor.inkMuted)
                } else {
                    ProgressView()
                }

                Spacer()
            }
            .padding(20)
        }
        .navigationTitle("Payment")
        .navigationBarTitleDisplayMode(.inline)
        .task { await prepare() }
    }

    private func prepare() async {
        error = nil
        do {
            let order = try await store.api.order(id: orderId)
            amount = order.totalAmount
            status = order.status
            guard order.status == .waitingForPayment else { return }

            // Idempotent server-side: an order that already has a Snap session gets the
            // same one back, because Midtrans refuses a second transaction for an
            // order_id it already holds.
            let session = try await store.api.createPayment(orderId: orderId)
            redirectUrl = URL(string: session.redirectUrl)
        } catch APIError.unavailable {
            // No gateway key on this deployment. Distinct from a failure: the order is
            // fine, it simply cannot be paid here.
            unavailable = true
        } catch let apiError as APIError {
            error = apiError.userMessage
        } catch {
            self.error = "Couldn't start that payment."
        }
    }

    /// Six attempts two seconds apart: long enough for a webhook to land, short enough
    /// that an abandoned payment does not spin forever.
    private func pollForConfirmation() async {
        confirming = true
        defer { confirming = false }

        for _ in 0..<6 {
            try? await Task.sleep(nanoseconds: 2_000_000_000)
            guard let order = try? await store.api.order(id: orderId) else { continue }
            status = order.status
            if order.status != .waitingForPayment {
                if order.status == .paid { onPaid() }
                return
            }
        }
        // Still unconfirmed. Not an error — the gateway may not have notified yet, or the
        // customer never finished paying.
    }
}

/// Mobile · Order confirmed (slide 38).
///
/// The slide's "Receipt sent to your email" line is not shown: nothing in this system sends
/// email. Nor is the delivery ETA — the courier's service window is quoted at checkout but
/// never stored on the order, so repeating it here would mean inventing it.
struct OrderConfirmedScreen: View {
    @EnvironmentObject private var store: AppStore

    let orderId: String
    var onTrack: () -> Void
    var onKeepShopping: () -> Void

    @State private var order: Order?
    @State private var error: String?

    var body: some View {
        PcScreen {
            VStack(spacing: 16) {
                Spacer().frame(height: 20)

                ZStack {
                    Circle().fill(PcColor.mint).frame(width: 88, height: 88)
                    Text("✓").font(.system(size: 44, weight: .bold)).foregroundColor(PcColor.ink)
                }

                Text(store.activePet.map { "\($0.name)'s pack is on the way!" }
                     ?? "Your order is in!")
                    .font(.system(size: 26, weight: .heavy))
                    .foregroundColor(PcColor.ink)
                    .multilineTextAlignment(.center)

                if let error {
                    PcErrorBanner(message: error) { Task { await load() } }
                } else if let order {
                    VStack(spacing: 6) {
                        detail("Order", "#" + order.id.prefix(8).uppercased())
                        detail("Total", formatIDR(order.totalAmount))
                        detail(
                            "Shipping",
                            (order.courier.isEmpty ? "—" : order.courier)
                                + " · " + formatIDR(order.shippingCost)
                        )
                        detail("Deliver to", "\(order.recipientName), \(order.city)")
                        StatusBadge(status: order.status).padding(.top, 4)
                    }
                    .padding(16)
                    .background(PcColor.card)
                    .clipShape(RoundedRectangle(cornerRadius: 20))

                    Text(order.status == .waitingForPayment
                         ? "This order holds its stock until it's paid."
                         : "We'll update the status here as it moves.")
                        .font(.system(size: 13))
                        .foregroundColor(PcColor.inkMuted)
                } else {
                    ProgressView()
                }

                Spacer()

                PcPrimaryButton(title: "Track your order", action: onTrack)
                PcSecondaryButton(title: "Continue shopping", action: onKeepShopping)
            }
            .padding(20)
        }
        .navigationBarBackButtonHidden(true)
        .task { await load() }
    }

    private func detail(_ label: String, _ value: String) -> some View {
        HStack {
            Text(label).font(.system(size: 13)).foregroundColor(PcColor.inkMuted)
            Spacer()
            Text(value).font(.system(size: 13, weight: .bold)).foregroundColor(PcColor.ink)
        }
    }

    private func load() async {
        error = nil
        do {
            order = try await store.api.order(id: orderId)
        } catch let apiError as APIError {
            error = apiError.userMessage
        } catch {
            self.error = "Couldn't load that order."
        }
    }
}
