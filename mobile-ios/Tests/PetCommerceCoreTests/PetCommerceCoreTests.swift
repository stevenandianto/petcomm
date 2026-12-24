import XCTest
@testable import PetCommerceCore

/// A transport that returns whatever the test tells it to, and records what it was asked
/// to send. This is what makes the client's real decisions — URL building, headers, status
/// mapping, token harvesting — testable without a network or a simulator.
final class StubTransport: HTTPTransport, @unchecked Sendable {
    private let lock = NSLock()
    private var responses: [HTTPResponse]
    private(set) var sent: [HTTPRequest] = []

    init(responses: [HTTPResponse]) {
        self.responses = responses
    }

    convenience init(status: Int, json: String, headers: [String: String] = [:]) {
        self.init(responses: [
            HTTPResponse(status: status, headers: headers, body: Data(json.utf8))
        ])
    }

    func send(_ request: HTTPRequest) async throws -> HTTPResponse {
        lock.lock(); defer { lock.unlock() }
        sent.append(request)
        guard !responses.isEmpty else {
            return HTTPResponse(status: 500, body: Data("{}".utf8))
        }
        return responses.removeFirst()
    }
}

private let baseURL = URL(string: "http://localhost:8080/api/v1")!

// MARK: - URL building

final class EndpointTests: XCTestCase {

    /// The bug this exists for: the old client passed "products?petCategory=cat" to
    /// `appendingPathComponent`, which escaped the `?` to `%3F`. Every filtered product
    /// fetch 404'd while unfiltered ones worked.
    func testQueryParametersBecomeRealQueryItems() throws {
        let url = Endpoint.get(
            "products",
            query: [("petCategory", "cat"), ("category", "food")]
        ).url(base: baseURL)

        let unwrapped = try XCTUnwrap(url)
        XCTAssertEqual(unwrapped.path, "/api/v1/products")
        XCTAssertFalse(unwrapped.absoluteString.contains("%3F"))

        let components = try XCTUnwrap(URLComponents(url: unwrapped, resolvingAgainstBaseURL: false))
        let items = try XCTUnwrap(components.queryItems)
        XCTAssertEqual(items.count, 2)
        XCTAssertTrue(items.contains(URLQueryItem(name: "petCategory", value: "cat")))
        XCTAssertTrue(items.contains(URLQueryItem(name: "category", value: "food")))
    }

    func testNilAndEmptyQueryValuesAreDropped() throws {
        let url = try XCTUnwrap(
            Endpoint.get("products", query: [
                ("petCategory", nil),
                ("category", ""),
                ("q", "kibble"),
            ]).url(base: baseURL)
        )
        let components = try XCTUnwrap(URLComponents(url: url, resolvingAgainstBaseURL: false))
        // A `?category=` with no value would filter on the empty string server-side and
        // match nothing.
        XCTAssertEqual(components.queryItems?.count, 1)
        XCTAssertEqual(components.queryItems?.first?.name, "q")
    }

    func testNoQueryMeansNoQuestionMark() throws {
        let url = try XCTUnwrap(Endpoint.get("products").url(base: baseURL))
        XCTAssertEqual(url.absoluteString, "http://localhost:8080/api/v1/products")
    }

    func testMultiSegmentPathsKeepTheirSlashes() throws {
        let url = try XCTUnwrap(
            Endpoint.post("pets/abc-123/photo").url(base: baseURL)
        )
        XCTAssertEqual(url.path, "/api/v1/pets/abc-123/photo")
    }
}

// MARK: - Decoding

final class DecodingTests: XCTestCase {

