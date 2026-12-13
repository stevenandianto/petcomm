package id.petcommerce.app.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.petcommerce.app.data.Order
import id.petcommerce.app.data.OrderStatus
import id.petcommerce.app.data.asShortDateTime
import id.petcommerce.app.data.formatIdr
import id.petcommerce.app.network.ApiException
import id.petcommerce.app.ui.LocalAppContainer
import id.petcommerce.app.ui.components.EmptyState
import id.petcommerce.app.ui.components.ErrorBanner
import id.petcommerce.app.ui.components.LoadingBox
import id.petcommerce.app.ui.components.PcButton
import id.petcommerce.app.ui.components.PcSecondaryButton
import id.petcommerce.app.ui.components.PcTopBar
import id.petcommerce.app.ui.components.StatusBadge
import id.petcommerce.app.ui.theme.PcColors
import kotlinx.coroutines.launch

private enum class OrderTab(val label: String) {
    Active("Aktif"),
    Completed("Selesai"),
    Cancelled("Dibatalkan"),
}

/** Mobile · Order tracking, list view (slide 39). Tabs carry a count, as on the slide. */
@Composable
fun OrdersScreen(onOrder: (String) -> Unit, onBrowse: () -> Unit) {
    val container = LocalAppContainer.current

    var orders by remember { mutableStateOf<List<Order>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var tab by remember { mutableStateOf(OrderTab.Active) }
    var attempt by remember { mutableStateOf(0) }

    LaunchedEffect(attempt) {
        error = null
        try {
            orders = container.repository.orders()
        } catch (e: ApiException) {
            error = e.message
        }
    }

    val grouped = remember(orders) {
        val all = orders ?: return@remember null
        mapOf(
            OrderTab.Active to all.filter { it.isActive },
            OrderTab.Completed to all.filter { it.status == OrderStatus.Completed },
            OrderTab.Cancelled to all.filter { it.status == OrderStatus.Cancelled },
        )
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream),
    ) {
        PcTopBar(title = "Pesanan")

        Row(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            OrderTab.entries.forEach { candidate ->
                val active = candidate == tab
                val count = grouped?.get(candidate)?.size
                Box(
                    Modifier
                        .clip(RoundedCornerShape(999.dp))
                        .background(if (active) PcColors.Brand else PcColors.Card)
                        .clickable { tab = candidate }
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                ) {
                    Text(
                        candidate.label + (count?.let { " $it" } ?: ""),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (active) Color.White else PcColors.Ink,
                    )
                }
            }
        }

        Spacer(Modifier.height(12.dp))

        when {
            error != null -> Column(Modifier.padding(20.dp)) {
                ErrorBanner(error!!, onRetry = { attempt++ })
            }
            grouped == null -> LoadingBox()
            else -> {
                val shown = grouped[tab].orEmpty()
                if (shown.isEmpty()) {
                    EmptyState(
                        title = when (tab) {
                            OrderTab.Active -> "Belum ada pesanan aktif"
                            OrderTab.Completed -> "Belum ada yang selesai"
                            OrderTab.Cancelled -> "Nggak ada pesanan dibatalkan"
                        },
                        body = "Pesananmu bakal muncul di sini dengan status terbaru.",
                        actionLabel = if (tab == OrderTab.Active) "Lihat katalog" else null,
                        onAction = if (tab == OrderTab.Active) onBrowse else null,
                    )
                } else {
                    LazyColumn(
                        Modifier.padding(horizontal = 20.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        items(shown, key = { it.id }) { order ->
                            OrderCard(order = order, onClick = { onOrder(order.id) })
                        }
                        item { Spacer(Modifier.height(16.dp)) }
                    }
                }
            }
        }
    }
}

@Composable
private fun OrderCard(order: Order, onClick: () -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(PcColors.Card)
            .clickable(onClick = onClick)
            .padding(16.dp),
    ) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                "#" + order.id.take(8).uppercase(),
                fontWeight = FontWeight.Bold,
                color = PcColors.Ink,
            )
            StatusBadge(order.status)
        }
        order.createdAt.asShortDateTime()?.let {
            Text(it, fontSize = 12.sp, color = PcColors.InkMuted)
        }
        Text(
            "${order.items.sumOf { it.quantity }} barang · ${formatIdr(order.totalAmount)}",
            fontSize = 13.sp,
            color = PcColors.Ink,
            modifier = Modifier.padding(top = 6.dp),
        )
        if (order.trackingNumber.isNotBlank()) {
            Text(
                "${order.courier} · ${order.trackingNumber}",
                fontSize = 12.sp,
                color = PcColors.Brand,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(top = 4.dp),
            )
        }
    }
}

