package id.petcommerce.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.petcommerce.app.data.Address
import id.petcommerce.app.data.AddressRequest
import id.petcommerce.app.data.CheckoutAddress
import id.petcommerce.app.data.Booking
import id.petcommerce.app.data.CheckoutItem
import id.petcommerce.app.data.CheckoutRequest
import id.petcommerce.app.data.asSlotDate
import id.petcommerce.app.data.asSlotTime
import id.petcommerce.app.data.Product
import id.petcommerce.app.data.ShippingQuote
import id.petcommerce.app.data.formatIdr
import id.petcommerce.app.network.ApiException
import id.petcommerce.app.ui.LocalAppContainer
import id.petcommerce.app.ui.components.ErrorBanner
import id.petcommerce.app.ui.components.LoadingBox
import id.petcommerce.app.ui.components.PcButton
import id.petcommerce.app.ui.components.PcField
import id.petcommerce.app.ui.components.PcTopBar
import id.petcommerce.app.ui.theme.PcColors
import kotlinx.coroutines.launch

/**
 * Mobile · Checkout (slide 36): Cart ✓ → Shipping → Payment.
 *
 * The totals shown here are the ones the server will charge. Shipping is never computed
 * on the device: `GET /shipping/quotes` prices each courier for the destination and the
 * cart's total weight, and the courier the user picks is the one sent to checkout, which
 * re-derives the same cost server-side. There is no field for a client-supplied shipping
 * cost, on either side.
 *
 * City is a picker, not free text, and the options come from `GET /shipping/cities` —
 * only destinations that can actually be priced. Letting someone type a city the pricer
 * does not know would save an address that checkout later refuses.
 */