    /// `cancelled` was missing from the status enum, and a RawRepresentable enum without a
    /// fallback throws on an unknown value — emptying the whole orders list.
    func testCancelledOrderDecodes() async throws {
        let json = """
        {"order":{"id":"o1","totalAmount":321000,"shippingCost":18000,"courier":"JNE REG",
        "recipientName":"Andini","phone":"+62811","addressLine":"Jl. Kemang 1",
        "city":"Jakarta","postalCode":"12730","trackingNumber":"","status":"cancelled",
        "items":[{"id":"i1","productId":"p1","quantity":2,"priceAtPurchase":156000}],
        "createdAt":"2026-08-20T10:00:00Z","cancelledAt":"2026-08-20T11:00:00Z"}}
        """
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(status: 200, json: json),
            tokenStore: InMemoryTokenStore(token: "t")
        )

        let order = try await api.order(id: "o1")

        XCTAssertEqual(order.status, .cancelled)
        XCTAssertFalse(order.isActive)
        XCTAssertEqual(order.productsTotal, 303_000)
        XCTAssertEqual(order.items.count, 1)
    }

    /// `items` is `omitempty` server-side, so the key is absent for an order with none.
    /// It used to be a non-optional array, which failed with keyNotFound.
    func testOrderWithoutItemsKeyDecodes() async throws {
        let json = """
        {"order":{"id":"o2","totalAmount":18000,"status":"waiting_for_payment",
        "recipientName":"A","phone":"1","addressLine":"B","city":"Jakarta"}}
        """
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(status: 200, json: json),
            tokenStore: InMemoryTokenStore(token: "t")
        )

        let order = try await api.order(id: "o2")

        XCTAssertTrue(order.items.isEmpty)
        XCTAssertTrue(order.isActive)
        // Absent timestamps stay nil rather than becoming an epoch date, so the timeline
        // can tell "not yet" from "at time zero".
        XCTAssertNil(order.paidAt)
        XCTAssertNil(formatShortDateTime(order.shippedAt))
    }

    func testUnknownStatusFallsBackInsteadOfThrowing() async throws {
        let json = """
        {"order":{"id":"o3","totalAmount":1000,"status":"refunded",
        "recipientName":"A","phone":"1","addressLine":"B","city":"Jakarta"}}
        """
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(status: 200, json: json),
            tokenStore: InMemoryTokenStore(token: "t")
        )

        let order = try await api.order(id: "o3")

        XCTAssertEqual(order.status, .unknown)
        // A refund is not a completed delivery, so it stays in the active tab.
        XCTAssertTrue(order.isActive)
    }

    func testUnserviceableCityIsASuccessShape() async throws {
        let json = """
        {"quotes":[],"error":"we don't ship to that city yet","cities":["Bandung","Jakarta"]}
        """
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(status: 200, json: json),
            tokenStore: InMemoryTokenStore(token: "t")
        )

        let quotes = try await api.shippingQuotes(city: "Atlantis", weightGrams: 1000)

        XCTAssertTrue(quotes.quotes.isEmpty)
        XCTAssertEqual(quotes.error, "we don't ship to that city yet")
        XCTAssertEqual(quotes.cities.count, 2)
    }

    func testUserWithoutPetsKeyDecodes() async throws {
        let json = """
        {"user":{"id":"u1","email":"a@b.co","name":"Andini Putri","role":"customer"}}
        """
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(status: 200, json: json),
            tokenStore: InMemoryTokenStore(token: "t")
        )

        let user = try await api.me()

        XCTAssertTrue(user.pets.isEmpty)
        XCTAssertEqual(user.firstName, "Andini")
    }
}

// MARK: - Auth

final class AuthTests: XCTestCase {

    /// The failure this covers: the old client had a `setToken` method with no call site,
    /// so the JWT returned in `X-Auth-Token` was never captured and every authenticated
    /// request went out unauthenticated.
    func testSignInHarvestsTheAuthTokenHeader() async throws {
        let store = InMemoryTokenStore()
        let transport = StubTransport(
            status: 200,
            json: #"{"user":{"id":"u1","email":"a@b.co","name":"A"}}"#,
            headers: ["X-Auth-Token": "jwt-value"]
        )
        let api = PetCommerceAPI(baseURL: baseURL, transport: transport, tokenStore: store)

        _ = try await api.signIn(email: "a@b.co", password: "supersecret", keepSignedIn: true)

        XCTAssertEqual(store.token, "jwt-value")
        XCTAssertTrue(store.persistedByChoice)
    }

