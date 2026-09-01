package id.petcommerce.app.data

import android.content.Context
import com.squareup.moshi.JsonClass
import com.squareup.moshi.Moshi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * The cart, on the device.
 *
 * Client-side rather than a server table, matching the decision the web client already
 * made: the PRD schema has no cart table, so adding one for mobile alone would put the
 * two clients on different models. The cost is that a cart does not follow the user to
 * another device.
 *
 * **Only ids and quantities are stored, never prices.** A stored price goes stale, and
 * the user would then see a total that differs from what the server charges — the
 * backend recomputes every line from the product row at checkout. Prices are always
 * re-read from the API.
 */
class CartStore(context: Context, moshi: Moshi) {

    @JsonClass(generateAdapter = true)
    internal data class StoredLine(val productId: String, val quantity: Int)

    @JsonClass(generateAdapter = true)
    internal data class StoredCart(val owner: String? = null, val lines: List<StoredLine> = emptyList())

    data class Line(val productId: String, val quantity: Int)

    private val prefs = context.getSharedPreferences("pc_cart", Context.MODE_PRIVATE)
    private val adapter = moshi.adapter(StoredCart::class.java)

    private val _lines = MutableStateFlow<List<Line>>(emptyList())
    val lines: StateFlow<List<Line>> = _lines.asStateFlow()

    private var owner: String? = null

    init {
        val stored = read()
        owner = stored.owner
        _lines.value = stored.lines.map { Line(it.productId, it.quantity) }.sanitised()
    }

    val itemCount: Int get() = _lines.value.sumOf { it.quantity }

    fun quantityOf(productId: String): Int =
        _lines.value.firstOrNull { it.productId == productId }?.quantity ?: 0

    /**
     * Adds to the existing quantity, capped at [availableStock].
     *
     * Returns the quantity actually added, which is 0 when the cart already holds all
     * the stock there is. Adding twice cannot exceed stock, because the headroom is
     * measured against what is already in the cart rather than against zero.
     */
    fun add(productId: String, quantity: Int, availableStock: Int): Int {
        if (quantity <= 0 || availableStock <= 0) return 0
        val current = quantityOf(productId)
        val room = (availableStock - current).coerceAtLeast(0)
        val added = quantity.coerceAtMost(room)
        if (added == 0) return 0
        setQuantity(productId, current + added)
        return added
    }

    fun setQuantity(productId: String, quantity: Int) {
        val next = _lines.value.toMutableList()
        val index = next.indexOfFirst { it.productId == productId }
        when {
            quantity <= 0 -> if (index >= 0) next.removeAt(index)
            index >= 0 -> next[index] = next[index].copy(quantity = quantity.coerceAtMost(MAX_QTY))
            else -> next.add(Line(productId, quantity.coerceAtMost(MAX_QTY)))
        }
        commit(next)
    }

    fun remove(productId: String) = setQuantity(productId, 0)

    fun clear() = commit(emptyList())

    /**
     * Reconciles cart ownership with the signed-in user.
     *
     * Without this a cart leaks between accounts: the owner was previously tracked only
     * in memory, so a session that ended without an explicit sign-out — an expired
     * token, a cleared cookie, someone else opening the app — left the next user
     * looking at the previous user's cart. Recording the owner in storage means another
     * user's cart is discarded, while an anonymous cart is claimed by whoever signs in.
     */
    fun onSession(userId: String?) {
        when {
            userId == null -> {
                // Signed out. Keep the items but drop the claim, so they become an
                // anonymous cart rather than one attributed to the previous account.
                if (owner != null) {
                    owner = null
                    commit(_lines.value)
                }
            }
            owner == null -> {
                owner = userId
                commit(_lines.value)
            }
            owner != userId -> {
                owner = userId
                commit(emptyList())
            }
        }
    }

    private fun commit(lines: List<Line>) {
        val clean = lines.sanitised()
        _lines.value = clean
        val json = adapter.toJson(
            StoredCart(owner = owner, lines = clean.map { StoredLine(it.productId, it.quantity) })
        )
        prefs.edit().putString(KEY_CART, json).apply()
    }

    /**
     * Storage is untrusted input: it survives app upgrades, can be edited on a rooted
     * device, and may have been written by an older build with a different shape. A
     * malformed cart resets to empty rather than crashing the app on launch.
     */
    private fun read(): StoredCart {
        val raw = prefs.getString(KEY_CART, null) ?: return StoredCart()
        return runCatching { adapter.fromJson(raw) }.getOrNull() ?: StoredCart()
    }

    /**
     * One overload only: a second `sanitised()` taking `List<StoredLine>` would erase to
     * the same JVM signature as this one, so callers convert to [Line] first.
     */
    private fun List<Line>.sanitised(): List<Line> =
        filter { it.productId.isNotBlank() && it.quantity > 0 }
            .groupBy { it.productId }
            .map { (id, group) -> Line(id, group.sumOf { it.quantity }.coerceAtMost(MAX_QTY)) }

    private companion object {
        const val KEY_CART = "cart"

        /**
         * A ceiling on any single line. Not a business rule — a guard against a stored
         * quantity of 2 billion rendering a nonsense total and overflowing the sum.
         */
        const val MAX_QTY = 99
    }
}
