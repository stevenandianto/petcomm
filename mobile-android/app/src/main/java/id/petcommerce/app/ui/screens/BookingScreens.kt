package id.petcommerce.app.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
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
import id.petcommerce.app.data.Booking
import id.petcommerce.app.data.Pet
import id.petcommerce.app.data.PetType
import id.petcommerce.app.data.Service
import id.petcommerce.app.data.ShopZone
import id.petcommerce.app.data.Slot
import id.petcommerce.app.data.asSlotDate
import id.petcommerce.app.data.asSlotTime
import id.petcommerce.app.data.formatIdr
import id.petcommerce.app.network.ApiException
import id.petcommerce.app.ui.LocalAppContainer
import id.petcommerce.app.ui.components.EmptyState
import id.petcommerce.app.ui.components.ErrorBanner
import id.petcommerce.app.ui.components.LoadingBox
import id.petcommerce.app.ui.components.PcButton
import id.petcommerce.app.ui.components.PcField
import id.petcommerce.app.ui.components.PcSecondaryButton
import id.petcommerce.app.ui.components.PcTopBar
import id.petcommerce.app.ui.theme.PcColors
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Same window the backend accepts slots in (bookingDaysAhead is 30; the UI offers two weeks). */
private const val DAYS_SHOWN = 14
private const val NOTE_MAX = 300

private val dayChip = DateTimeFormatter.ofPattern("EEE d", Locale.forLanguageTag("id-ID"))

@Composable
private fun Chip(label: String, active: Boolean, enabled: Boolean = true, onClick: () -> Unit) {
    Box(
        Modifier
            .clip(RoundedCornerShape(999.dp))
            .background(if (active) PcColors.Brand else PcColors.Card)
            .border(1.dp, if (active) PcColors.Brand else PcColors.Border, RoundedCornerShape(999.dp))
            .clickable(enabled = enabled, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 8.dp),
    ) {
        Text(
            label,
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            color = when {
                active -> Color.White
                enabled -> PcColors.Ink
                else -> PcColors.Border
            },
        )
    }
}