    func testHeaderLookupIsCaseInsensitive() async throws {
        let store = InMemoryTokenStore()
        let transport = StubTransport(
            status: 200,
            json: #"{"user":{"id":"u1","email":"a@b.co","name":"A"}}"#,
            // A proxy may lowercase header names; missing the token because of casing
            // would produce a silent signed-out state.
            headers: ["x-auth-token": "jwt-lower"]
        )
        let api = PetCommerceAPI(baseURL: baseURL, transport: transport, tokenStore: store)

        _ = try await api.signIn(email: "a@b.co", password: "pw", keepSignedIn: false)

        XCTAssertEqual(store.token, "jwt-lower")
        // Unchecked "keep me signed in" must not be promoted to persistent by the harvest.
        XCTAssertFalse(store.persistedByChoice)
    }

    func testTokenIsSentAsBearer() async throws {
        let transport = StubTransport(status: 200, json: #"{"products":[]}"#)
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: transport,
            tokenStore: InMemoryTokenStore(token: "abc")
        )

        _ = try await api.products()

        XCTAssertEqual(transport.sent.first?.headers["Authorization"], "Bearer abc")
    }

    func testA401ClearsTheStoredToken() async throws {
        let store = InMemoryTokenStore(token: "stale")
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(status: 401, json: #"{"error":"invalid token"}"#),
            tokenStore: store
        )

        do {
            _ = try await api.me()
            XCTFail("expected unauthorized")
        } catch APIError.unauthorized {
            // Stop presenting a credential the server has rejected, or the app retries
            // forever with a dead token.
            XCTAssertNil(store.token)
        }
    }

    func testErrorTokenIsNotHarvested() async throws {
        let store = InMemoryTokenStore()
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(
                status: 500,
                json: #"{"error":"boom"}"#,
                headers: ["X-Auth-Token": "not-to-be-trusted"]
            ),
            tokenStore: store
        )

        _ = try? await api.me()

        XCTAssertNil(store.token)
    }
}

// MARK: - Error mapping

final class ErrorMappingTests: XCTestCase {

    func testCheckoutConflictCarriesProductAndRemainingStock() async throws {
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(
                status: 409,
                json: #"{"error":"insufficient stock","product":"Salmon Pâté","available":2}"#
            ),
            tokenStore: InMemoryTokenStore(token: "t")
        )

        do {
            _ = try await api.checkout(
                CheckoutRequest(
                    items: [CheckoutItem(productId: "p1", quantity: 5)],
                    courier: "JNE REG",
                    address: CheckoutAddress(
                        recipientName: "A", phone: "1", addressLine: "B", city: "Jakarta"
                    )
                )
            )
            XCTFail("expected outOfStock")
        } catch APIError.outOfStock(let product, let available, let message) {
            XCTAssertEqual(product, "Salmon Pâté")
            XCTAssertEqual(available, 2)
            XCTAssertEqual(message, "Salmon Pâté tinggal 2.")
        }
    }

    func testRegisterConflictIsEmailTaken() async throws {
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(status: 409, json: #"{"error":"email already registered"}"#),
            tokenStore: InMemoryTokenStore()
        )

        do {
            _ = try await api.register(
                RegisterRequest(email: "a@b.co", name: "A", password: "supersecret")
            )
            XCTFail("expected emailTaken")
        } catch APIError.emailTaken(let message) {
            XCTAssertEqual(message, "email already registered")
        }
    }

    func testPaymentsNotConfiguredIsDistinctFromFailure() async throws {
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(
                status: 503,
                json: #"{"error":"payments are not configured on this deployment"}"#
            ),
            tokenStore: InMemoryTokenStore(token: "t")
        )

        do {
            _ = try await api.createPayment(orderId: "o1")
            XCTFail("expected unavailable")
        } catch APIError.unavailable(let message) {
            XCTAssertTrue(message.contains("not configured"))
        }
    }

    func testShippingFailureIs502() async throws {
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(status: 502, json: #"{"error":"could not calculate shipping"}"#),
            tokenStore: InMemoryTokenStore(token: "t")
        )

        do {
            _ = try await api.checkout(
                CheckoutRequest(
                    items: [CheckoutItem(productId: "p", quantity: 1)],
                    courier: "GoSend",
                    address: CheckoutAddress(
                        recipientName: "A", phone: "1", addressLine: "B", city: "Medan"
                    )
                )
            )
            XCTFail("expected shippingUnavailable")
        } catch APIError.shippingUnavailable {
            // distinct from a stock conflict, so the UI can suggest another courier
        }
    }

    func testEmptyBodyOnEffectEndpointIsNotAnError() async throws {
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(responses: [HTTPResponse(status: 200)]),
            tokenStore: InMemoryTokenStore(token: "t")
        )

        try await api.confirmReceived(orderId: "o1")
    }
}

