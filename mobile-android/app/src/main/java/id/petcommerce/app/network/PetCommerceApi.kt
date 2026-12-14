package id.petcommerce.app.network

import id.petcommerce.app.data.AddressEnvelope
import id.petcommerce.app.data.BookingEnvelope
import id.petcommerce.app.data.BookingRequest
import id.petcommerce.app.data.BookingsEnvelope
import id.petcommerce.app.data.AddressRequest
import id.petcommerce.app.data.AddressesEnvelope
import id.petcommerce.app.data.CheckoutRequest
import id.petcommerce.app.data.CitiesEnvelope
import id.petcommerce.app.data.HealthRecordEnvelope
import id.petcommerce.app.data.HealthRecordRequest
import id.petcommerce.app.data.HealthRequest
import id.petcommerce.app.data.LoginRequest
import id.petcommerce.app.data.OkEnvelope
import id.petcommerce.app.data.OrderEnvelope
import id.petcommerce.app.data.OrdersEnvelope
import id.petcommerce.app.data.PassportEnvelope
import id.petcommerce.app.data.UpcomingEnvelope
import id.petcommerce.app.data.PaymentSessionEnvelope
import id.petcommerce.app.data.PetEnvelope
import id.petcommerce.app.data.PetRequest
import id.petcommerce.app.data.PetsEnvelope
import id.petcommerce.app.data.ProductEnvelope
import id.petcommerce.app.data.ProductsEnvelope
import id.petcommerce.app.data.QuotesEnvelope
import id.petcommerce.app.data.RegisterRequest
import id.petcommerce.app.data.ServicesEnvelope
import id.petcommerce.app.data.SlotsEnvelope
import id.petcommerce.app.data.UserEnvelope
import okhttp3.MultipartBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Part
import retrofit2.http.Path
import retrofit2.http.Query

/**
 * The full authenticated surface of the Golang API. Every method returns
 * [Response] rather than the body directly, so the repository can map status codes to
 * typed [ApiException]s — Retrofit's own HttpException carries the code but forces
 * every caller to re-parse the error body.
 */
interface PetCommerceApi {

    // ---- auth ----------------------------------------------------------------

    @POST("auth/register")
    suspend fun register(@Body body: RegisterRequest): Response<UserEnvelope>

    @POST("auth/login")
    suspend fun login(@Body body: LoginRequest): Response<UserEnvelope>

    @POST("auth/logout")
    suspend fun logout(): Response<OkEnvelope>

    @GET("auth/me")
    suspend fun me(): Response<UserEnvelope>

    // ---- catalog (public) ----------------------------------------------------

    @GET("products")
    suspend fun products(
        @Query("petCategory") petCategory: String? = null,
        @Query("category") category: String? = null,
        @Query("q") query: String? = null,
    ): Response<ProductsEnvelope>

    @GET("products/{id}")
    suspend fun product(@Path("id") id: String): Response<ProductEnvelope>

    // ---- pets ----------------------------------------------------------------

    @GET("pets")
    suspend fun pets(): Response<PetsEnvelope>

    @POST("pets")
    suspend fun createPet(@Body body: PetRequest): Response<PetEnvelope>

    @PUT("pets/{id}")
    suspend fun updatePet(@Path("id") id: String, @Body body: PetRequest): Response<PetEnvelope>

    @DELETE("pets/{id}")
    suspend fun deletePet(@Path("id") id: String): Response<OkEnvelope>

    @Multipart
    @POST("pets/{id}/photo")
    suspend fun uploadPetPhoto(
        @Path("id") id: String,
        @Part photo: MultipartBody.Part,
    ): Response<PetEnvelope>

    // ---- addresses -----------------------------------------------------------

    @GET("addresses")
    suspend fun addresses(): Response<AddressesEnvelope>

    @POST("addresses")
    suspend fun createAddress(@Body body: AddressRequest): Response<AddressEnvelope>

    @PUT("addresses/{id}")
    suspend fun updateAddress(
        @Path("id") id: String,
        @Body body: AddressRequest,
    ): Response<AddressEnvelope>

    @DELETE("addresses/{id}")
    suspend fun deleteAddress(@Path("id") id: String): Response<OkEnvelope>

    // ---- shipping ------------------------------------------------------------

    @GET("shipping/quotes")
    suspend fun shippingQuotes(
        @Query("city") city: String,
        @Query("weightGrams") weightGrams: Int,
    ): Response<QuotesEnvelope>

    @GET("shipping/cities")
    suspend fun shippingCities(): Response<CitiesEnvelope>

    // ---- orders --------------------------------------------------------------

    @POST("orders/checkout")
    suspend fun checkout(@Body body: CheckoutRequest): Response<OrderEnvelope>

    @GET("orders")
    suspend fun orders(): Response<OrdersEnvelope>

    @GET("orders/{id}")
    suspend fun order(@Path("id") id: String): Response<OrderEnvelope>

    @POST("orders/{id}/payment")
    suspend fun createPayment(@Path("id") id: String): Response<PaymentSessionEnvelope>

    @POST("orders/{id}/received")
    suspend fun confirmReceived(@Path("id") id: String): Response<OkEnvelope>

    // ---- service bookings ----------------------------------------------------

    @GET("services")
    suspend fun services(): Response<ServicesEnvelope>

    @GET("services/{id}/slots")
    suspend fun slots(@Path("id") id: String, @Query("date") date: String): Response<SlotsEnvelope>

    @POST("bookings")
    suspend fun createBooking(@Body body: BookingRequest): Response<BookingEnvelope>

    @GET("bookings")
    suspend fun bookings(): Response<BookingsEnvelope>

    @POST("bookings/{id}/cancel")
    suspend fun cancelBooking(@Path("id") id: String): Response<OkEnvelope>

    @POST("bookings/{id}/payment")
    suspend fun payBooking(@Path("id") id: String): Response<PaymentSessionEnvelope>

    // ---- Pet Passport ----------------------------------------------------------

    @GET("passport/upcoming")
    suspend fun upcomingDoses(): Response<UpcomingEnvelope>

    @GET("pets/{id}/passport")
    suspend fun passport(@Path("id") petId: String): Response<PassportEnvelope>

    @PUT("pets/{id}/health")
    suspend fun updateHealth(@Path("id") petId: String, @Body body: HealthRequest): Response<PetEnvelope>

    @POST("pets/{id}/records")
    suspend fun addHealthRecord(
        @Path("id") petId: String,
        @Body body: HealthRecordRequest,
    ): Response<HealthRecordEnvelope>

    @DELETE("pets/{id}/records/{recordId}")
    suspend fun deleteHealthRecord(
        @Path("id") petId: String,
        @Path("recordId") recordId: String,
    ): Response<OkEnvelope>
}