/**
 * Mobile · Order detail with status timeline (slide 39).
 *
 * The timeline has four real steps plus a terminal cancelled path. The slide also shows
 * "Packed by warehouse" and "Out for delivery"; both are omitted because nothing feeds
 * them — there is no warehouse integration and no courier tracking feed — so they would
 * be steps that can never light up. Each step shows a real timestamp or none at all: the
 * order carries a nullable column per transition, and an invented time is worse than a
 * blank.
 */
@Composable
fun OrderDetailScreen(orderId: String, onBack: () -> Unit) {
    val container = LocalAppContainer.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var order by remember { mutableStateOf<Order?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var attempt by remember { mutableStateOf(0) }

    LaunchedEffect(orderId, attempt) {
        error = null
        try {
            order = container.repository.order(orderId)
        } catch (e: ApiException) {
            error = e.message
        }
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream),
    ) {
        PcTopBar(title = order?.let { "#" + it.id.take(8).uppercase() } ?: "Pesanan", onBack = onBack)

        when {
            error != null -> Column(Modifier.padding(20.dp)) {
                ErrorBanner(error!!, onRetry = { attempt++ })
            }
            order == null -> LoadingBox()
            else -> {
                val current = order!!
                Column(
                    Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 20.dp),
                ) {
                    StatusBadge(current.status)

                    if (current.trackingNumber.isNotBlank()) {
                        Spacer(Modifier.height(12.dp))
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(16.dp))
                                .background(PcColors.Card)
                                .clickable {
                                    // Copyable, as on the slide: a tracking number that
                                    // has to be retyped into a courier site is friction
                                    // for no reason.
                                    val clipboard = context
                                        .getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                    clipboard.setPrimaryClip(
                                        ClipData.newPlainText("Nomor resi", current.trackingNumber)
                                    )
                                }
                                .padding(14.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Column {
                                Text(
                                    current.courier.ifBlank { "Kurir" },
                                    fontSize = 12.sp,
                                    color = PcColors.InkMuted,
                                )
                                Text(
                                    current.trackingNumber,
                                    fontWeight = FontWeight.Bold,
                                    color = PcColors.Ink,
                                )
                            }
                            Text(
                                "Salin",
                                color = PcColors.Brand,
                                fontWeight = FontWeight.Bold,
                                fontSize = 13.sp,
                            )
                        }
                    }

                    Spacer(Modifier.height(20.dp))
                    Timeline(current)

                    Spacer(Modifier.height(20.dp))
                    Text("Pengiriman", fontWeight = FontWeight.Bold, color = PcColors.Ink)
                    Text(current.recipientName, fontSize = 13.sp, color = PcColors.Ink)
                    Text(
                        listOfNotNull(
                            current.addressLine,
                            current.city,
                            current.postalCode.takeIf { it.isNotBlank() },
                        ).joinToString(", "),
                        fontSize = 13.sp,
                        color = PcColors.InkMuted,
                    )
                    Text(current.phone, fontSize = 13.sp, color = PcColors.InkMuted)

                    Spacer(Modifier.height(20.dp))
                    Text("Pembayaran", fontWeight = FontWeight.Bold, color = PcColors.Ink)
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .padding(top = 4.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text("Produk", fontSize = 13.sp, color = PcColors.InkMuted)
                        Text(formatIdr(current.productsTotal), fontSize = 13.sp, color = PcColors.Ink)
                    }
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text("Ongkir", fontSize = 13.sp, color = PcColors.InkMuted)
                        Text(formatIdr(current.shippingCost), fontSize = 13.sp, color = PcColors.Ink)
                    }
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text("Total", fontWeight = FontWeight.ExtraBold, color = PcColors.Ink)
                        Text(
                            formatIdr(current.totalAmount),
                            fontWeight = FontWeight.ExtraBold,
                            color = PcColors.Ink,
                        )
                    }

                    Spacer(Modifier.height(24.dp))
                }

                // The buyer confirms delivery — they are the only party here who knows
                // the parcel arrived. Only offered when the order has actually shipped,
                // which is also what the server enforces.
                if (current.status == OrderStatus.Shipped) {
                    Column(
                        Modifier
                            .fillMaxWidth()
                            .background(PcColors.Card)
                            .padding(16.dp),
                    ) {
                        PcButton(
                            text = "Pesanan sudah diterima",
                            onClick = {
                                busy = true
                                scope.launch {
                                    try {
                                        container.repository.confirmReceived(current.id)
                                        attempt++
                                    } catch (e: ApiException) {
                                        error = e.message
                                    } finally {
                                        busy = false
                                    }
                                }
                            },
                            loading = busy,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                } else if (current.status == OrderStatus.WaitingForPayment) {
                    Column(
                        Modifier
                            .fillMaxWidth()
                            .background(PcColors.Card)
                            .padding(16.dp),
                    ) {
                        Text(
                            "Pesanan ini masih menunggu pembayaran.",
                            fontSize = 13.sp,
                            color = PcColors.InkMuted,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun Timeline(order: Order) {
    data class Step(val label: String, val at: String?, val done: Boolean)

    val steps = if (order.status == OrderStatus.Cancelled) {
        listOf(
            Step("Pesanan dibuat", order.createdAt.asShortDateTime(), true),
            Step("Dibatalkan, stok dilepas", order.cancelledAt.asShortDateTime(), true),
        )
    } else {
        listOf(
            Step("Pesanan dibuat", order.createdAt.asShortDateTime(), true),
            Step("Pembayaran diterima", order.paidAt.asShortDateTime(), order.paidAt != null),
            Step("Dikirim", order.shippedAt.asShortDateTime(), order.shippedAt != null),
            Step("Diterima", order.completedAt.asShortDateTime(), order.completedAt != null),
        )
    }

    Column {
        steps.forEachIndexed { index, step ->
            Row(verticalAlignment = Alignment.Top) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(
                        Modifier
                            .size(14.dp)
                            .clip(CircleShape)
                            .background(
                                when {
                                    order.status == OrderStatus.Cancelled && index > 0 -> PcColors.Coral
                                    step.done -> PcColors.Brand
                                    else -> PcColors.BrandSoft
                                }
                            )
                    )
                    if (index < steps.lastIndex) {
                        Box(
                            Modifier
                                .width(2.dp)
                                .height(36.dp)
                                .background(
                                    if (steps[index + 1].done) PcColors.Brand else PcColors.BrandSoft
                                )
                        )
                    }
                }
                Column(Modifier.padding(start = 12.dp, bottom = 12.dp)) {
                    Text(
                        step.label,
                        fontWeight = if (step.done) FontWeight.Bold else FontWeight.Normal,
                        color = if (step.done) PcColors.Ink else PcColors.InkMuted,
                        fontSize = 14.sp,
                    )
                    // Blank rather than a guess when the transition has not happened.
                    step.at?.let {
                        Text(it, fontSize = 12.sp, color = PcColors.InkMuted)
                    }
                }
            }
        }
    }
}
