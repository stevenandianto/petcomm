package id.petcommerce.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.petcommerce.app.data.Product
import id.petcommerce.app.data.formatIdr
import id.petcommerce.app.network.ApiException
import id.petcommerce.app.ui.LocalAppContainer
import id.petcommerce.app.ui.components.ErrorBanner
import id.petcommerce.app.ui.components.LoadingBox
import id.petcommerce.app.ui.components.PcButton
import id.petcommerce.app.ui.components.PcTopBar
import id.petcommerce.app.ui.components.ProductVisual
import id.petcommerce.app.ui.components.QtyStepper
import id.petcommerce.app.ui.theme.PcColors

/**
 * Mobile · Product detail (slide 34).
 *
 * Everything on the slide that would have been fixed markup dressed up as data is left
 * out, matching the cleanup already done on the web PDP:
 *
 * - **Size variants** (0.75 / 1.5 / 3 kg at their own prices) — deferred with D3. A
 *   product row has one price, one stock count and one weight, so a size picker could
 *   not change what goes in the cart. Building it would let a customer choose 3 kg and
 *   be charged for 0.75 kg.
 * - **Star histogram** — the API returns an average and a count, so a per-star breakdown
 *   is not derivable at all.
 * - **Delivery ETA with a date and postcode** — shipping is only priced once a
 *   destination is known, which happens at checkout.
 * - **Subscribe & save, instalments, bundle discounts** — no backend, no pricing rule.
 *
 * What stays is what the API can answer for: brand, name, real rating and review count
 * when present, price, live stock, description, and a buy box whose headroom accounts
 * for what is already in the cart.
 */
@Composable
fun ProductDetailScreen(
    productId: String,
    onBack: () -> Unit,
    onViewCart: () -> Unit,
) {
    val container = LocalAppContainer.current
    val cartLines by container.cartStore.lines.collectAsState()

    var product by remember { mutableStateOf<Product?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var quantity by remember { mutableStateOf(1) }
    var reloadToken by remember { mutableStateOf(0) }
    var added by remember { mutableStateOf(false) }

    LaunchedEffect(productId, reloadToken) {
        product = null
        error = null
        try {
            product = container.repository.product(productId)
        } catch (e: ApiException) {
            error = e.message
        }
    }

    val inCart = cartLines.firstOrNull { it.productId == productId }?.quantity ?: 0

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream),
    ) {
        PcTopBar(title = "", onBack = onBack)

        when {
            error != null -> Column(Modifier.padding(20.dp)) {
                ErrorBanner(error!!, onRetry = { reloadToken++ })
            }

            product == null -> LoadingBox()

            else -> {
                val item = product!!
                // Headroom is measured against what the cart already holds, so adding
                // twice cannot exceed stock.
                val headroom = (item.stock - inCart).coerceAtLeast(0)

                Column(
                    Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 20.dp),
                ) {
                    ProductVisual(
                        seed = item.id,
                        modifier = Modifier
                            .fillMaxWidth()
                            .aspectRatio(1f),
                        label = item.category.takeIf { it.isNotBlank() },
                    )

                    Spacer(Modifier.height(16.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (item.petCategory.isNotBlank()) {
                            Badge(item.petCategory.replaceFirstChar(Char::titlecase))
                        }
                        if (item.category.isNotBlank()) {
                            Badge(item.category.replaceFirstChar(Char::titlecase))
                        }
                    }

                    Text(
                        item.brand.uppercase(),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = PcColors.InkMuted,
                        modifier = Modifier.padding(top = 12.dp),
                    )
                    Text(
                        item.name,
                        fontSize = 24.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = PcColors.Ink,
                    )

                    // Only rendered when the API returned a rating; the previous literal
                    // five stars ignored product.rating entirely.
                    if (item.rating > 0) {
                        Text(
                            "★ %.1f · %d ulasan".format(item.rating, item.reviewCount),
                            fontSize = 13.sp,
                            color = PcColors.InkMuted,
                            modifier = Modifier.padding(top = 4.dp),
                        )
                    }

                    Text(
                        formatIdr(item.price),
                        fontSize = 26.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = PcColors.Ink,
                        modifier = Modifier.padding(top = 12.dp),
                    )
                    Text(
                        "${item.weightGrams} g",
                        fontSize = 12.sp,
                        color = PcColors.InkMuted,
                    )

                    Text(
                        when {
                            item.stock <= 0 -> "Habis"
                            item.stock <= 5 -> "Sisa ${item.stock}"
                            else -> "Stok ${item.stock}"
                        },
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (item.stock <= 5) PcColors.Coral else PcColors.InkMuted,
                        modifier = Modifier.padding(top = 8.dp),
                    )

                    if (item.description.isNotBlank()) {
                        Text(
                            item.description,
                            fontSize = 14.sp,
                            color = PcColors.Ink,
                            modifier = Modifier.padding(top = 16.dp),
                        )
                    }

                    if (inCart > 0) {
                        Text(
                            "$inCart udah ada di keranjangmu",
                            fontSize = 13.sp,
                            color = PcColors.Brand,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(top = 16.dp),
                        )
                    }

                    Spacer(Modifier.height(24.dp))
                }

                // sticky buy bar
                Row(
                    Modifier
                        .fillMaxWidth()
                        .background(PcColors.Card)
                        .padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    QtyStepper(
                        quantity = quantity,
                        onChange = { next -> quantity = next.coerceIn(1, headroom.coerceAtLeast(1)) },
                        max = headroom,
                    )
                    if (added) {
                        PcButton(
                            text = "Lihat keranjang",
                            onClick = onViewCart,
                            modifier = Modifier.weight(1f),
                        )
                    } else {
                        PcButton(
                            text = when {
                                item.stock <= 0 -> "Habis"
                                headroom <= 0 -> "Semua stok udah di keranjang"
                                else -> "Tambah · ${formatIdr(item.price * quantity)}"
                            },
                            onClick = {
                                val addedCount = container.cartStore.add(item.id, quantity, item.stock)
                                if (addedCount > 0) added = true
                            },
                            enabled = headroom > 0,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun Badge(text: String) {
    Box(
        Modifier
            .clip(RoundedCornerShape(999.dp))
            .background(PcColors.BrandSoft)
            .padding(horizontal = 10.dp, vertical = 4.dp),
    ) {
        Text(text, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = PcColors.Brand)
    }
}
