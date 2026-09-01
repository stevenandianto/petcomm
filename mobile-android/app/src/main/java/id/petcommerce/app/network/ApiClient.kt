package id.petcommerce.app.network

import id.petcommerce.app.BuildConfig
import id.petcommerce.app.data.OrderStatusAdapter
import id.petcommerce.app.data.TokenStore
import com.squareup.moshi.Moshi
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.Response
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import java.util.concurrent.TimeUnit

/**
 * Builds the one [PetCommerceApi] instance the app uses.
 *
 * The base URL comes from BuildConfig, which is set per build type in build.gradle.kts
 * — the emulator loopback for debug, a required https URL for release.
 */
object ApiClient {

    fun create(tokenStore: TokenStore): PetCommerceApi {
        val moshi = Moshi.Builder()
            .add(OrderStatusAdapter)
            .build()

        val builder = OkHttpClient.Builder()
            // Explicit timeouts. OkHttp's defaults are already finite, unlike Go's
            // default client, but naming them keeps a stalled backend from looking
            // like a frozen app for ten seconds at a time.
            .connectTimeout(10, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .writeTimeout(20, TimeUnit.SECONDS)
            .retryOnConnectionFailure(true)
            .addInterceptor(AuthInterceptor(tokenStore))

        if (BuildConfig.DEBUG) {
            // BASIC, not BODY: request bodies here contain passwords, and BODY would
            // write them to logcat where any app with READ_LOGS could read them.
            builder.addInterceptor(
                HttpLoggingInterceptor().apply { level = HttpLoggingInterceptor.Level.BASIC }
            )
        }

        return Retrofit.Builder()
            .baseUrl(BuildConfig.API_BASE_URL)
            .client(builder.build())
            .addConverterFactory(MoshiConverterFactory.create(moshi))
            .build()
            .create(PetCommerceApi::class.java)
    }
}

/**
 * Attaches the bearer token on the way out and harvests a new one on the way back.
 *
 * The harvest is the half that was missing: login and register return the JWT in an
 * `X-Auth-Token` response header, and without reading it here every authenticated
 * request answered 401 no matter how the user signed in.
 */
private class AuthInterceptor(private val tokenStore: TokenStore) : Interceptor {

    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val token = tokenStore.token

        val authed = if (token.isNullOrBlank()) {
            request
        } else {
            request.newBuilder()
                .header("Authorization", "Bearer $token")
                .build()
        }

        val response = chain.proceed(authed)

        // Only trust a token from a successful response: an error body's headers are
        // not something to start authenticating with.
        if (response.isSuccessful) {
            response.header(HEADER_AUTH_TOKEN)?.takeIf { it.isNotBlank() }?.let { fresh ->
                if (fresh != tokenStore.token) {
                    // Persistence is decided by the sign-in screen, which knows whether
                    // "keep me signed in" was checked; a refresh mid-session keeps
                    // whatever that decision was.
                    tokenStore.save(fresh, persist = tokenStore.persistedByChoice)
                }
            }
        }

        return response
    }

    private companion object {
        const val HEADER_AUTH_TOKEN = "X-Auth-Token"
    }
}
