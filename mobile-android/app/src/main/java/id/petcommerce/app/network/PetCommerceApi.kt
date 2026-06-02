package id.petcommerce.app.network

import id.petcommerce.app.data.Order
import id.petcommerce.app.data.Pet
import id.petcommerce.app.data.Product
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

// Endpoints mirror the PRD RESTful spec. Base URL points at the Golang backend.
// Use 10.0.2.2 to reach localhost from the Android emulator.
interface PetCommerceApi {

    @POST("auth/register")
    suspend fun register(@Body body: Map<String, String>): AuthResponse

    @POST("auth/login")
    suspend fun login(@Body body: Map<String, String>): AuthResponse

    @GET("products")
    suspend fun products(
        @Query("petCategory") petCategory: String? = null,
        @Query("category") category: String? = null,
        @Query("q") query: String? = null,
    ): ProductsResponse

    @GET("products/{id}")
    suspend fun product(@Path("id") id: String): ProductResponse

    @POST("pets")
    suspend fun createPet(@Body pet: Map<String, Any?>): PetResponse

    @POST("orders/checkout")
    suspend fun checkout(@Body body: Map<String, Any?>): OrderResponse

    @GET("orders")
    suspend fun orders(): OrdersResponse

    companion object {
        const val BASE_URL = "http://10.0.2.2:8080/api/v1/"

        fun create(): PetCommerceApi =
            Retrofit.Builder()
                .baseUrl(BASE_URL)
                .addConverterFactory(MoshiConverterFactory.create())
                .build()
                .create(PetCommerceApi::class.java)
    }
}

data class AuthResponse(val user: Map<String, Any?>)
data class ProductsResponse(val products: List<Product>)
data class ProductResponse(val product: Product)
data class PetResponse(val pet: Pet)
data class OrderResponse(val order: Order)
data class OrdersResponse(val orders: List<Order>)
