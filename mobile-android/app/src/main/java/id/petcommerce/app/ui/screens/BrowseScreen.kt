package id.petcommerce.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.petcommerce.app.data.PetType
import id.petcommerce.app.data.Product
import id.petcommerce.app.data.ProductCategory
import id.petcommerce.app.network.ApiException
import id.petcommerce.app.ui.LocalAppContainer
import id.petcommerce.app.ui.components.EmptyState
import id.petcommerce.app.ui.components.ErrorBanner
import id.petcommerce.app.ui.components.LoadingBox
import id.petcommerce.app.ui.components.ProductCard
import id.petcommerce.app.ui.components.SearchBar
import id.petcommerce.app.ui.theme.PcColors

/** Sort orders offered in the UI. */
private enum class Sort(val label: String) {
    TopRated("Top rated"),
    PriceLow("Price: low to high"),
    PriceHigh("Price: high to low"),
}

/**
 * Mobile · Browse (slide 33): search, pet filter, category tabs, sort, 2-column grid.
 *
 * Sorting happens on the device. The backend's `/products` has one fixed order
 * (`rating desc`) and no sort parameter, and it returns the whole matching set anyway —
 * there is no pagination — so sorting the list already in hand is honest rather than a
 * fake control. It does mean the order is only correct for what was fetched, which is
 * fine while the response is the complete result and would need a server-side sort the
 * moment pagination lands.
 */
@Composable
fun BrowseScreen(
    initialQuery: String?,
    initialPetType: String?,
    initialCategory: String?,
    onProduct: (String) -> Unit,
) {
    val container = LocalAppContainer.current
    val cartLines by container.cartStore.lines.collectAsState()

    var query by remember { mutableStateOf(initialQuery.orEmpty()) }
    var petType by remember { mutableStateOf(PetType.fromWire(initialPetType)) }
    var category by remember {
        mutableStateOf(ProductCategory.entries.firstOrNull { it.wire == initialCategory })
    }
    var sort by remember { mutableStateOf(Sort.TopRated) }

    var products by remember { mutableStateOf<List<Product>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var reloadToken by remember { mutableStateOf(0) }

    // Keyed on every filter: changing one cancels the previous fetch's effect, so a slow
    // earlier response can no longer overwrite a newer one — the fetch race the web
    // client had to guard against explicitly.
    LaunchedEffect(query, petType, category, reloadToken) {
        products = null
        error = null
        try {
            products = container.repository.products(
                petCategory = petType?.wire,
                category = category?.wire,
                query = query.takeIf { it.isNotBlank() },
            )
        } catch (e: ApiException) {
            error = e.message
        }
    }

    val sorted = remember(products, sort) {
        val list = products ?: return@remember null
        when (sort) {
            Sort.TopRated -> list.sortedByDescending { it.rating }
            Sort.PriceLow -> list.sortedBy { it.price }
            Sort.PriceHigh -> list.sortedByDescending { it.price }
        }
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream),
    ) {
        Spacer(Modifier.height(8.dp))
        SearchBar(
            onSubmit = { query = it },
            initialQuery = initialQuery.orEmpty(),
            modifier = Modifier.padding(horizontal = 20.dp),
        )

        Spacer(Modifier.height(12.dp))
        // pet filter
        FilterRow(
            options = PetType.entries.map { it.label to it },
            selected = petType,
            onSelect = { petType = it },
            allLabel = "All pets",
        )

        Spacer(Modifier.height(8.dp))
        // category filter
        FilterRow(
            options = ProductCategory.entries.map { it.label to it },
            selected = category,
            onSelect = { category = it },
            allLabel = "Everything",
        )

        Spacer(Modifier.height(8.dp))
        Row(
            Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Sort.entries.forEach { option ->
                val active = option == sort
                Box(
                    Modifier
                        .clip(RoundedCornerShape(999.dp))
                        .background(if (active) PcColors.Ink else Color.Transparent)
                        .clickable { sort = option }
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                ) {
                    Text(
                        option.label,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (active) Color.White else PcColors.InkMuted,
                    )
                }
            }
        }

        Spacer(Modifier.height(12.dp))

        LazyVerticalGrid(
            columns = GridCells.Fixed(2),
            modifier = Modifier.weight(1f),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, bottom = 24.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (query.isNotBlank()) {
                item(span = { GridItemSpan(2) }) {
                    Text(
                        "Results for “$query”",
                        fontWeight = FontWeight.Bold,
                        color = PcColors.Ink,
                        modifier = Modifier.padding(bottom = 4.dp),
                    )
                }
            }

            when {
                error != null -> item(span = { GridItemSpan(2) }) {
                    ErrorBanner(error!!, onRetry = { reloadToken++ })
                }
                sorted == null -> item(span = { GridItemSpan(2) }) { LoadingBox() }
                sorted.isEmpty() -> item(span = { GridItemSpan(2) }) {
                    EmptyState(
                        title = "Nothing matches that",
                        body = "Try a different filter, or clear the search.",
                    )
                }
                else -> items(sorted, key = { it.id }) { product ->
                    ProductCard(
                        product = product,
                        onClick = { onProduct(product.id) },
                        onAdd = { container.cartStore.add(product.id, 1, product.stock) },
                        inCart = cartLines.firstOrNull { it.productId == product.id }?.quantity ?: 0,
                    )
                }
            }
        }
    }
}

/**
 * Horizontal chip row with an "all" option.
 *
 * Generic over the option type so the pet and category rows cannot drift apart in
 * appearance or behaviour.
 */
@Composable
private fun <T> FilterRow(
    options: List<Pair<String, T>>,
    selected: T?,
    onSelect: (T?) -> Unit,
    allLabel: String,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 20.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Chip(label = allLabel, active = selected == null, onClick = { onSelect(null) })
        options.forEach { (label, value) ->
            Chip(label = label, active = selected == value, onClick = { onSelect(value) })
        }
    }
}

@Composable
private fun Chip(label: String, active: Boolean, onClick: () -> Unit) {
    Box(
        Modifier
            .clip(RoundedCornerShape(999.dp))
            .background(if (active) PcColors.Brand else PcColors.Card)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 8.dp),
    ) {
        Text(
            label,
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            color = if (active) Color.White else PcColors.Ink,
        )
    }
}