// MARK: - Cart

final class CartLogicTests: XCTestCase {

    func testAddRespectsStockAcrossRepeatedAdds() {
        var lines: [CartLine] = []

        let first = CartLogic.add(productId: "p", quantity: 2, availableStock: 3, to: lines)
        lines = first.lines
        XCTAssertEqual(first.added, 2)

        // Headroom counts what is already in the cart, so a second add cannot exceed
        // stock — the bug the web buy box had to fix.
        let second = CartLogic.add(productId: "p", quantity: 5, availableStock: 3, to: lines)
        lines = second.lines
        XCTAssertEqual(second.added, 1)
        XCTAssertEqual(CartLogic.quantity(of: "p", in: lines), 3)

        let third = CartLogic.add(productId: "p", quantity: 1, availableStock: 3, to: lines)
        XCTAssertEqual(third.added, 0)
    }

    func testSoldOutProductCannotBeAdded() {
        let result = CartLogic.add(productId: "p", quantity: 1, availableStock: 0, to: [])
        XCTAssertEqual(result.added, 0)
        XCTAssertTrue(result.lines.isEmpty)
    }

    func testSanitiseTreatsStorageAsUntrusted() {
        let hostile = [
            CartLine(productId: "p1", quantity: -4),
            CartLine(productId: "", quantity: 2),
            CartLine(productId: "p2", quantity: 5_000_000),
            CartLine(productId: "p3", quantity: 1),
            CartLine(productId: "p3", quantity: 2),
        ]

        let clean = CartLogic.sanitise(hostile)

        XCTAssertEqual(clean.count, 2)
        XCTAssertNil(clean.first { $0.productId == "p1" })
        XCTAssertEqual(CartLogic.quantity(of: "p2", in: clean), CartLogic.maxQuantity)
        // Duplicate ids merge rather than producing two lines for one product.
        XCTAssertEqual(CartLogic.quantity(of: "p3", in: clean), 3)
    }

    func testSettingQuantityToZeroRemovesTheLine() {
        let lines = CartLogic.setQuantity(productId: "p", quantity: 0, in: [
            CartLine(productId: "p", quantity: 3)
        ])
        XCTAssertTrue(lines.isEmpty)
    }

    /// The leak found while testing the web cart: ownership tracked only in memory meant
    /// a session ending without sign-out left the next user holding the previous cart.
    func testAnotherUsersCartIsDiscarded() {
        let contents = CartContents(owner: "user-a", lines: [CartLine(productId: "p", quantity: 2)])

        let reconciled = CartLogic.reconcile(contents, signedInAs: "user-b")

        XCTAssertEqual(reconciled.owner, "user-b")
        XCTAssertTrue(reconciled.lines.isEmpty)
    }

    func testAnonymousCartIsClaimedOnSignIn() {
        let contents = CartContents(owner: nil, lines: [CartLine(productId: "p", quantity: 2)])

        let reconciled = CartLogic.reconcile(contents, signedInAs: "user-a")

        XCTAssertEqual(reconciled.owner, "user-a")
        XCTAssertEqual(reconciled.lines.count, 1)
    }

