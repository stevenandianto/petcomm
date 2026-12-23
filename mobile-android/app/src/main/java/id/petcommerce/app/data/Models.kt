package id.petcommerce.app.data

import com.squareup.moshi.FromJson
import com.squareup.moshi.Json
import com.squareup.moshi.JsonClass
import com.squareup.moshi.ToJson
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

// Wire models for the Golang backend. Field names match the JSON tags in
// backend/internal/models/models.go; every class carries @JsonClass so KSP generates
// an adapter at compile time — the previous reflection-free setup could not decode
// anything at all, because Moshi was built without the Kotlin reflection adapter and
// no model was annotated.
//
// Timestamps stay as String: Go emits RFC 3339, and keeping the raw value means a
// malformed date from the server degrades to "no timestamp" instead of failing the
// whole response. Parsing happens in `asInstant()` below.

@JsonClass(generateAdapter = true)
data class Product(
    val id: String,
    val brand: String = "",
    val name: String,
    val description: String = "",
    val price: Long,
    val stock: Int,
    val weightGrams: Int,
    val category: String = "",
    val petCategory: String = "",
    val rating: Double = 0.0,
    val reviewCount: Int = 0,
)

@JsonClass(generateAdapter = true)
data class Pet(
    val id: String,
    val userId: String = "",
    val name: String,
    val petType: String,
    val breed: String = "",
    val ageYears: Int = 0,
    val photoUrl: String = "",
    val weightKg: Double = 0.0,
    val allergies: String = "",
)

/** The species the backend accepts, in the order the UI offers them (slide 30). */
enum class PetType(val wire: String, val label: String, val emoji: String) {
    Cat("cat", "Kucing", "🐱"),
    Dog("dog", "Anjing", "🐶"),
    Rabbit("rabbit", "Kelinci", "🐰"),
    Bird("bird", "Burung", "🐦"),
    Fish("fish", "Ikan", "🐠"),
    Other("other", "Lainnya", "🐾"),
    ;

    companion object {
        fun fromWire(value: String?): PetType? = entries.firstOrNull { it.wire == value }
    }
}

/** Catalog filters (FR-2.1). Mirrors models.ProductCategories. */
enum class ProductCategory(val wire: String, val label: String) {
    Food("food", "Makanan"),
    Treats("treats", "Camilan"),
    Toys("toys", "Mainan"),
    Health("health", "Kesehatan"),
    Accessories("accessories", "Aksesoris"),
    Grooming("grooming", "Grooming"),
}

@JsonClass(generateAdapter = true)
data class User(
    val id: String,
    val email: String,
    val name: String,
    val role: String = "customer",
    val phone: String = "",
    val city: String = "",
    val marketingOptIn: Boolean = false,
    val pets: List<Pet> = emptyList(),
    val createdAt: String? = null,
)

@JsonClass(generateAdapter = true)
data class Address(
    val id: String,
    val label: String,
    val recipientName: String,
    val phone: String,
    val addressLine: String,
    val city: String,
    val postalCode: String = "",
    val isDefault: Boolean = false,
)

@JsonClass(generateAdapter = true)
data class ShippingQuote(
    val courier: String,
    val cost: Long,
    val eta: String,
)

/**
 * Order lifecycle. [Unknown] is not a backend value — it is where an unrecognised one
 * lands, so a status added server-side later shows as "processing" instead of throwing
 * a decode error that empties the whole order list.
 */
enum class OrderStatus {
    WaitingForPayment,
    Paid,
    Shipped,
    Completed,
    Cancelled,
    Unknown,
}

/**
 * Hand-written so the fallback above is possible: Moshi's built-in enum adapter throws
 * on an unknown value, and the `withUnknownFallback` helper lives in moshi-adapters,
 * a dependency this is not worth adding.
 */
object OrderStatusAdapter {
    @FromJson
    fun fromJson(value: String): OrderStatus = when (value) {
        "waiting_for_payment" -> OrderStatus.WaitingForPayment
        "paid" -> OrderStatus.Paid
        "shipped" -> OrderStatus.Shipped
        "completed" -> OrderStatus.Completed
        "cancelled" -> OrderStatus.Cancelled
        else -> OrderStatus.Unknown
    }

    @ToJson
    fun toJson(status: OrderStatus): String = when (status) {
        OrderStatus.WaitingForPayment -> "waiting_for_payment"
        OrderStatus.Paid -> "paid"
        OrderStatus.Shipped -> "shipped"
        OrderStatus.Completed -> "completed"
        OrderStatus.Cancelled -> "cancelled"
        // Never sent to the server; the app has no endpoint that writes a status.
        OrderStatus.Unknown -> "unknown"
    }
}

