package id.petcommerce.app.data

import com.squareup.moshi.Moshi
import id.petcommerce.app.network.ApiException
import id.petcommerce.app.network.PetCommerceApi
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import retrofit2.Response
import java.io.File
import java.io.IOException

/**
 * The app's only door to the API. Screens call this and get either a value or a typed
 * [ApiException]; no ViewModel touches Retrofit or HTTP status codes.
 */
class PetCommerceRepository(
    private val api: PetCommerceApi,
    private val tokenStore: TokenStore,
    moshi: Moshi,
) {
    private val errorAdapter = moshi.adapter(ErrorEnvelope::class.java)

    // ---- auth ----------------------------------------------------------------

    suspend fun signIn(email: String, password: String, keepSignedIn: Boolean): User {
        // Recorded before the call: the token arrives on the response, where the
        // interceptor harvests it, and by then the checkbox state is out of reach.
        tokenStore.setPersistPreference(keepSignedIn)
        return call {
            api.login(LoginRequest(email = email, password = password, keepSignedIn = keepSignedIn))
        }.user
    }

    suspend fun register(
        email: String,
        name: String,
        password: String,
        phone: String,
        city: String,
        marketingOptIn: Boolean,
    ): User {
        // A brand-new account stays signed in; there is no checkbox on sign-up.
        tokenStore.setPersistPreference(true)
        return call(
            onConflict = { ApiException.EmailTaken(it.error ?: "Email itu sudah terdaftar.") },
        ) {
            api.register(
                RegisterRequest(
                    email = email,
                    name = name,
                    password = password,
                    phone = phone,
                    city = city,
                    marketingOptIn = marketingOptIn,
                )
            )
        }.user
    }

    /** Resolves the stored token to a user, or throws [ApiException.Unauthorized]. */
    suspend fun me(): User = call { api.me() }.user

    /**
     * Clears the token locally whatever the server says.
     *
     * The endpoint only clears a cookie this client never uses, so a failed request is
     * no reason to keep the user signed in on the device. Note the JWT stays valid
     * server-side until it expires — there is no denylist yet, the same gap the web
     * client has.
     */
    suspend fun signOut() {
        try {
            api.logout()
        } catch (_: IOException) {
            // Offline sign-out still signs out.
        } finally {
            tokenStore.clear()
        }
    }

    val hasSession: Boolean get() = tokenStore.hasToken

    // ---- catalog -------------------------------------------------------------

    suspend fun products(
        petCategory: String? = null,
        category: String? = null,
        query: String? = null,
    ): List<Product> = call {
        api.products(
            petCategory = petCategory?.takeIf { it.isNotBlank() },
            category = category?.takeIf { it.isNotBlank() },
            query = query?.takeIf { it.isNotBlank() },
        )
    }.products

    suspend fun product(id: String): Product = call { api.product(id) }.product

    // ---- pets ----------------------------------------------------------------

    suspend fun pets(): List<Pet> = call { api.pets() }.pets

    suspend fun createPet(name: String, petType: PetType, breed: String, ageYears: Int): Pet =
        call { api.createPet(PetRequest(name, petType.wire, breed, ageYears)) }.pet

    suspend fun updatePet(id: String, name: String, petType: PetType, breed: String, ageYears: Int): Pet =
        call { api.updatePet(id, PetRequest(name, petType.wire, breed, ageYears)) }.pet

    suspend fun deletePet(id: String) {
        call { api.deletePet(id) }
    }

    suspend fun uploadPetPhoto(petId: String, file: File, mimeType: String): Pet {
        val body = file.asRequestBody(mimeType.toMediaTypeOrNull())
        // The server discards the client's filename and sniffs the real type from the
        // file's leading bytes, so neither of these is load-bearing for security.
        val part = MultipartBody.Part.createFormData("photo", file.name, body)
        return call { api.uploadPetPhoto(petId, part) }.pet
    }

    // ---- addresses -----------------------------------------------------------

    suspend fun addresses(): List<Address> = call { api.addresses() }.addresses

    suspend fun createAddress(request: AddressRequest): Address =
        call { api.createAddress(request) }.address

    suspend fun updateAddress(id: String, request: AddressRequest): Address =
        call { api.updateAddress(id, request) }.address

    suspend fun deleteAddress(id: String) {
        call { api.deleteAddress(id) }
    }

    // ---- shipping ------------------------------------------------------------

    /**
     * Returns the couriers that can carry [weightGrams] to [city].
     *
     * An unserviceable city is a 200 with an empty list and an explanation, not an
     * error — typing a city that isn't covered is a normal thing for a user to do.
     */
    suspend fun shippingQuotes(city: String, weightGrams: Int): QuotesEnvelope =
        call { api.shippingQuotes(city, weightGrams) }

    suspend fun shippingCities(): List<String> = call { api.shippingCities() }.cities

    // ---- orders --------------------------------------------------------------

    suspend fun checkout(
        items: List<CheckoutItem>,
        courier: String,
        address: CheckoutAddress,
    ): Order = call(
        onConflict = { body ->
            ApiException.OutOfStock(
                product = body.product,
                available = body.available,
                message = body.product?.let { name ->
                    val left = body.available ?: 0
                    if (left <= 0) {
                        "$name baru aja habis."
                    } else {
                        "$name tinggal $left."
                    }
                } ?: "Salah satu barangmu baru aja dibeli orang lain sampai habis.",
            )
        },
    ) { api.checkout(CheckoutRequest(items, courier, address)) }.order

    suspend fun orders(): List<Order> = call { api.orders() }.orders

    suspend fun order(id: String): Order = call { api.order(id) }.order

    /** Creates or re-returns the gateway payment session for an order (FR-4.1). */
    suspend fun createPayment(orderId: String): PaymentSessionEnvelope =
        call(
            onConflict = { ApiException.Conflict(it.error ?: "Pesanan ini nggak sedang menunggu pembayaran.") },
        ) { api.createPayment(orderId) }

    // ---- service bookings (PRD Flow 3) ---------------------------------------

    suspend fun services(): List<Service> = call { api.services() }.services

    /** [date] is YYYY-MM-DD in shop time. */
    suspend fun slots(serviceId: String, date: String): List<Slot> =
        call { api.slots(serviceId, date) }.slots

    suspend fun createBooking(serviceId: String, petId: String, startsAt: String, note: String): Booking =
        call { api.createBooking(BookingRequest(serviceId, petId, startsAt, note)) }.booking

    suspend fun bookings(): List<Booking> = call { api.bookings() }.bookings

    suspend fun cancelBooking(id: String) {
        call { api.cancelBooking(id) }
    }

    /** Creates or re-returns the Midtrans page for a booking. */
    suspend fun payBooking(id: String): PaymentSessionEnvelope =
        call(
            onConflict = { ApiException.Conflict(it.error ?: "Booking ini udah nggak bisa dibayar online.") },
        ) { api.payBooking(id) }

    // ---- Pet Passport -----------------------------------------------------------

    suspend fun passport(petId: String): PassportEnvelope = call { api.passport(petId) }

    /** Next planned dose per pet and kind, soonest (or most overdue) first. */
    suspend fun upcomingDoses(): List<UpcomingDose> = call { api.upcomingDoses() }.upcoming

    suspend fun updateHealth(petId: String, weightKg: Double, allergies: String): Pet =
        call { api.updateHealth(petId, HealthRequest(weightKg, allergies)) }.pet

    suspend fun addHealthRecord(petId: String, request: HealthRecordRequest): HealthRecord =
        call { api.addHealthRecord(petId, request) }.record

    suspend fun deleteHealthRecord(petId: String, recordId: String) {
        call { api.deleteHealthRecord(petId, recordId) }
    }

    suspend fun confirmReceived(orderId: String) {
        call(
            onConflict = {
                ApiException.Conflict(
                    it.error ?: "Pesanan ini belum bisa dikonfirmasi diterima."
                )
            },
        ) { api.confirmReceived(orderId) }
    }

    // ---- plumbing ------------------------------------------------------------

    /**
     * Runs a call and turns the outcome into either a body or an [ApiException].
     *
     * 409 is the one code whose meaning depends on the endpoint — a taken email on
     * register, vanished stock on checkout, a bad state transition elsewhere — so
     * callers that care pass [onConflict].
     */
    private suspend fun <T> call(
        onConflict: ((ErrorEnvelope) -> ApiException)? = null,
        block: suspend () -> Response<T>,
    ): T {
        val response = try {
            block()
        } catch (io: IOException) {
            throw ApiException.Offline(io)
        } catch (t: Throwable) {
            // A decode failure on a 2xx body surfaces here, as does anything Retrofit
            // could not turn into a Response at all.
            throw ApiException.Unreadable(t)
        }

        if (response.isSuccessful) {
            return response.body() ?: throw ApiException.Unreadable(
                IllegalStateException("empty body for ${response.raw().request.url}")
            )
        }

        val error = parseError(response)

        throw when (response.code()) {
            401 -> {
                // The stored token is no longer accepted; stop presenting it so the app
                // shows a sign-in screen instead of retrying with a dead credential.
                tokenStore.clear()
                ApiException.Unauthorized(error.error ?: "Silakan masuk lagi.")
            }
            403 -> ApiException.Forbidden(error.error ?: "Kamu nggak punya akses ke situ.")
            404 -> ApiException.NotFound(error.error ?: "Itu udah nggak tersedia.")
            409 -> onConflict?.invoke(error) ?: ApiException.Conflict(error.error ?: "Itu nggak berhasil.")
            413 -> ApiException.Invalid(error.error ?: "File-nya terlalu besar.")
            415 -> ApiException.Invalid(error.error ?: "Jenis file itu nggak didukung.")
            429 -> ApiException.RateLimited(error.error ?: "Terlalu banyak percobaan. Coba lagi sebentar lagi.")
            502 -> ApiException.ShippingUnavailable(
                error.error ?: "Ongkir ke alamat itu belum bisa dihitung."
            )
            503 -> ApiException.Unavailable(error.error ?: "Fitur itu belum tersedia di server ini.")
            in 400..499 -> ApiException.Invalid(error.error ?: "Permintaan itu ditolak.")
            else -> ApiException.Server(error.error ?: "Ada masalah di sistem kami.")
        }
    }

    /** Error bodies are best-effort: a proxy may return HTML, and that must not crash. */
    private fun parseError(response: Response<*>): ErrorEnvelope {
        val raw = runCatching { response.errorBody()?.string() }.getOrNull()
        if (raw.isNullOrBlank()) return ErrorEnvelope()
        return runCatching { errorAdapter.fromJson(raw) }.getOrNull() ?: ErrorEnvelope()
    }
}