@Composable
fun CheckoutScreen(
    onPlaced: (orderId: String) -> Unit,
    onBack: () -> Unit,
) {
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val lines by container.cartStore.lines.collectAsState()

    var products by remember { mutableStateOf<Map<String, Product>?>(null) }
    var addresses by remember { mutableStateOf<List<Address>?>(null) }
    var cities by remember { mutableStateOf<List<String>>(emptyList()) }
    var selectedAddressId by remember { mutableStateOf<String?>(null) }
    var quotes by remember { mutableStateOf<List<ShippingQuote>>(emptyList()) }
    var quoteNote by remember { mutableStateOf<String?>(null) }
    var courier by remember { mutableStateOf<String?>(null) }
    var loadingQuotes by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var placing by remember { mutableStateOf(false) }
    var showAddForm by remember { mutableStateOf(false) }
    var reloadToken by remember { mutableStateOf(0) }
    // "Ambil sekalian grooming": collect the order at one of the buyer's visits.
    // A null pickupId means ship to an address.
    var visits by remember { mutableStateOf<List<Booking>>(emptyList()) }
    var pickupId by remember { mutableStateOf<String?>(null) }

    // Load cart products (for weight and price) plus the address book and city list.
    LaunchedEffect(reloadToken) {
        error = null
        try {
            val fetched = mutableMapOf<String, Product>()
            lines.forEach { line ->
                runCatching { container.repository.product(line.productId) }
                    .getOrNull()?.let { fetched[it.id] = it }
            }
            products = fetched
            cities = container.repository.shippingCities()
            val book = container.repository.addresses()
            addresses = book
            selectedAddressId = selectedAddressId ?: book.firstOrNull { it.isDefault }?.id
                ?: book.firstOrNull()?.id
            showAddForm = book.isEmpty()
            visits = runCatching { container.repository.bookings() }.getOrDefault(emptyList())
                .filter { it.canPickup }
                .sortedBy { it.startsAt }
        } catch (e: ApiException) {
            error = e.message
        }
    }

    val selectedAddress = addresses?.firstOrNull { it.id == selectedAddressId }

    val totalWeight = remember(lines, products) {
        lines.sumOf { line ->
            (products?.get(line.productId)?.weightGrams ?: 0) * line.quantity
        }
    }
    val productsTotal = remember(lines, products) {
        lines.sumOf { line -> (products?.get(line.productId)?.price ?: 0L) * line.quantity }
    }

    // Re-quote whenever the destination or the weight changes. The chosen courier is
    // cleared if it is no longer on offer, so a stale selection cannot be submitted.
    LaunchedEffect(selectedAddress?.city, totalWeight) {
        val city = selectedAddress?.city
        if (city.isNullOrBlank() || totalWeight <= 0) {
            quotes = emptyList()
            courier = null
            return@LaunchedEffect
        }
        loadingQuotes = true
        quoteNote = null
        try {
            val response = container.repository.shippingQuotes(city, totalWeight)
            quotes = response.quotes
            quoteNote = response.error
            courier = response.quotes.firstOrNull { it.courier == courier }?.courier
                ?: response.quotes.firstOrNull()?.courier
        } catch (e: ApiException) {
            quotes = emptyList()
            quoteNote = e.message
        } finally {
            loadingQuotes = false
        }
    }

    val shippingCost = if (pickupId != null) 0L else quotes.firstOrNull { it.courier == courier }?.cost ?: 0L
    val total = productsTotal + shippingCost
    val canPlace = lines.isNotEmpty() && !placing &&
        (pickupId != null || (selectedAddress != null && courier != null && !loadingQuotes))

    fun place() {
        val items = lines.map { CheckoutItem(it.productId, it.quantity) }
        val pickup = pickupId
        val request = if (pickup != null) {
            CheckoutRequest(items = items, pickupBookingId = pickup)
        } else {
            val address = selectedAddress ?: return
            val chosen = courier ?: return
            CheckoutRequest(
                items = items,
                courier = chosen,
                address = CheckoutAddress(
                    recipientName = address.recipientName,
                    phone = address.phone,
                    addressLine = address.addressLine,
                    city = address.city,
                    postalCode = address.postalCode,
                ),
            )
        }
        error = null
        placing = true
        scope.launch {
            try {
                val order = container.repository.checkout(request)
                // Cleared only after the order exists. Clearing first would lose the
                // cart if the request failed.
                container.cartStore.clear()
                onPlaced(order.id)
            } catch (e: ApiException) {
                error = when (e) {
                    is ApiException.OutOfStock ->
                        "${e.message} Balik ke keranjang untuk mengubahnya."
                    is ApiException.ShippingUnavailable ->
                        "Ongkir ke alamat itu belum bisa dihitung. Coba kurir lain."
                    else -> e.message
                }
            } finally {
                placing = false
            }
        }
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream)
            .imePadding(),
    ) {
        PcTopBar(title = "Checkout", onBack = onBack)

        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp),
        ) {
            StepIndicator()

            if (error != null) {
                Spacer(Modifier.height(12.dp))
                ErrorBanner(error!!, onRetry = { reloadToken++ })
            }

            Spacer(Modifier.height(16.dp))
            SectionTitle("Cara terima")
            Spacer(Modifier.height(8.dp))
            ChoiceRow(
                title = "Kirim ke alamat",
                detail = "Pakai kurir, ongkir sesuai berat.",
                selected = pickupId == null,
                onSelect = { pickupId = null },
            )
            Spacer(Modifier.height(8.dp))
            if (visits.isEmpty()) {
                Text(
                    "Mau ambil sekalian grooming tanpa ongkir? Booking layanan dulu, nanti pilihannya muncul di sini.",
                    fontSize = 12.sp,
                    color = PcColors.InkMuted,
                )
            } else {
                visits.forEach { visit ->
                    ChoiceRow(
                        title = "Ambil sekalian: " + (visit.service?.name ?: "Layanan"),
                        detail = listOfNotNull(
                            visit.service?.partner?.label,
                            visit.startsAt.asSlotDate()?.let { date ->
                                "$date, jam ${visit.startsAt.asSlotTime().orEmpty()}"
                            },
                            "Gratis ongkir",
                        ).joinToString(" · "),
                        selected = pickupId == visit.id,
                        onSelect = { pickupId = visit.id },
                    )
                    Spacer(Modifier.height(8.dp))
                }
            }

            if (pickupId == null) {
                Spacer(Modifier.height(16.dp))
                SectionTitle("Kirim ke")

                when {
                    addresses == null -> LoadingBox()
                    else -> {
                        addresses!!.forEach { address ->
                            AddressRow(
                                address = address,
                                selected = address.id == selectedAddressId,
                                onSelect = { selectedAddressId = address.id },
                            )
                            Spacer(Modifier.height(8.dp))
                        }
                        TextButton(onClick = { showAddForm = !showAddForm }) {
                            Text(
                                if (showAddForm) "Batal" else "+ Tambah alamat baru",
                                color = PcColors.Brand,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                        if (showAddForm) {
                            AddAddressForm(
                                cities = cities,
                                onSaved = { saved ->
                                    addresses = (addresses ?: emptyList()) + saved
                                    selectedAddressId = saved.id
                                    showAddForm = false
                                },
                                onError = { error = it },
                            )
                        }
                    }
                }

                Spacer(Modifier.height(20.dp))
                SectionTitle("Kurir")
                Text(
                    "Total %.1f kg".format(totalWeight / 1000.0),
                    fontSize = 12.sp,
                    color = PcColors.InkMuted,
                )
                Spacer(Modifier.height(8.dp))

                when {
                    selectedAddress == null -> Text(
                        "Pilih alamat dulu untuk lihat pilihan kurir.",
                        fontSize = 13.sp,
                        color = PcColors.InkMuted,
                    )
                    loadingQuotes -> LoadingBox()
                    quotes.isEmpty() -> ErrorBanner(
                        quoteNote ?: "Belum ada kurir yang bisa kirim ke alamat itu."
                    )
                    else -> quotes.forEach { quote ->
                        CourierRow(
                            quote = quote,
                            selected = quote.courier == courier,
                            onSelect = { courier = quote.courier },
                        )
                        Spacer(Modifier.height(8.dp))
                    }
                }
            }

            Spacer(Modifier.height(24.dp))
        }

        // summary — products + shipping = total (FR-3.2)
        Column(
            Modifier
                .fillMaxWidth()
                .background(PcColors.Card)
                .padding(20.dp),
        ) {
            SummaryLine("Produk", formatIdr(productsTotal))
            if (pickupId != null) {
                SummaryLine("Ambil di toko", "Gratis")
            } else {
                SummaryLine(
                    "Ongkir" + (courier?.let { " · $it" } ?: ""),
                    if (courier == null) "—" else formatIdr(shippingCost),
                )
            }
            Spacer(Modifier.height(6.dp))
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text("Total", fontWeight = FontWeight.ExtraBold, color = PcColors.Ink)
                Text(formatIdr(total), fontWeight = FontWeight.ExtraBold, color = PcColors.Ink)
            }
            Spacer(Modifier.height(12.dp))
            PcButton(
                text = "Lanjut ke pembayaran",
                onClick = ::place,
                enabled = canPlace,
                loading = placing,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
private fun StepIndicator() {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(top = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        listOf("Keranjang" to true, "Pengiriman" to true, "Pembayaran" to false).forEach { (label, active) ->
            Column(Modifier.weight(1f)) {
                Box(
                    Modifier
                        .fillMaxWidth()
                        .height(4.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(if (active) PcColors.Brand else PcColors.BrandSoft)
                )
                Text(
                    label,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (active) PcColors.Brand else PcColors.InkMuted,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }
        }
    }
}

@Composable
private fun SectionTitle(text: String) {
    Text(text, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = PcColors.Ink)
}

@Composable
private fun SummaryLine(label: String, value: String) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(vertical = 2.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(label, fontSize = 13.sp, color = PcColors.InkMuted)
        Text(value, fontSize = 13.sp, color = PcColors.Ink)
    }
}

@Composable
private fun AddressRow(address: Address, selected: Boolean, onSelect: () -> Unit) {
    Box(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(PcColors.Card)
            .border(
                width = if (selected) 2.dp else 0.dp,
                color = if (selected) PcColors.Brand else Color.Transparent,
                shape = RoundedCornerShape(16.dp),
            )
            .clickable(onClick = onSelect)
            .padding(14.dp),
    ) {
        Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(address.label, fontWeight = FontWeight.Bold, color = PcColors.Ink)
                if (address.isDefault) {
                    Text(
                        "  UTAMA",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        color = PcColors.Brand,
                    )
                }
            }
            Text(address.recipientName, fontSize = 13.sp, color = PcColors.Ink)
            Text(
                listOfNotNull(
                    address.addressLine,
                    address.city,
                    address.postalCode.takeIf { it.isNotBlank() },
                ).joinToString(", "),
                fontSize = 12.sp,
                color = PcColors.InkMuted,
            )
            Text(address.phone, fontSize = 12.sp, color = PcColors.InkMuted)
        }
    }
}

@Composable
private fun ChoiceRow(title: String, detail: String, selected: Boolean, onSelect: () -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(PcColors.Card)
            .border(
                width = if (selected) 2.dp else 0.dp,
                color = if (selected) PcColors.Brand else Color.Transparent,
                shape = RoundedCornerShape(16.dp),
            )
            .clickable(onClick = onSelect)
            .padding(14.dp),
    ) {
        Text(title, fontWeight = FontWeight.Bold, color = PcColors.Ink)
        Text(detail, fontSize = 12.sp, color = PcColors.InkMuted)
    }
}

@Composable
private fun CourierRow(quote: ShippingQuote, selected: Boolean, onSelect: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(PcColors.Card)
            .border(
                width = if (selected) 2.dp else 0.dp,
                color = if (selected) PcColors.Brand else Color.Transparent,
                shape = RoundedCornerShape(16.dp),
            )
            .clickable(onClick = onSelect)
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Column {
            Text(quote.courier, fontWeight = FontWeight.Bold, color = PcColors.Ink)
            Text(quote.eta, fontSize = 12.sp, color = PcColors.InkMuted)
        }
        Text(formatIdr(quote.cost), fontWeight = FontWeight.Bold, color = PcColors.Ink)
    }
}