@JsonClass(generateAdapter = true)
data class OrderItem(
    val id: String = "",
    val orderId: String = "",
    val productId: String,
    val quantity: Int,
    val priceAtPurchase: Long,
    /** Filled in on a booking's pickup orders only. */
    val productName: String = "",
)

@JsonClass(generateAdapter = true)
data class Order(
    val id: String,
    val userId: String = "",
    val totalAmount: Long,
    val shippingCost: Long = 0,
    val courier: String = "",
    val recipientName: String = "",
    val phone: String = "",
    val addressLine: String = "",
    val city: String = "",
    val postalCode: String = "",
    /** Set when the order is collected at this booking instead of shipped. */
    val pickupBookingId: String? = null,
    val paymentRedirectUrl: String? = null,
    val trackingNumber: String = "",
    val status: OrderStatus,
    // `omitempty` on the Go side means the key is absent for an order with no items,
    // so this needs a default rather than being required.
    val items: List<OrderItem> = emptyList(),
    val createdAt: String? = null,
    val paidAt: String? = null,
    val shippedAt: String? = null,
    val completedAt: String? = null,
    val cancelledAt: String? = null,
) {
    /** Terminal orders cannot change again, which is what the tab split needs. */
    val isActive: Boolean
        get() = status == OrderStatus.WaitingForPayment ||
            status == OrderStatus.Paid ||
            status == OrderStatus.Shipped ||
            status == OrderStatus.Unknown

    val productsTotal: Long get() = totalAmount - shippingCost
}

// ---- request bodies ----------------------------------------------------------

@JsonClass(generateAdapter = true)
data class LoginRequest(
    val email: String,
    val password: String,
    val keepSignedIn: Boolean,
)

@JsonClass(generateAdapter = true)
data class RegisterRequest(
    val email: String,
    val name: String,
    val password: String,
    val phone: String = "",
    val city: String = "",
    val marketingOptIn: Boolean = false,
)

@JsonClass(generateAdapter = true)
data class PetRequest(
    val name: String,
    val petType: String,
    val breed: String = "",
    val ageYears: Int = 0,
)

@JsonClass(generateAdapter = true)
data class AddressRequest(
    val label: String,
    val recipientName: String,
    val phone: String,
    val addressLine: String,
    val city: String,
    val postalCode: String = "",
    val isDefault: Boolean = false,
)

@JsonClass(generateAdapter = true)
data class CheckoutItem(
    val productId: String,
    val quantity: Int,
)

@JsonClass(generateAdapter = true)
data class CheckoutAddress(
    val recipientName: String,
    val phone: String,
    val addressLine: String,
    val city: String,
    val postalCode: String = "",
)

/**
 * No shippingCost field, matching the server: shipping is derived from destination
 * and weight server-side and is never accepted from a client.
 */
@JsonClass(generateAdapter = true)
data class CheckoutRequest(
    val items: List<CheckoutItem>,
    // A shipped order names a courier and an address. An order collected at a visit
    // ("Ambil sekalian grooming") names the booking instead. Moshi leaves nulls out.
    val courier: String? = null,
    val address: CheckoutAddress? = null,
    val pickupBookingId: String? = null,
)

// ---- response envelopes ------------------------------------------------------

@JsonClass(generateAdapter = true)
data class UserEnvelope(val user: User)

@JsonClass(generateAdapter = true)
data class ProductsEnvelope(val products: List<Product> = emptyList())

@JsonClass(generateAdapter = true)
data class ProductEnvelope(val product: Product)

@JsonClass(generateAdapter = true)
data class PetsEnvelope(val pets: List<Pet> = emptyList())

@JsonClass(generateAdapter = true)
data class PetEnvelope(val pet: Pet)

@JsonClass(generateAdapter = true)
data class AddressesEnvelope(val addresses: List<Address> = emptyList())

@JsonClass(generateAdapter = true)
data class AddressEnvelope(val address: Address)

@JsonClass(generateAdapter = true)
data class OrdersEnvelope(val orders: List<Order> = emptyList())

@JsonClass(generateAdapter = true)
data class OrderEnvelope(val order: Order)

/**
 * The shipping endpoint answers 200 with an empty list and an explanation when a city
 * is not served, so [error] and [cities] are part of the success shape.
 */
@JsonClass(generateAdapter = true)
data class QuotesEnvelope(
    val quotes: List<ShippingQuote> = emptyList(),
    val error: String? = null,
    val cities: List<String> = emptyList(),
)