    func testSignOutKeepsItemsButDropsTheClaim() {
        let contents = CartContents(owner: "user-a", lines: [CartLine(productId: "p", quantity: 2)])

        let reconciled = CartLogic.reconcile(contents, signedInAs: nil)

        XCTAssertNil(reconciled.owner)
        // Signing out to switch accounts should not empty a cart mid-shop.
        XCTAssertEqual(reconciled.lines.count, 1)
    }

    func testStockReconciliationRemovesAndClamps() {
        let lines = [
            CartLine(productId: "gone", quantity: 1),
            CartLine(productId: "soldout", quantity: 1),
            CartLine(productId: "low", quantity: 5),
            CartLine(productId: "fine", quantity: 2),
        ]

        let result = CartLogic.reconcileStock(
            lines: lines,
            stockByProduct: ["soldout": 0, "low": 2, "fine": 9],
            namesByProduct: ["soldout": "Sold Out Treat", "low": "Low Kibble", "fine": "Fine Toy"]
        )

        XCTAssertEqual(result.lines.count, 2)
        XCTAssertEqual(CartLogic.quantity(of: "low", in: result.lines), 2)
        XCTAssertEqual(result.removed.count, 2)
        XCTAssertEqual(result.clamped, ["Low Kibble (sisa 2)"])
    }
}

// MARK: - Formatting

final class FormattingTests: XCTestCase {

    func testRupiahUsesDotSeparators() {
        XCTAssertEqual(formatIDR(1_234_567), "Rp1.234.567")
        XCTAssertEqual(formatIDR(156_000), "Rp156.000")
        XCTAssertEqual(formatIDR(0), "Rp0")
    }

    func testTimestampsParseWithAndWithoutFractionalSeconds() {
        // Go omits fractional seconds when they are zero, so both forms arrive in
        // practice; handling only one silently drops half the timestamps.
        XCTAssertNotNil(parseTimestamp("2026-08-20T10:00:00Z"))
        XCTAssertNotNil(parseTimestamp("2026-08-20T10:00:00.123456Z"))
        XCTAssertNil(parseTimestamp(nil))
        XCTAssertNil(parseTimestamp(""))
        XCTAssertNil(parseTimestamp("not a date"))
    }

    /// Uploads are served from the host root, not from under /api/v1.
    func testUploadPathResolvesAgainstTheOriginNotTheApiPath() throws {
        let url = try XCTUnwrap(absoluteURL("/uploads/abc.jpg", apiBaseURL: baseURL))
        XCTAssertEqual(url.absoluteString, "http://localhost:8080/uploads/abc.jpg")
    }

    func testAbsoluteUrlsPassThrough() throws {
        let url = try XCTUnwrap(
            absoluteURL("https://cdn.example.com/a.jpg", apiBaseURL: baseURL)
        )
        XCTAssertEqual(url.absoluteString, "https://cdn.example.com/a.jpg")
    }

    func testEmptyPhotoPathIsNil() {
        XCTAssertNil(absoluteURL("", apiBaseURL: baseURL))
        XCTAssertNil(absoluteURL(nil, apiBaseURL: baseURL))
    }
}

// MARK: - Bookings

final class BookingTests: XCTestCase {

    func testBookingsDecodeWithServiceAndPet() async throws {
        let json = """
        {"bookings":[{"id":"b1","userId":"u1","petId":"p1","serviceId":"s1",
        "startsAt":"2026-12-15T03:00:00Z","price":85000,"note":"","status":"confirmed",
        "service":{"id":"s1","kind":"grooming","name":"Mandi","price":85000,
        "durationMinutes":60,"capacity":2,"petCategory":"cat",
        "partnerId":"sh1","partner":{"id":"sh1","name":"Paw Spa","city":"Bandung"}},
        "pet":{"id":"p1","name":"Mochi","petType":"cat"}},
        {"id":"b2","startsAt":"2026-12-10T03:00:00Z","price":1,"status":"on_hold"}]}
        """
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(status: 200, json: json),
            tokenStore: InMemoryTokenStore(token: "t")
        )

