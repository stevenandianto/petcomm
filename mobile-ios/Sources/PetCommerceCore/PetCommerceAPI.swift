import Foundation

/// The full authenticated surface of the Golang API.
///
/// The backend returns the JWT two ways: an httpOnly cookie for browsers and an
/// `X-Auth-Token` response header for native clients. This client uses the header, and
/// harvesting it is done here in one place — the piece that was missing before, which is
/// why all four authenticated routes answered 401 no matter how the user signed in.
public actor PetCommerceAPI {

    private let baseURL: URL
    private let transport: HTTPTransport
    private let tokenStore: TokenStoring
    private let decoder = JSONDecoder()
    private let encoder = JSONEncoder()

    public init(baseURL: URL, transport: HTTPTransport, tokenStore: TokenStoring) {
        self.baseURL = baseURL
        self.transport = transport
        self.tokenStore = tokenStore
    }

    // ---- auth ---------------------------------------------------------------

    public func signIn(email: String, password: String, keepSignedIn: Bool) async throws -> User {
        // Recorded before the call: the token arrives on the response, and by then the
        // checkbox state is out of reach.
        tokenStore.setPersistPreference(keepSignedIn)
        let body = try encoder.encode(
            LoginRequest(email: email, password: password, keepSignedIn: keepSignedIn)
        )
        let envelope: UserEnvelope = try await send(.post("auth/login", json: body))
        return envelope.user
    }

    public func register(_ request: RegisterRequest) async throws -> User {
        tokenStore.setPersistPreference(true)
        let body = try encoder.encode(request)
        do {
            let envelope: UserEnvelope = try await send(.post("auth/register", json: body))
            return envelope.user
        } catch APIError.conflict(let message) {
            throw APIError.emailTaken(message)
        }
    }

    public func me() async throws -> User {
        let envelope: UserEnvelope = try await send(.get("auth/me"))
        return envelope.user
    }

    /// Clears the token locally whatever the server says.
    ///
    /// The endpoint only clears a cookie this client never uses, so a failed request is
    /// no reason to stay signed in on the device. The JWT itself stays valid server-side
    /// until it expires — there is no denylist yet, the same gap the web client has.
    public func signOut() async {
        _ = try? await send(.post("auth/logout")) as OkEnvelope
        tokenStore.clear()
    }

    public var hasSession: Bool { tokenStore.token?.isEmpty == false }

    // ---- catalog ------------------------------------------------------------

    public func products(
        petCategory: String? = nil,
        category: String? = nil,
        query: String? = nil
    ) async throws -> [Product] {
        let envelope: ProductsEnvelope = try await send(
            .get("products", query: [
                ("petCategory", petCategory),
                ("category", category),
                ("q", query),
            ])
        )
        return envelope.products
    }

    public func product(id: String) async throws -> Product {
        let envelope: ProductEnvelope = try await send(.get("products/\(id)"))
        return envelope.product
    }

    // ---- pets ---------------------------------------------------------------

    public func pets() async throws -> [Pet] {
        let envelope: PetsEnvelope = try await send(.get("pets"))
        return envelope.pets
    }

    public func createPet(_ request: PetRequest) async throws -> Pet {
        let envelope: PetEnvelope = try await send(.post("pets", json: try encoder.encode(request)))
        return envelope.pet
    }

    public func updatePet(id: String, _ request: PetRequest) async throws -> Pet {
        let envelope: PetEnvelope = try await send(
            .put("pets/\(id)", json: try encoder.encode(request))
        )
        return envelope.pet
    }

    public func deletePet(id: String) async throws {
        _ = try await send(.delete("pets/\(id)")) as OkEnvelope
    }

    /// Uploads a pet photo as multipart/form-data.
    ///
    /// The server discards the client's filename and sniffs the real type from the file's
    /// leading bytes, so neither the name nor the declared content type is load-bearing
    /// for security here.
    public func uploadPetPhoto(
        petId: String,
        imageData: Data,
        filename: String,
        mimeType: String
    ) async throws -> Pet {
        let boundary = "pc-\(UUID().uuidString)"
        var body = Data()
        func append(_ string: String) { body.append(Data(string.utf8)) }

        append("--\(boundary)\r\n")
        append("Content-Disposition: form-data; name=\"photo\"; filename=\"\(filename)\"\r\n")
        append("Content-Type: \(mimeType)\r\n\r\n")
        body.append(imageData)
        append("\r\n--\(boundary)--\r\n")

        let endpoint = Endpoint(
            path: "pets/\(petId)/photo",
            method: "POST",
            body: body,
            contentType: "multipart/form-data; boundary=\(boundary)"
        )
        let envelope: PetEnvelope = try await send(endpoint)
        return envelope.pet
    }

    // ---- addresses ----------------------------------------------------------

    public func addresses() async throws -> [Address] {
        let envelope: AddressesEnvelope = try await send(.get("addresses"))
        return envelope.addresses
    }

    public func createAddress(_ request: AddressRequest) async throws -> Address {
        let envelope: AddressEnvelope = try await send(
            .post("addresses", json: try encoder.encode(request))
        )
        return envelope.address
    }

    public func updateAddress(id: String, _ request: AddressRequest) async throws -> Address {
        let envelope: AddressEnvelope = try await send(
            .put("addresses/\(id)", json: try encoder.encode(request))
        )
        return envelope.address
    }

    public func deleteAddress(id: String) async throws {
        _ = try await send(.delete("addresses/\(id)")) as OkEnvelope
    }

    // ---- shipping -----------------------------------------------------------

    /// An unserviceable city is a 200 with an empty list and an explanation, not an
    /// error — typing a city that isn't covered is a normal thing for a user to do.
    public func shippingQuotes(city: String, weightGrams: Int) async throws -> QuotesEnvelope {
        try await send(
            .get("shipping/quotes", query: [
                ("city", city),
                ("weightGrams", String(weightGrams)),
            ])
        )
    }

    public func shippingCities() async throws -> [String] {
        let envelope: CitiesEnvelope = try await send(.get("shipping/cities"))
        return envelope.cities
    }

    // ---- orders -------------------------------------------------------------

    public func checkout(_ request: CheckoutRequest) async throws -> Order {
        let body = try encoder.encode(request)
        do {
            let envelope: OrderEnvelope = try await send(.post("orders/checkout", json: body))
            return envelope.order
        } catch APIError.conflict(let message) {
            // 409 here means stock ran out between viewing the cart and paying. Re-thrown
            // with the product and remaining quantity so the cart can be reconciled.
            throw APIError.outOfStock(product: nil, available: nil, message: message)
        }
    }

    public func orders() async throws -> [Order] {
        let envelope: OrdersEnvelope = try await send(.get("orders"))
        return envelope.orders
    }

    public func order(id: String) async throws -> Order {
        let envelope: OrderEnvelope = try await send(.get("orders/\(id)"))
        return envelope.order
    }

    public func createPayment(orderId: String) async throws -> PaymentSessionEnvelope {
        try await send(.post("orders/\(orderId)/payment"))
    }

    public func confirmReceived(orderId: String) async throws {
        _ = try await send(.post("orders/\(orderId)/received")) as OkEnvelope
    }

    // ---- service bookings ---------------------------------------------------

    public func services() async throws -> [Service] {
        let envelope: ServicesEnvelope = try await send(.get("services"))
        return envelope.services
    }

    /// `date` is `YYYY-MM-DD` in shop time.
    public func slots(serviceId: String, date: String) async throws -> [Slot] {
        let envelope: SlotsEnvelope = try await send(
            .get("services/\(serviceId)/slots", query: [("date", date)])
        )
        return envelope.slots
    }

    public func createBooking(_ request: BookingRequest) async throws -> Booking {
        let envelope: BookingEnvelope = try await send(
            .post("bookings", json: try encoder.encode(request))
        )
        return envelope.booking
    }

    public func bookings() async throws -> [Booking] {
        let envelope: BookingsEnvelope = try await send(.get("bookings"))
        return envelope.bookings
    }

    public func cancelBooking(id: String) async throws {
        _ = try await send(.post("bookings/\(id)/cancel")) as OkEnvelope
    }

    /// Creates or re-returns the Midtrans page for a booking.
    public func payBooking(id: String) async throws -> PaymentSessionEnvelope {
        try await send(.post("bookings/\(id)/payment"))
    }

    // ---- Pet Passport ---------------------------------------------------------

    /// Next planned dose per pet and kind, soonest (or most overdue) first.
    public func upcomingDoses() async throws -> [UpcomingDose] {
        let envelope: UpcomingEnvelope = try await send(.get("passport/upcoming"))
        return envelope.upcoming
    }

    public func passport(petId: String) async throws -> PassportEnvelope {
        try await send(.get("pets/\(petId)/passport"))
    }

    public func updateHealth(petId: String, _ request: HealthRequest) async throws -> Pet {
        let envelope: PetEnvelope = try await send(
            .put("pets/\(petId)/health", json: try encoder.encode(request))
        )
        return envelope.pet
    }

    public func addHealthRecord(petId: String, _ request: HealthRecordRequest) async throws -> HealthRecord {
        let envelope: HealthRecordEnvelope = try await send(
            .post("pets/\(petId)/records", json: try encoder.encode(request))
        )
        return envelope.record
    }

    public func deleteHealthRecord(petId: String, recordId: String) async throws {
        _ = try await send(.delete("pets/\(petId)/records/\(recordId)")) as OkEnvelope
    }

    // ---- plumbing -----------------------------------------------------------

    private func send<T: Decodable>(_ endpoint: Endpoint) async throws -> T {
        guard let url = endpoint.url(base: baseURL) else {
            throw APIError.invalid("Could not build a request URL.")
        }

        var headers: [String: String] = ["Accept": "application/json"]
        if let contentType = endpoint.contentType {
            headers["Content-Type"] = contentType
        }
        if let token = tokenStore.token, !token.isEmpty {
            headers["Authorization"] = "Bearer \(token)"
        }

        let response: HTTPResponse
        do {
            response = try await transport.send(
                HTTPRequest(url: url, method: endpoint.method, headers: headers, body: endpoint.body)
            )
        } catch {
            throw APIError.offline
        }

        guard (200..<300).contains(response.status) else {
            throw mapError(response)
        }

        // Only trust a token from a successful response: an error body's headers are not
        // something to start authenticating with.
        if let fresh = response.header("X-Auth-Token"), !fresh.isEmpty, fresh != tokenStore.token {
            tokenStore.save(fresh, persist: tokenStore.persistedByChoice)
        }

        // Endpoints called purely for effect answer `{"ok":true}`, and every field of
        // OkEnvelope is optional — so an empty 2xx body from a proxy decodes as `{}`
        // rather than turning a successful action into an error.
        let data = response.body.isEmpty ? Data("{}".utf8) : response.body

        do {
            return try decoder.decode(T.self, from: data)
        } catch {
            throw APIError.unreadable
        }
    }

    private func mapError(_ response: HTTPResponse) -> APIError {
        let body = (try? decoder.decode(ErrorEnvelope.self, from: response.body))
        let message = body?.error ?? ""

        switch response.status {
        case 401:
            // The stored token is no longer accepted; stop presenting it so the app shows
            // a sign-in screen instead of retrying with a dead credential.
            tokenStore.clear()
            return .unauthorized(message)
        case 403: return .forbidden(message)
        case 404: return .notFound(message)
        case 409:
            if let product = body?.product {
                let left = body?.available ?? 0
                let text = left <= 0
                    ? "\(product) baru aja habis."
                    : "\(product) tinggal \(left)."
                return .outOfStock(product: product, available: body?.available, message: text)
            }
            return .conflict(message)
        case 413, 415: return .invalid(message)
        case 429: return .rateLimited(message)
        case 502: return .shippingUnavailable(message)
        case 503: return .unavailable(message)
        case 400..<500: return .invalid(message)
        default: return .server(message)
        }
    }
}
