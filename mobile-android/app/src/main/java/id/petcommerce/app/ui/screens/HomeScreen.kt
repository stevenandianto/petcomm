package id.petcommerce.app.ui.screens

import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.petcommerce.app.data.Pet
import id.petcommerce.app.data.PetType
import id.petcommerce.app.data.Product
import id.petcommerce.app.data.ProductCategory
import id.petcommerce.app.data.UpcomingDose
import id.petcommerce.app.network.ApiException
import id.petcommerce.app.ui.LocalAppContainer
import id.petcommerce.app.ui.components.EmptyState
import id.petcommerce.app.ui.components.ErrorBanner
import id.petcommerce.app.ui.components.LoadingBox
import id.petcommerce.app.ui.components.PetAvatar
import id.petcommerce.app.ui.components.ProductCard
import id.petcommerce.app.ui.components.SearchBar
import id.petcommerce.app.ui.theme.PcColors

/**
 * Mobile · Personalised home (slide 32).
 *
 * The hero, the section heading and the grid are all scoped to the active pet — that
 * personalisation is the product's UVP (FR-1.3), so the pet's own `petType` drives the
 * catalog query rather than a hardcoded "cat".
 *
 * Three things on the slide are absent by decision, all for the same reason: the promo
 * bar's "Gratis ongkir di atas Rp250.000" (shipping is always charged — there is no
 * free-shipping rule anywhere in the backend), "Langganan & hemat" (no recurring orders)
 * and the vet-on-call banner (no such product). Promising a price that will not be
 * honoured is worse than a shorter header.
 */
