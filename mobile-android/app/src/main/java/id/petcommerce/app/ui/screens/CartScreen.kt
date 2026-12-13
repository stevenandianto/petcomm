package id.petcommerce.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.petcommerce.app.data.Product
import id.petcommerce.app.data.formatIdr
import id.petcommerce.app.network.ApiException
import id.petcommerce.app.ui.LocalAppContainer
import id.petcommerce.app.ui.components.EmptyState
import id.petcommerce.app.ui.components.ErrorBanner
import id.petcommerce.app.ui.components.LoadingBox
import id.petcommerce.app.ui.components.PcButton
import id.petcommerce.app.ui.components.PcTopBar
import id.petcommerce.app.ui.components.ProductVisual
import id.petcommerce.app.ui.components.QtyStepper
import id.petcommerce.app.ui.theme.PcColors

/**
 * Mobile · Cart (slide 35).
 *
 * Prices and stock are re-read from the API every time this opens, never taken from
 * local storage. Storage holds ids and quantities only, so what is shown here is always
 * what the server will charge — the backend recomputes each line from the product row at
 * checkout, and a cached price would mean the total silently disagreeing with the bill.
 *
 * Reconciliation is the other half: stock can fall after an item goes in the cart. Lines
 * whose product is gone from the catalog, or now out of stock, are removed with a notice;
 * lines that exceed remaining stock are clamped down to it.
 *
 * Not built, from the slide: the promo-code row (no promo table, no validation) and the
 * free-shipping progress bar with "Kamu hemat" (no free-shipping threshold exists —
 * shipping is always charged).
 */
@Composable
fun CartScreen(
    onCheckout: () -> Unit,
    onBrowse: () -> Unit,
    onProduct: (String) -> Unit,
) {
    val container = LocalAppContainer.current
    val lines by container.cartStore.lines.collectAsState()

    var products by remember { mutableStateOf<Map<String, Product>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var reloadToken by remember { mutableStateOf(0) }

    // Deliberately keyed on the id set rather than on `lines`: re-fetching every product
    // on each tap of a quantity stepper would put the whole cart on the network for a
    // local change.
    val idKey = lines.map { it.productId }.sorted().joinToString(",")

    LaunchedEffect(idKey, reloadToken) {
        if (lines.isEmpty()) {
            products = emptyMap()
            return@LaunchedEffect
        }
        products = null
        error = null
        try {
            val fetched = mutableMapOf<String, Product>()
            val vanished = mutableListOf<String>()
            for (line in lines) {
                try {
                    fetched[line.productId] = container.repository.product(line.productId)
                } catch (_: ApiException.NotFound) {
                    // Pulled from the catalog. Dropping it is the only honest option;
                    // it cannot be ordered.
                    vanished += line.productId
                }
            }

            val removed = mutableListOf<String>()
            val clamped = mutableListOf<String>()

            vanished.forEach { id ->
                container.cartStore.remove(id)
                removed += "barang yang udah nggak dijual"
            }
            fetched.values.forEach { product ->
                val wanted = lines.firstOrNull { it.productId == product.id }?.quantity ?: 0
                when {
                    product.stock <= 0 -> {
                        container.cartStore.remove(product.id)
                        removed += product.name
                    }
                    wanted > product.stock -> {
                        container.cartStore.setQuantity(product.id, product.stock)
                        clamped += "${product.name} (sisa ${product.stock})"
                    }
                }
            }

            products = fetched
            notice = buildString {
                if (removed.isNotEmpty()) {
                    append("Dihapus: ${removed.joinToString(", ")}. ")
                }
                if (clamped.isNotEmpty()) {
                    append("Dikurangi sesuai stok: ${clamped.joinToString(", ")}.")
                }
            }.trim().takeIf { it.isNotEmpty() }
        } catch (e: ApiException) {
            error = e.message
        }
    }

    val subtotal = lines.sumOf { line ->
        val price = products?.get(line.productId)?.price ?: 0L
        price * line.quantity
    }
    val itemCount = lines.sumOf { it.quantity }

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream),
    ) {
        PcTopBar(title = if (itemCount > 0) "Keranjang · $itemCount barang" else "Keranjang")

        when {
            error != null -> Column(Modifier.padding(20.dp)) {
                ErrorBanner(error!!, onRetry = { reloadToken++ })
            }

            lines.isEmpty() -> EmptyState(
                title = "Keranjangmu masih kosong",
                body = "Semua yang kamu tambah muncul di sini, dengan harga terbaru.",
                actionLabel = "Lihat katalog",
                onAction = onBrowse,
            )

            products == null -> LoadingBox()

            else -> {
                LazyColumn(
                    Modifier
                        .weight(1f)
                        .padding(horizontal = 20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    if (notice != null) {
                        item {
                            // Stock moved under the user's feet; saying so beats a total
                            // that quietly changed.
                            ErrorBanner(notice!!)
                        }
                    }

                    items(lines, key = { it.productId }) { line ->
                        val product = products!![line.productId]
                        if (product != null) {
                            CartRow(
                                product = product,
                                quantity = line.quantity,
                                onQuantity = { container.cartStore.setQuantity(product.id, it) },
                                onClick = { onProduct(product.id) },
                            )
                        }
                    }

                    item { Spacer(Modifier.height(8.dp)) }
                }

                // summary
                Column(
                    Modifier
                        .fillMaxWidth()
                        .background(PcColors.Card)
                        .padding(20.dp),
                ) {
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text("Subtotal · $itemCount barang", fontSize = 14.sp, color = PcColors.InkMuted)
                        Text(formatIdr(subtotal), fontWeight = FontWeight.Bold, color = PcColors.Ink)
                    }
                    Text(
                        // Set at checkout, where a destination exists to price against.
                        "Ongkir dihitung saat checkout.",
                        fontSize = 12.sp,
                        color = PcColors.InkMuted,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                    Spacer(Modifier.height(12.dp))
                    PcButton(
                        text = "Checkout · ${formatIdr(subtotal)}",
                        onClick = onCheckout,
                        enabled = lines.isNotEmpty(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }
}

@Composable
private fun CartRow(
    product: Product,
    quantity: Int,
    onQuantity: (Int) -> Unit,
    onClick: () -> Unit,
) {
    Card(
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = PcColors.Card),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.size(72.dp)) {
                ProductVisual(seed = product.id, modifier = Modifier.fillMaxSize())
            }
            Column(
                Modifier
                    .weight(1f)
                    .padding(horizontal = 12.dp),
            ) {
                Text(
                    product.brand.uppercase(),
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    color = PcColors.InkMuted,
                )
                Text(
                    product.name,
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.sp,
                    color = PcColors.Ink,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    formatIdr(product.price * quantity),
                    fontWeight = FontWeight.ExtraBold,
                    color = PcColors.Ink,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }
            QtyStepper(quantity = quantity, onChange = onQuantity, max = product.stock)
        }
    }
}