/**
 * Inline "add address" form (slide 36's add-new affordance).
 *
 * The design has no screen for adding an address even though it shows a picker, so this
 * is a deliberate addition rather than a design implementation.
 */
@Composable
private fun AddAddressForm(
    cities: List<String>,
    onSaved: (Address) -> Unit,
    onError: (String) -> Unit,
) {
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()

    var label by remember { mutableStateOf("Rumah") }
    var recipient by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var addressLine by remember { mutableStateOf("") }
    var city by remember { mutableStateOf(cities.firstOrNull().orEmpty()) }
    var postalCode by remember { mutableStateOf("") }
    var saving by remember { mutableStateOf(false) }

    val canSave = recipient.isNotBlank() && phone.isNotBlank() &&
        addressLine.isNotBlank() && city.isNotBlank() && !saving

    Column(Modifier.padding(top = 8.dp)) {
        PcField(value = label, onValueChange = { label = it }, label = "Label (Rumah, Kantor…)")
        Spacer(Modifier.height(8.dp))
        PcField(value = recipient, onValueChange = { recipient = it }, label = "Nama penerima")
        Spacer(Modifier.height(8.dp))
        PcField(
            value = phone,
            onValueChange = { phone = it },
            label = "Nomor HP",
            keyboardType = KeyboardType.Phone,
        )
        Spacer(Modifier.height(8.dp))
        PcField(
            value = addressLine,
            onValueChange = { addressLine = it },
            label = "Alamat lengkap",
            singleLine = false,
        )

        Spacer(Modifier.height(8.dp))
        Text("Kota", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = PcColors.Ink)
        Row(
            Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            // Only cities the shipping service can price. A free-text field here is how
            // you end up with a saved address that checkout rejects.
            cities.forEach { option ->
                val active = option == city
                Box(
                    Modifier
                        .clip(RoundedCornerShape(999.dp))
                        .background(if (active) PcColors.Brand else PcColors.Card)
                        .clickable { city = option }
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                ) {
                    Text(
                        option,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (active) Color.White else PcColors.Ink,
                    )
                }
            }
        }

        PcField(
            value = postalCode,
            onValueChange = { postalCode = it.filter(Char::isDigit).take(10) },
            label = "Kode pos (opsional)",
            keyboardType = KeyboardType.Number,
        )

        Spacer(Modifier.height(12.dp))
        PcButton(
            text = "Simpan alamat",
            onClick = {
                saving = true
                scope.launch {
                    try {
                        val saved = container.repository.createAddress(
                            AddressRequest(
                                label = label.trim().ifBlank { "Rumah" },
                                recipientName = recipient.trim(),
                                phone = phone.trim(),
                                addressLine = addressLine.trim(),
                                city = city,
                                postalCode = postalCode.trim(),
                            )
                        )
                        onSaved(saved)
                    } catch (e: ApiException) {
                        onError(e.message ?: "Alamat belum bisa disimpan.")
                    } finally {
                        saving = false
                    }
                }
            },
            enabled = canSave,
            loading = saving,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}