/** Services list (PRD Flow 3, step 1): grooming, daycare and vet, filterable by kind. */
@Composable
fun ServicesScreen(onBack: () -> Unit, onService: (String) -> Unit, onMyBookings: () -> Unit) {
    val container = LocalAppContainer.current

    var services by remember { mutableStateOf<List<Service>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var kind by remember { mutableStateOf<String?>(null) }
    var attempt by remember { mutableStateOf(0) }

    LaunchedEffect(attempt) {
        error = null
        try {
            services = container.repository.services()
        } catch (e: ApiException) {
            error = e.message
        }
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream),
    ) {
        PcTopBar(title = "Layanan", onBack = onBack)

        Row(
            Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Chip("Semua", kind == null) { kind = null }
            listOf("grooming" to "Grooming", "daycare" to "Daycare", "vet" to "Klinik").forEach { (wire, label) ->
                Chip(label, kind == wire) { kind = wire }
            }
        }

        Spacer(Modifier.height(12.dp))

        when {
            error != null -> Column(Modifier.padding(20.dp)) {
                ErrorBanner(error!!, onRetry = { attempt++ })
            }
            services == null -> LoadingBox()
            else -> {
                val shown = services!!.filter { kind == null || it.kind == kind }
                LazyColumn(
                    Modifier.padding(horizontal = 20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    if (shown.isEmpty()) {
                        item {
                            EmptyState(
                                title = "Belum ada layanan",
                                body = "Layanan di kategori ini belum tersedia.",
                            )
                        }
                    }
                    items(shown, key = { it.id }) { service ->
                        ServiceCard(service, onClick = { onService(service.id) })
                    }
                    item {
                        PcSecondaryButton(
                            text = "Lihat booking-ku",
                            onClick = onMyBookings,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Spacer(Modifier.height(16.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun ServiceCard(service: Service, onClick: () -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(PcColors.Card)
            .clickable(onClick = onClick)
            .padding(16.dp),
    ) {
        Text(
            service.kindLabel.uppercase(),
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            color = PcColors.Brand,
        )
        Text(service.name, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = PcColors.Ink)
        if (service.shopLabel.isNotBlank()) {
            Text(service.shopLabel, fontSize = 12.sp, color = PcColors.InkMuted)
        }
        if (service.description.isNotBlank()) {
            Text(service.description, fontSize = 13.sp, color = PcColors.InkMuted, modifier = Modifier.padding(top = 4.dp))
        }
        Text(
            listOfNotNull(
                formatIdr(service.price),
                "${service.durationMinutes} menit",
                PetType.fromWire(service.petCategory)?.let { "khusus ${it.label.lowercase()}" },
            ).joinToString(" · "),
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            color = PcColors.Ink,
            modifier = Modifier.padding(top = 8.dp),
        )
    }
}

/** Book one service: pick pet, day and slot (PRD Flow 3, steps 2–3). Paid at the shop for now. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BookServiceScreen(
    serviceId: String,
    pets: List<Pet>,
    onBack: () -> Unit,
    onAddPet: () -> Unit,
    onBooked: () -> Unit,
) {
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()

    var service by remember { mutableStateOf<Service?>(null) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var attempt by remember { mutableStateOf(0) }

    val days = remember { (0 until DAYS_SHOWN).map { LocalDate.now(ShopZone).plusDays(it.toLong()) } }
    var day by remember { mutableStateOf(days.first()) }
    var slots by remember { mutableStateOf<List<Slot>?>(null) }
    var slotError by remember { mutableStateOf<String?>(null) }
    var slotAttempt by remember { mutableStateOf(0) }

    var petId by remember { mutableStateOf<String?>(null) }
    var startsAt by remember { mutableStateOf<String?>(null) }
    var note by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var submitError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(serviceId, attempt) {
        loadError = null
        try {
            service = container.repository.services().firstOrNull { it.id == serviceId }
            if (service == null) loadError = "Layanan itu udah nggak tersedia."
        } catch (e: ApiException) {
            loadError = e.message
        }
    }

    LaunchedEffect(serviceId, day, slotAttempt) {
        slots = null
        slotError = null
        startsAt = null
        try {
            slots = container.repository.slots(serviceId, day.toString())
        } catch (e: ApiException) {
            slotError = e.message
        }
    }

    val current = service
    val eligible = remember(current, pets) {
        pets.filter { current == null || current.petCategory.isBlank() || it.petType == current.petCategory }
    }
    // One eligible pet needs no choosing.
    val chosenPet = petId ?: eligible.singleOrNull()?.id

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream),
    ) {
        PcTopBar(title = current?.name ?: "Booking", onBack = onBack)

        when {
            loadError != null -> Column(Modifier.padding(20.dp)) {
                ErrorBanner(loadError!!, onRetry = { attempt++ })
            }
            current == null -> LoadingBox()
            else -> Column(
                Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp),
            ) {
                current.partner?.let { shop ->
                    Text("di ${shop.label}", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = PcColors.Ink)
                    if (shop.address.isNotBlank()) {
                        Text(shop.address, fontSize = 12.sp, color = PcColors.InkMuted)
                    }
                    Spacer(Modifier.height(4.dp))
                }
                Text(
                    "${formatIdr(current.price)} · ${current.durationMinutes} menit · bayar online atau di tempat",
                    fontSize = 13.sp,
                    color = PcColors.InkMuted,
                )

                Spacer(Modifier.height(20.dp))
                Text("Hewan", fontWeight = FontWeight.Bold, color = PcColors.Ink)
                Spacer(Modifier.height(8.dp))
                if (eligible.isEmpty()) {
                    Text(
                        PetType.fromWire(current.petCategory)
                            ?.let { "Layanan ini khusus ${it.label.lowercase()}. Tambah hewannya dulu." }
                            ?: "Tambah hewanmu dulu buat booking.",
                        fontSize = 13.sp,
                        color = PcColors.InkMuted,
                    )
                    Spacer(Modifier.height(8.dp))
                    PcSecondaryButton(text = "Tambah hewan", onClick = onAddPet, modifier = Modifier.fillMaxWidth())
                } else {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        eligible.forEach { pet ->
                            val emoji = PetType.fromWire(pet.petType)?.emoji ?: "🐾"
                            Chip("$emoji ${pet.name}", chosenPet == pet.id) { petId = pet.id }
                        }
                    }
                }

                Spacer(Modifier.height(20.dp))
                Text("Tanggal", fontWeight = FontWeight.Bold, color = PcColors.Ink)
                Spacer(Modifier.height(8.dp))
                Row(
                    Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    days.forEach { candidate ->
                        Chip(candidate.format(dayChip), candidate == day) { day = candidate }
                    }
                }

                Spacer(Modifier.height(20.dp))
                Text("Jam (WIB)", fontWeight = FontWeight.Bold, color = PcColors.Ink)
                Spacer(Modifier.height(8.dp))
                when {
                    slotError != null -> ErrorBanner(slotError!!, onRetry = { slotAttempt++ })
                    slots == null -> LoadingBox()
                    slots!!.isEmpty() -> Text(
                        "Nggak ada jam tersisa di tanggal ini. Coba tanggal lain.",
                        fontSize = 13.sp,
                        color = PcColors.InkMuted,
                    )
                    else -> FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        slots!!.forEach { slot ->
                            val label = slot.startsAt.asSlotTime() ?: slot.startsAt
                            Chip(
                                if (slot.available > 0) label else "$label · penuh",
                                startsAt == slot.startsAt,
                                enabled = slot.available > 0,
                            ) { startsAt = slot.startsAt }
                        }
                    }
                }

                Spacer(Modifier.height(20.dp))
                PcField(
                    value = note,
                    onValueChange = { note = it.take(NOTE_MAX) },
                    label = "Catatan (opsional)",
                    singleLine = false,
                    supporting = "${note.length}/$NOTE_MAX",
                )

                submitError?.let {
                    Spacer(Modifier.height(12.dp))
                    ErrorBanner(it)
                }

                Spacer(Modifier.height(20.dp))
                PcButton(
                    text = "Booking sekarang",
                    loading = busy,
                    enabled = chosenPet != null && startsAt != null,
                    modifier = Modifier.fillMaxWidth(),
                    onClick = {
                        val pet = chosenPet ?: return@PcButton
                        val slot = startsAt ?: return@PcButton
                        busy = true
                        submitError = null
                        scope.launch {
                            try {
                                container.repository.createBooking(serviceId, pet, slot, note.trim())
                                onBooked()
                            } catch (e: ApiException) {
                                submitError = e.message
                                // A 409 means the slot filled meanwhile; show fresh counts.
                                if (e is ApiException.Conflict) slotAttempt++
                            } finally {
                                busy = false
                            }
                        }
                    },
                )
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}

/** The signed-in user's bookings, newest first, with cancel while still confirmed. */
@Composable
fun BookingsScreen(onBack: () -> Unit, onServices: () -> Unit) {
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var paying by remember { mutableStateOf<String?>(null) }
    var openedPayment by remember { mutableStateOf(false) }

    var bookings by remember { mutableStateOf<List<Booking>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var cancelling by remember { mutableStateOf<String?>(null) }
    var attempt by remember { mutableStateOf(0) }

    LaunchedEffect(attempt) {
        error = null
        try {
            bookings = container.repository.bookings()
        } catch (e: ApiException) {
            error = e.message
        }
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream),
    ) {
        PcTopBar(title = "Booking-ku", onBack = onBack)

        error?.let {
            Column(Modifier.padding(horizontal = 20.dp, vertical = 8.dp)) {
                ErrorBanner(it, onRetry = { attempt++ })
            }
        }
        if (openedPayment) {
            // Midtrans confirms to the server, not the app, so the customer checks back.
            PcSecondaryButton(
                text = "Udah bayar, cek status",
                onClick = { attempt++ },
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 8.dp),
            )
        }

        when {
            bookings == null -> if (error == null) LoadingBox()
            bookings!!.isEmpty() -> EmptyState(
                title = "Belum ada booking",
                body = "Booking grooming, daycare, atau klinik bakal muncul di sini.",
                actionLabel = "Lihat layanan",
                onAction = onServices,
            )
            else -> LazyColumn(
                Modifier.padding(horizontal = 20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                items(bookings!!, key = { it.id }) { booking ->
                    BookingCard(
                        booking = booking,
                        paying = paying == booking.id,
                        onPay = {
                            paying = booking.id
                            scope.launch {
                                try {
                                    val session = container.repository.payBooking(booking.id)
                                    openedPayment = true
                                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(session.redirectUrl)))
                                } catch (e: ApiException) {
                                    error = if (e is ApiException.Unavailable) {
                                        "Pembayaran online belum diatur di server ini. Bayar di tempat dulu, ya."
                                    } else {
                                        e.message
                                    }
                                } finally {
                                    paying = null
                                }
                            }
                        },
                        cancelling = cancelling == booking.id,
                        onCancel = {
                            cancelling = booking.id
                            scope.launch {
                                try {
                                    container.repository.cancelBooking(booking.id)
                                    attempt++
                                } catch (e: ApiException) {
                                    error = e.message
                                } finally {
                                    cancelling = null
                                }
                            }
                        },
                    )
                }
                item { Spacer(Modifier.height(16.dp)) }
            }
        }
    }
}

@Composable
private fun BookingCard(
    booking: Booking,
    paying: Boolean,
    onPay: () -> Unit,
    cancelling: Boolean,
    onCancel: () -> Unit,
) {
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(PcColors.Card)
            .padding(16.dp),
    ) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                booking.service?.name ?: "Layanan",
                fontWeight = FontWeight.Bold,
                color = PcColors.Ink,
                modifier = Modifier.weight(1f),
            )
            val (bg, fg) = when (booking.status) {
                "cancelled" -> PcColors.Peach to PcColors.Coral
                "completed" -> PcColors.Mint to PcColors.MintInk
                else -> PcColors.BrandSoft to PcColors.Brand
            }
            Text(
                booking.statusLabel,
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = fg,
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(bg)
                    .padding(horizontal = 10.dp, vertical = 4.dp),
            )
        }
        Text(
            listOfNotNull(booking.startsAt.asSlotDate(), booking.startsAt.asSlotTime()?.let { "$it WIB" })
                .joinToString(" · "),
            fontSize = 13.sp,
            color = PcColors.Ink,
            modifier = Modifier.padding(top = 4.dp),
        )
        booking.service?.shopLabel?.takeIf { it.isNotBlank() }?.let {
            Text(it, fontSize = 12.sp, color = PcColors.InkMuted)
        }
        Text(
            listOfNotNull(
                booking.pet?.name,
                formatIdr(booking.price),
                if (booking.isPaid) "Lunas" else "belum dibayar",
            ).joinToString(" · "),
            fontSize = 12.sp,
            fontWeight = if (booking.isPaid) FontWeight.Bold else FontWeight.Normal,
            color = if (booking.isPaid) PcColors.MintInk else PcColors.InkMuted,
        )
        if (booking.status == "confirmed") {
            booking.vaccineLabel?.let {
                Text(
                    it,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = if (booking.vaccineStatus == "active") PcColors.MintInk else PcColors.Coral,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }
        }
        if (booking.note.isNotBlank()) {
            Text("“${booking.note}”", fontSize = 12.sp, color = PcColors.InkMuted, modifier = Modifier.padding(top = 4.dp))
        }
        // Shop orders collected at this visit ("Ambil sekalian grooming").
        val pickupItems = booking.pickupOrders.flatMap { it.items }
        if (booking.canPickup && pickupItems.isNotEmpty()) {
            Text(
                "Diambil saat datang: " + pickupItems.joinToString(", ") { item ->
                    "${item.quantity}× ${item.productName.ifBlank { "Produk" }}"
                },
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                color = PcColors.Brand,
                modifier = Modifier.padding(top = 4.dp),
            )
        }
        if (booking.canPay) {
            Spacer(Modifier.height(10.dp))
            PcButton(
                text = "Bayar sekarang",
                onClick = onPay,
                loading = paying,
                modifier = Modifier.fillMaxWidth(),
            )
        }
        if (booking.isPaid && booking.status == "confirmed") {
            Text(
                "Sudah dibayar. Mau batal? Hubungi toko untuk refund.",
                fontSize = 12.sp,
                color = PcColors.InkMuted,
                modifier = Modifier.padding(top = 4.dp),
            )
        }
        if (booking.canCancel) {
            Spacer(Modifier.height(8.dp))
            PcSecondaryButton(
                text = if (cancelling) "Membatalkan…" else "Batalkan",
                onClick = onCancel,
                enabled = !cancelling,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}