@Composable
fun HomeScreen(
    pets: List<Pet>,
    activePet: Pet?,
    userFirstName: String,
    onSelectPet: (String) -> Unit,
    onProduct: (String) -> Unit,
    onSearch: (String) -> Unit,
    onBrowse: (category: String?) -> Unit,
    onAddPet: () -> Unit,
    onPassport: (petId: String) -> Unit,
) {
    val container = LocalAppContainer.current
    val cartLines by container.cartStore.lines.collectAsState()

    var products by remember { mutableStateOf<List<Product>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var reloadToken by remember { mutableStateOf(0) }

    val petType = PetType.fromWire(activePet?.petType)

    // PRD Home: "Jadwal Vaksin Berikutnya". A failed load just hides the card.
    var doses by remember { mutableStateOf<List<UpcomingDose>>(emptyList()) }
    LaunchedEffect(pets) {
        doses = try {
            if (pets.isEmpty()) emptyList() else container.repository.upcomingDoses()
        } catch (e: ApiException) {
            emptyList()
        }
    }

    LaunchedEffect(petType, reloadToken) {
        products = null
        error = null
        try {
            products = container.repository.products(petCategory = petType?.wire)
        } catch (e: ApiException) {
            error = e.message
        }
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream),
    ) {
        // greeting
        Row(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            PetAvatar(photoUrl = activePet?.photoUrl, emoji = petType?.emoji ?: "🐾")
            Column(Modifier.padding(start = 12.dp)) {
                Text(
                    if (activePet != null) "Hai $userFirstName, belanja buat" else "Hai $userFirstName",
                    fontSize = 12.sp,
                    color = PcColors.InkMuted,
                )
                Text(
                    activePet?.let { pet ->
                        listOfNotNull(pet.name, pet.breed.takeIf { it.isNotBlank() })
                            .joinToString(" · ")
                    } ?: "Yuk, kenalin hewanmu",
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                    color = PcColors.Ink,
                )
            }
        }

        // pet switcher, only when there is a choice to make
        if (pets.size > 1) {
            Row(
                Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 20.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                pets.forEach { pet ->
                    val active = pet.id == activePet?.id
                    Box(
                        Modifier
                            .clip(RoundedCornerShape(999.dp))
                            .background(if (active) PcColors.Brand else PcColors.Card)
                            .clickable { onSelectPet(pet.id) }
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                    ) {
                        Text(
                            pet.name,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (active) Color.White else PcColors.Ink,
                        )
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
        }

        SearchBar(onSubmit = onSearch, modifier = Modifier.padding(horizontal = 20.dp))

        if (activePet == null) {
            // Someone who tapped "Nanti aja" still needs a route in; without this
            // the personalised home is just an unexplained generic catalog.
            EmptyState(
                title = "Kamu belanja buat siapa?",
                body = "Tambah hewanmu, nanti katalognya cuma tampilkan yang cocok buat mereka.",
                actionLabel = "Tambah hewanmu",
                onAction = onAddPet,
            )
            return@Column
        }

        Spacer(Modifier.height(16.dp))

        LazyVerticalGrid(
            columns = GridCells.Fixed(2),
            modifier = Modifier.weight(1f),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(
                start = 20.dp, end = 20.dp, bottom = 24.dp
            ),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item(span = { androidx.compose.foundation.lazy.grid.GridItemSpan(2) }) {
                Column {
                    HeroBanner(petName = activePet.name, onShop = { onBrowse(null) })
                    Spacer(Modifier.height(16.dp))
                    if (doses.isNotEmpty()) {
                        UpcomingCard(doses.take(3), onPassport)
                        Spacer(Modifier.height(16.dp))
                    }
                    CategoryRow(onPick = { onBrowse(it.wire) })
                    Spacer(Modifier.height(20.dp))
                    Text(
                        "PILIHAN BUAT ${activePet.name.uppercase()}",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = PcColors.Brand,
                    )
                    Text(
                        "Favorit para ${petType?.label?.lowercase() ?: "hewan"}",
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 22.sp,
                        color = PcColors.Ink,
                    )
                    Spacer(Modifier.height(4.dp))
                }
            }

            when {
                error != null -> item(span = { androidx.compose.foundation.lazy.grid.GridItemSpan(2) }) {
                    ErrorBanner(error!!, onRetry = { reloadToken++ })
                }
                products == null -> item(span = { androidx.compose.foundation.lazy.grid.GridItemSpan(2) }) {
                    LoadingBox()
                }
                products!!.isEmpty() -> item(span = { androidx.compose.foundation.lazy.grid.GridItemSpan(2) }) {
                    EmptyState(
                        title = "Belum ada buat ${activePet.name}",
                        body = "Belum ada produk buat jenis hewan ini. Lihat semua produk aja.",
                        actionLabel = "Lihat katalog",
                        onAction = { onBrowse(null) },
                    )
                }
                else -> items(products!!, key = { it.id }) { product ->
                    ProductCard(
                        product = product,
                        onClick = { onProduct(product.id) },
                        onAdd = {
                            container.cartStore.add(product.id, 1, product.stock)
                        },
                        inCart = cartLines.firstOrNull { it.productId == product.id }?.quantity ?: 0,
                    )
                }
            }
        }
    }
}

@Composable
private fun HeroBanner(petName: String, onShop: () -> Unit) {
    Box(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(24.dp))
            .background(PcColors.Ink)
            .padding(20.dp),
    ) {
        Column {
            Box(
                Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color.White.copy(alpha = 0.15f))
                    .padding(horizontal = 10.dp, vertical = 4.dp),
            ) {
                Text(
                    "BUAT ${petName.uppercase()}",
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                )
            }
            Text(
                "Dipilih buat\n$petName.",
                fontSize = 26.sp,
                fontWeight = FontWeight.ExtraBold,
                color = Color.White,
                modifier = Modifier.padding(top = 12.dp),
            )
            Box(
                Modifier
                    .padding(top = 16.dp)
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color.White)
                    .clickable(onClick = onShop)
                    .padding(horizontal = 18.dp, vertical = 12.dp),
            ) {
                Text("Lihat pilihannya", fontWeight = FontWeight.Bold, color = PcColors.Ink, fontSize = 14.sp)
            }
        }
    }
}

@Composable
private fun UpcomingCard(doses: List<UpcomingDose>, onPassport: (String) -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(24.dp))
            .background(PcColors.Card)
            .padding(16.dp),
    ) {
        Text("JADWAL BERIKUTNYA", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = PcColors.Brand)
        doses.forEach { dose ->
            Column(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .clickable { onPassport(dose.petId) }
                    .padding(vertical = 8.dp),
            ) {
                Text(
                    "${dose.petName} · ${dose.kindLabel} ${dose.name}",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = PcColors.Ink,
                )
                DueBadge(dose.nextDueOn)
            }
        }
    }
}

@Composable
private fun CategoryRow(onPick: (ProductCategory) -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        ProductCategory.entries.forEach { category ->
            Box(
                Modifier
                    .clip(RoundedCornerShape(16.dp))
                    .background(PcColors.Card)
                    .clickable { onPick(category) }
                    .padding(horizontal = 16.dp, vertical = 12.dp),
            ) {
                Text(category.label, fontWeight = FontWeight.Bold, fontSize = 13.sp, color = PcColors.Ink)
            }
        }
    }
}