@JsonClass(generateAdapter = true)
data class CitiesEnvelope(val cities: List<String> = emptyList())

@JsonClass(generateAdapter = true)
data class PaymentSessionEnvelope(
    @Json(name = "redirectUrl") val redirectUrl: String,
    val token: String? = null,
    val reused: Boolean = false,
)

@JsonClass(generateAdapter = true)
data class OkEnvelope(val ok: Boolean = false)

/** Shape of every error body the API returns, so messages can be surfaced verbatim. */
@JsonClass(generateAdapter = true)
data class ErrorEnvelope(
    val error: String? = null,
    val product: String? = null,
    val available: Int? = null,
    val status: String? = null,
)

// ---- formatting --------------------------------------------------------------

private val idrGrouping = DateTimeFormatter.ofPattern("d MMM yyyy · HH:mm", Locale.forLanguageTag("id-ID"))

/**
 * Rupiah with dot thousands separators.
 *
 * Locale.US is passed explicitly rather than relying on the default: `"%,d".format()`
 * uses the device locale, and on a device set to French the separator is a narrow
 * no-break space, which the old `replace(',', '.')` left untouched — producing
 * "Rp1 234 567" on some users' phones and "Rp1.234.567" on others.
 */
fun formatIdr(amount: Long): String =
    "Rp" + String.format(Locale.US, "%,d", amount).replace(',', '.')

/** Parses an RFC 3339 timestamp, or null if the server sent nothing usable. */
fun String?.asInstant(): Instant? =
    this?.takeIf { it.isNotBlank() }?.let {
        runCatching { Instant.parse(it) }.getOrNull()
    }

/** Human date for the order timeline; null timestamps render as no date at all. */
fun String?.asShortDateTime(): String? =
    asInstant()?.atZone(ZoneId.systemDefault())?.format(idrGrouping)

// ---- service bookings (PRD Flow 3) -------------------------------------------

/** Bookings are shop times, so they always show in Jakarta time. */
val ShopZone: ZoneId = ZoneId.of("Asia/Jakarta")

@JsonClass(generateAdapter = true)
data class Service(
    val id: String,
    val kind: String,
    val name: String,
    val description: String = "",
    val price: Long,
    val durationMinutes: Int,
    val capacity: Int = 0,
    /** Empty means any pet type. */
    val petCategory: String = "",
    val partnerId: String = "",
    val partner: Partner? = null,
) {
    /** "Shop · City", or empty when the server sent no shop. */
    val shopLabel: String
        get() = partner?.label.orEmpty()

    val kindLabel: String
        get() = when (kind) {
            "grooming" -> "Grooming"
            "daycare" -> "Daycare"
            "vet" -> "Klinik"
            else -> kind
        }
}

/** A partner shop that runs services; each has its own staff logins. */
@JsonClass(generateAdapter = true)
data class Partner(
    val id: String,
    val name: String,
    val city: String = "",
    val address: String = "",
) {
    val label: String
        get() = if (city.isBlank()) name else "$name · $city"
}

@JsonClass(generateAdapter = true)
data class Slot(val startsAt: String, val available: Int)

@JsonClass(generateAdapter = true)
data class Booking(
    val id: String,
    val startsAt: String,
    val price: Long,
    val note: String = "",
    // Kept as the wire string: an unknown future status then shows as itself instead
    // of failing to decode the whole list.
    val status: String,
    val service: Service? = null,
    val pet: Pet? = null,
    /** none, active or expired, from the pet's Pet Passport on the booking day. */
    val vaccineStatus: String = "",
    /** Set once Midtrans settles an online payment; null means pay at the shop. */
    val paidAt: String? = null,
    /** Shop orders collected at this visit. */
    val pickupOrders: List<Order> = emptyList(),
) {
    /**
     * Whether a shop order can still be collected at this visit. Matches the API: not
     * cancelled or finished, and not more than 12 hours past.
     */
    val canPickup: Boolean
        get() = status != "cancelled" && status != "completed" &&
            (startsAt.asInstant()?.isAfter(Instant.now().minusSeconds(12 * 3600)) ?: false)

    val isPaid: Boolean get() = !paidAt.isNullOrBlank()

    /** Online payment is offered until the visit starts, like cancelling. */
    val canPay: Boolean get() = canCancel && !isPaid

    val vaccineLabel: String?
        get() = when (vaccineStatus) {
            "active" -> "Vaksin aktif"
            "expired" -> "Vaksin lewat"
            "none" -> "Belum ada vaksin"
            else -> null
        }

    val statusLabel: String
        get() = when (status) {
            "confirmed" -> "Terkonfirmasi"
            "checked_in" -> "Sudah check-in"
            "in_progress" -> "Sedang dikerjakan"
            "ready_for_pickup" -> "Siap dijemput"
            "completed" -> "Selesai"
            "cancelled" -> "Dibatalkan"
            else -> status
        }

    val canCancel: Boolean
        get() = status == "confirmed" && paidAt.isNullOrBlank() &&
            (startsAt.asInstant()?.isAfter(Instant.now()) ?: false)
}

