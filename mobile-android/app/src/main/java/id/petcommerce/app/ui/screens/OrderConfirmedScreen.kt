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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import id.petcommerce.app.data.Order
import id.petcommerce.app.data.formatIdr
import id.petcommerce.app.network.ApiException
import id.petcommerce.app.ui.LocalAppContainer
import id.petcommerce.app.ui.components.ErrorBanner
import id.petcommerce.app.ui.components.LoadingBox
import id.petcommerce.app.ui.components.PcButton
import id.petcommerce.app.ui.components.PcSecondaryButton
import id.petcommerce.app.ui.components.StatusBadge
import id.petcommerce.app.ui.theme.PcColors

/**
 * Mobile · Order confirmed (slide 38).
 *
 * The slide's "Receipt sent to your email" line is not shown: nothing in this system
 * sends email. Nor is the delivery ETA — the courier's published service window is
 * quoted at checkout, but it is not stored on the order, so repeating it here would mean
 * inventing it. What is shown is what the order row actually holds.
 */
@Composable
fun OrderConfirmedScreen(
    orderId: String,
    petName: String?,
    onTrack: () -> Unit,
    onKeepShopping: () -> Unit,
) {
    val container = LocalAppContainer.current

    var order by remember { mutableStateOf<Order?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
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
            .background(PcColors.Cream)
            .padding(20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Spacer(Modifier.height(40.dp))
        Box(
            Modifier
                .size(88.dp)
                .clip(CircleShape)
                .background(PcColors.Mint),
            contentAlignment = Alignment.Center,
        ) {
            Text("✓", fontSize = 44.sp, fontWeight = FontWeight.Bold, color = PcColors.Ink)
        }

        Text(
            petName?.let { "$it's pack is on the way!" } ?: "Your order is in!",
            fontSize = 26.sp,
            fontWeight = FontWeight.ExtraBold,
            color = PcColors.Ink,
            modifier = Modifier.padding(top = 24.dp),
        )

        when {
            error != null -> {
                Spacer(Modifier.height(16.dp))
                ErrorBanner(error!!, onRetry = { attempt++ })
            }
            order == null -> LoadingBox()
            else -> {
                val current = order!!
                Spacer(Modifier.height(20.dp))
                Column(
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(20.dp))
                        .background(PcColors.Card)
                        .padding(16.dp),
                ) {
                    DetailLine("Order", "#" + current.id.take(8).uppercase())
                    DetailLine("Total", formatIdr(current.totalAmount))
                    DetailLine(
                        "Shipping",
                        current.courier.ifBlank { "—" } + " · " + formatIdr(current.shippingCost),
                    )
                    DetailLine("Deliver to", current.recipientName + ", " + current.city)
                    Spacer(Modifier.height(8.dp))
                    StatusBadge(current.status)
                }

                Spacer(Modifier.height(12.dp))
                Text(
                    if (current.status == id.petcommerce.app.data.OrderStatus.WaitingForPayment) {
                        "This order holds its stock until it's paid."
                    } else {
                        "We'll update the status here as it moves."
                    },
                    fontSize = 13.sp,
                    color = PcColors.InkMuted,
                )
            }
        }

        Spacer(Modifier.weight(1f))
        PcButton(
            text = "Track your order",
            onClick = onTrack,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(8.dp))
        PcSecondaryButton(
            text = "Continue shopping",
            onClick = onKeepShopping,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(16.dp))
    }
}

@Composable
private fun DetailLine(label: String, value: String) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(vertical = 3.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(label, fontSize = 13.sp, color = PcColors.InkMuted)
        Text(value, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = PcColors.Ink)
    }
}