        let bookings = try await api.bookings()

        XCTAssertEqual(bookings.count, 2)
        XCTAssertEqual(bookings[0].service?.kindLabel, "Grooming")
        XCTAssertEqual(bookings[0].service?.shopLabel, "Paw Spa · Bandung")
        XCTAssertEqual(bookings[0].service?.partner?.address, "")
        XCTAssertEqual(bookings[0].pet?.name, "Mochi")
        XCTAssertEqual(bookings[0].statusLabel, "Terkonfirmasi")
        // An unknown status shows as itself instead of emptying the list.
        XCTAssertEqual(bookings[1].statusLabel, "on_hold")
        XCTAssertFalse(bookings[1].canCancel())
    }

    func testCancelOnlyBeforeAConfirmedBookingStarts() async throws {
        let json = """
        {"booking":{"id":"b1","startsAt":"2026-12-15T03:00:00Z","price":1,"status":"confirmed"}}
        """
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(status: 200, json: json),
            tokenStore: InMemoryTokenStore(token: "t")
        )
        let booking = try await api.createBooking(
            BookingRequest(serviceId: "s1", petId: "p1", startsAt: "2026-12-15T03:00:00Z", note: "")
        )
        let before = try XCTUnwrap(parseTimestamp("2026-12-15T02:00:00Z"))
        let after = try XCTUnwrap(parseTimestamp("2026-12-15T04:00:00Z"))
        XCTAssertTrue(booking.canCancel(now: before))
        XCTAssertFalse(booking.canCancel(now: after))
    }

    /// Slots are shop times: 03:00 UTC is 10.00 in Jakarta, whatever the phone's zone.
    func testSlotTimesShowInJakartaTime() {
        XCTAssertEqual(formatSlotTime("2026-12-15T03:00:00Z"), "10.00")
        XCTAssertNil(formatSlotTime(nil))
    }

    /// 20:00 UTC on the 14th is already the 15th in Jakarta.
    func testBookingDaysStartFromTheShopsToday() throws {
        let now = try XCTUnwrap(parseTimestamp("2026-12-14T20:00:00Z"))
        XCTAssertEqual(bookingDays(count: 2, from: now), ["2026-12-15", "2026-12-16"])
    }
}

// MARK: - Pet Passport

final class PassportTests: XCTestCase {

    func testPassportDecodesHealthAndRecords() async throws {
        let json = """
        {"pet":{"id":"p1","name":"Mochi","petType":"cat","weightKg":4.25,"allergies":"ayam"},
        "records":[{"id":"r1","petId":"p1","kind":"vaccine","name":"Tricat",
        "givenOn":"2026-01-10","nextDueOn":"2027-01-10","note":"","createdAt":"2026-01-10T03:00:00Z"},
        {"id":"r2","kind":"flea","name":"Revolution","givenOn":"2026-11-01"}]}
        """
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(status: 200, json: json),
            tokenStore: InMemoryTokenStore(token: "t")
        )

        let passport = try await api.passport(petId: "p1")

