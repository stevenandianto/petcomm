package id.petcommerce.app

import android.app.Application
import android.content.Context
import com.squareup.moshi.Moshi
import id.petcommerce.app.data.CartStore
import id.petcommerce.app.data.OrderStatusAdapter
import id.petcommerce.app.data.PetCommerceRepository
import id.petcommerce.app.data.TokenStore
import id.petcommerce.app.network.ApiClient

/**
 * Manual dependency container.
 *
 * Deliberately not Hilt: the graph is one repository, one token store and one cart
 * store, and an annotation processor plus its Gradle plugin would be more build
 * machinery than this saves.
 */
class AppContainer(context: Context) {

    // One Moshi for everything. Building a second one would silently miss the
    // OrderStatus adapter, and every order fetch would fail to decode.
    private val moshi: Moshi = Moshi.Builder()
        .add(OrderStatusAdapter)
        .build()

    val tokenStore = TokenStore(context)

    val repository = PetCommerceRepository(
        api = ApiClient.create(tokenStore),
        tokenStore = tokenStore,
        moshi = moshi,
    )

    val cartStore = CartStore(context, moshi)
}

class PetCommerceApplication : Application() {

    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
    }
}