private val slotTime = DateTimeFormatter.ofPattern("HH.mm", Locale.forLanguageTag("id-ID"))
private val slotDate = DateTimeFormatter.ofPattern("EEEE, d MMMM", Locale.forLanguageTag("id-ID"))

fun String?.asSlotTime(): String? = asInstant()?.atZone(ShopZone)?.format(slotTime)

fun String?.asSlotDate(): String? = asInstant()?.atZone(ShopZone)?.format(slotDate)

@JsonClass(generateAdapter = true)
data class BookingRequest(
    val serviceId: String,
    val petId: String,
    val startsAt: String,
    val note: String,
)

@JsonClass(generateAdapter = true)
data class ServicesEnvelope(val services: List<Service> = emptyList())

@JsonClass(generateAdapter = true)
data class SlotsEnvelope(val slots: List<Slot> = emptyList())

@JsonClass(generateAdapter = true)
data class BookingsEnvelope(val bookings: List<Booking> = emptyList())

@JsonClass(generateAdapter = true)
data class BookingEnvelope(val booking: Booking)

// ---- Pet Passport (PRD: health profile and vaccine history) --------------------

@JsonClass(generateAdapter = true)
data class HealthRecord(
    val id: String,
    /** vaccine, flea or deworm; kept as the wire string like Booking.status. */
    val kind: String,
    val name: String,
    /** YYYY-MM-DD on the Jakarta calendar. */
    val givenOn: String,
    val nextDueOn: String = "",
    val note: String = "",
) {
    val kindLabel: String
        get() = HealthKind.fromWire(kind)?.label ?: kind
}

enum class HealthKind(val wire: String, val label: String) {
    Vaccine("vaccine", "Vaksin"),
    Flea("flea", "Obat kutu"),
    Deworm("deworm", "Obat cacing");

    companion object {
        fun fromWire(value: String): HealthKind? = entries.firstOrNull { it.wire == value }
    }
}

enum class DueState { Overdue, Soon, Ok }

/** Today on the Jakarta calendar, the day the backend checks dates against. */
fun todayInJakarta(): LocalDate = LocalDate.now(ShopZone)

/** Parses a YYYY-MM-DD day, or null when blank or malformed. */
fun String.asDay(): LocalDate? =
    takeIf { it.isNotBlank() }?.let { runCatching { LocalDate.parse(it) }.getOrNull() }

/** How close a next dose is: overdue, within 14 days, or later. Null when none is planned. */
fun dueState(nextDueOn: String, today: LocalDate = todayInJakarta()): DueState? {
    val due = nextDueOn.asDay() ?: return null
    return when {
        due.isBefore(today) -> DueState.Overdue
        !due.isAfter(today.plusDays(14)) -> DueState.Soon
        else -> DueState.Ok
    }
}

private val passportDay = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.forLanguageTag("id-ID"))

fun String.asPassportDay(): String? = asDay()?.format(passportDay)

/** The next planned dose of one kind for one of the user's pets (Home card). */
@JsonClass(generateAdapter = true)
data class UpcomingDose(
    val petId: String,
    val petName: String,
    val kind: String,
    val name: String,
    /** YYYY-MM-DD on the Jakarta calendar; may already be past. */
    val nextDueOn: String,
) {
    val kindLabel: String
        get() = HealthKind.fromWire(kind)?.label ?: kind
}

@JsonClass(generateAdapter = true)
data class UpcomingEnvelope(val upcoming: List<UpcomingDose> = emptyList())

@JsonClass(generateAdapter = true)
data class PassportEnvelope(val pet: Pet, val records: List<HealthRecord> = emptyList())

@JsonClass(generateAdapter = true)
data class HealthRequest(val weightKg: Double, val allergies: String)

@JsonClass(generateAdapter = true)
data class HealthRecordRequest(
    val kind: String,
    val name: String,
    val givenOn: String,
    val nextDueOn: String,
    val note: String,
)

@JsonClass(generateAdapter = true)
data class HealthRecordEnvelope(val record: HealthRecord)