        XCTAssertEqual(passport.pet.weightKg, 4.25)
        XCTAssertEqual(passport.pet.allergies, "ayam")
        XCTAssertEqual(passport.records[0].kindLabel, "Vaksin")
        XCTAssertEqual(passport.records[1].nextDueOn, "")
    }

    func testUpcomingDosesDecode() async throws {
        let json = """
        {"upcoming":[{"petId":"p1","petName":"Mochi","kind":"flea","name":"Revolution","nextDueOn":"2026-12-01"},
        {"petId":"p1","petName":"Mochi","kind":"vaccine","name":"Tricat","nextDueOn":"2027-01-10"}]}
        """
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(status: 200, json: json),
            tokenStore: InMemoryTokenStore(token: "t")
        )

        let doses = try await api.upcomingDoses()

        XCTAssertEqual(doses.map(\.kindLabel), ["Obat kutu", "Vaksin"])
        XCTAssertEqual(doses[0].id, "p1-flea")
        XCTAssertEqual(doses[1].nextDueOn, "2027-01-10")
    }

    func testDueStateGradesTheNextDose() {
        let today = "2026-12-14"
        XCTAssertNil(dueState("", today: today))
        XCTAssertEqual(dueState("2026-12-13", today: today), .overdue)
        XCTAssertEqual(dueState("2026-12-14", today: today), .soon)
        XCTAssertEqual(dueState("2026-12-28", today: today), .soon)
        XCTAssertEqual(dueState("2026-12-29", today: today), .ok)
    }

    /// 20:00 UTC on the 14th is already the 15th in Jakarta.
    func testTodayIsTheJakartaDay() throws {
        let now = try XCTUnwrap(parseTimestamp("2026-12-14T20:00:00Z"))
        XCTAssertEqual(todayInJakarta(now), "2026-12-15")
    }
}

final class BookingPaymentTests: XCTestCase {

    /// A paid booking can't be paid again or cancelled in the app; refunds go via the shop.
    func testPaidBookingCannotBePaidOrCancelled() async throws {
        let json = """
        {"bookings":[
        {"id":"b1","startsAt":"2026-12-15T03:00:00Z","price":85000,"status":"confirmed"},
        {"id":"b2","startsAt":"2026-12-15T03:00:00Z","price":85000,"status":"confirmed",
         "paidAt":"2026-12-14T04:00:00Z"}]}
        """
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(status: 200, json: json),
            tokenStore: InMemoryTokenStore(token: "t")
        )
        let bookings = try await api.bookings()
        let before = try XCTUnwrap(parseTimestamp("2026-12-15T02:00:00Z"))

        XCTAssertFalse(bookings[0].isPaid)
        XCTAssertTrue(bookings[0].canPay(now: before))
        XCTAssertTrue(bookings[1].isPaid)
        XCTAssertFalse(bookings[1].canPay(now: before))
        XCTAssertFalse(bookings[1].canCancel(now: before))
    }

    func testPickupAtBooking() async throws {
        // A pickup checkout names the booking and leaves courier and address out.
        let body = try JSONEncoder().encode(
            CheckoutRequest(items: [CheckoutItem(productId: "p1", quantity: 1)], pickupBookingId: "b1")
        )
        let sent = try XCTUnwrap(JSONSerialization.jsonObject(with: body) as? [String: Any])
        XCTAssertEqual(sent["pickupBookingId"] as? String, "b1")
        XCTAssertNil(sent["courier"])
        XCTAssertNil(sent["address"])

        let json = """
        {"bookings":[{"id":"b1","startsAt":"2026-12-15T03:00:00Z","price":1,"status":"confirmed",
        "pickupOrders":[{"id":"o1","totalAmount":50000,"status":"paid","pickupBookingId":"b1",
        "items":[{"productId":"p1","quantity":2,"priceAtPurchase":25000,"productName":"Pasir"}]}]}]}
        """
        let api = PetCommerceAPI(
            baseURL: baseURL,
            transport: StubTransport(status: 200, json: json),
            tokenStore: InMemoryTokenStore(token: "t")
        )
        let bookings = try await api.bookings()
        let booking = try XCTUnwrap(bookings.first)
        XCTAssertEqual(booking.pickupOrders.first?.items.first?.productName, "Pasir")
        XCTAssertEqual(booking.pickupOrders.first?.pickupBookingId, "b1")
        let start = try XCTUnwrap(parseTimestamp(booking.startsAt))
        XCTAssertTrue(booking.canPickup(now: start.addingTimeInterval(-3600)))
        XCTAssertTrue(booking.canPickup(now: start.addingTimeInterval(6 * 3600)))
        XCTAssertFalse(booking.canPickup(now: start.addingTimeInterval(13 * 3600)))
    }
}
