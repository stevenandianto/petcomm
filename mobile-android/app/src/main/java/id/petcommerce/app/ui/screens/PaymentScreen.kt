package id.petcommerce.app.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.petcommerce.app.data.OrderStatus
import id.petcommerce.app.data.formatIdr
import id.petcommerce.app.network.ApiException
import id.petcommerce.app.ui.LocalAppContainer
import id.petcommerce.app.ui.components.ErrorBanner
import id.petcommerce.app.ui.components.LoadingBox
import id.petcommerce.app.ui.components.PcButton
import id.petcommerce.app.ui.components.PcSecondaryButton
import id.petcommerce.app.ui.components.PcTopBar
import id.petcommerce.app.ui.theme.PcColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Mobile · Payment (slide 37).
 *
 * The slide draws our own method picker — QRIS, GoPay, OVO, ShopeePay, BCA/Mandiri VA.
 * That is **not** what this builds, and the deviation is deliberate and matches the web
 * client: the backend uses Midtrans **Snap**, where Midtrans hosts the payment page. A
 * native picker would mean the Core API, one integration per method, and card data
 * passing through our own surface. Snap keeps this app entirely outside PCI scope.
 *
 * The page opens in the system browser rather than an in-app WebView. Indonesian payment
 * flows routinely hand off to a banking or e-wallet app, and a WebView is where those
 * hand-offs break.
 *
 * Confirmation is asynchronous: Midtrans notifies the backend by webhook, so the order
 * can still read `waiting_for_payment` for a few seconds after the customer has paid.
 * Showing that as-is looks like a failed payment, so this polls briefly and says it is
 * confirming.
 */
@Composable
fun PaymentScreen(
    orderId: String,
    onPaid: () -> Unit,
    onBack: () -> Unit,
) {
    val container = LocalAppContainer.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var redirectUrl by remember { mutableStateOf<String?>(null) }
    var amount by remember { mutableStateOf<Long?>(null) }
    var status by remember { mutableStateOf<OrderStatus?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var unavailable by remember { mutableStateOf(false) }
    var opened by remember { mutableStateOf(false) }
    var confirming by remember { mutableStateOf(false) }
    var attempt by remember { mutableStateOf(0) }

    // Create (or re-fetch) the payment session. Idempotent server-side: an order that
    // already has a Snap session gets the same one back, because Midtrans refuses a
    // second transaction for an order_id it already holds.
    LaunchedEffect(orderId, attempt) {
        error = null
        try {
            val order = container.repository.order(orderId)
            amount = order.totalAmount
            status = order.status
            if (order.status != OrderStatus.WaitingForPayment) return@LaunchedEffect

            val session = container.repository.createPayment(orderId)
            redirectUrl = session.redirectUrl
        } catch (e: ApiException) {
            when (e) {
                // No gateway key on this deployment. Distinct from a failure: the order
                // is fine, it simply cannot be paid here.
                is ApiException.Unavailable -> unavailable = true
                else -> error = e.message
            }
        }
    }

    // Short poll after returning from the gateway.
    LaunchedEffect(confirming) {
        if (!confirming) return@LaunchedEffect
        repeat(POLL_ATTEMPTS) {
            delay(POLL_INTERVAL_MS)
            val current = runCatching { container.repository.order(orderId) }.getOrNull()
            if (current != null) {
                status = current.status
                if (current.status != OrderStatus.WaitingForPayment) {
                    confirming = false
                    if (current.status == OrderStatus.Paid) onPaid()
                    return@LaunchedEffect
                }
            }
        }
        // Still unconfirmed. Not an error — the gateway may simply not have notified yet,
        // or the customer never finished paying.
        confirming = false
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream),
    ) {
        PcTopBar(title = "Pembayaran", onBack = onBack)

        Column(Modifier.padding(20.dp)) {
            amount?.let {
                Text("Total tagihan", fontSize = 13.sp, color = PcColors.InkMuted)
                Text(
                    formatIdr(it),
                    fontSize = 30.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = PcColors.Ink,
                )
                Spacer(Modifier.height(20.dp))
            }

            when {
                error != null -> ErrorBanner(error!!, onRetry = { attempt++ })

                unavailable -> ErrorBanner(
                    "Pembayaran belum diaktifkan di server ini, jadi pesanan ini belum bisa dibayar " +
                        "dari app. Pesananmu tetap tersimpan dan stoknya masih ditahan."
                )

                status != null && status != OrderStatus.WaitingForPayment -> {
                    Text(
                        when (status) {
                            OrderStatus.Cancelled ->
                                "Pesanan ini dibatalkan dan stoknya sudah dilepas."
                            else -> "Pesanan ini sudah dibayar."
                        },
                        color = PcColors.Ink,
                    )
                    Spacer(Modifier.height(16.dp))
                    PcButton(
                        text = "Lihat pesanan",
                        onClick = onPaid,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                confirming -> {
                    LoadingBox()
                    Text(
                        "Lagi konfirmasi pembayaranmu… bisa makan waktu beberapa detik.",
                        fontSize = 13.sp,
                        color = PcColors.InkMuted,
                    )
                }

                redirectUrl == null -> LoadingBox()

                else -> {
                    Text(
                        "Kamu bakal bayar di halaman aman Midtrans, lalu balik lagi ke sini.",
                        fontSize = 14.sp,
                        color = PcColors.Ink,
                    )
                    Spacer(Modifier.height(16.dp))
                    PcButton(
                        text = if (opened) "Buka halaman pembayaran lagi" else "Bayar ${amount?.let(::formatIdr) ?: ""}",
                        onClick = {
                            opened = true
                            context.startActivity(
                                Intent(Intent.ACTION_VIEW, Uri.parse(redirectUrl))
                            )
                        },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (opened) {
                        Spacer(Modifier.height(8.dp))
                        PcSecondaryButton(
                            text = "Udah bayar, cek status",
                            onClick = { confirming = true },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    Spacer(Modifier.height(12.dp))
                    Text(
                        "Diamankan oleh Midtrans. Data kartumu nggak pernah masuk ke PetCommerce.",
                        fontSize = 11.sp,
                        color = PcColors.InkMuted,
                    )
                    TextButton(onClick = onBack, modifier = Modifier.fillMaxWidth()) {
                        Text("Bayar nanti", color = PcColors.InkMuted)
                    }
                }
            }
        }
    }
}

/**
 * Six attempts two seconds apart. Long enough for a webhook to land, short enough that
 * an abandoned payment does not leave a spinner running indefinitely.
 */
private const val POLL_ATTEMPTS = 6
private const val POLL_INTERVAL_MS = 2_000L
