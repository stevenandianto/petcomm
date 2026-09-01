package id.petcommerce.app.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import id.petcommerce.app.data.OrderStatus
import id.petcommerce.app.data.Product
import id.petcommerce.app.data.formatIdr
import id.petcommerce.app.network.ApiUrls
import id.petcommerce.app.ui.theme.PcColors

/** Filled brand CTA, the slides' primary button. */
@Composable
fun PcButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    loading: Boolean = false,
) {
    Button(
        onClick = onClick,
        modifier = modifier.height(56.dp),
        enabled = enabled && !loading,
        shape = RoundedCornerShape(16.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = PcColors.Brand,
            disabledContainerColor = PcColors.Brand.copy(alpha = 0.4f),
        ),
    ) {
        if (loading) {
            CircularProgressIndicator(
                modifier = Modifier.size(20.dp),
                color = Color.White,
                strokeWidth = 2.dp,
            )
        } else {
            Text(text, fontWeight = FontWeight.Bold, color = Color.White)
        }
    }
}

@Composable
fun PcSecondaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    OutlinedButton(
        onClick = onClick,
        modifier = modifier.height(56.dp),
        enabled = enabled,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.5.dp, PcColors.Brand),
    ) {
        Text(text, fontWeight = FontWeight.Bold, color = PcColors.Brand)
    }
}

@Composable
fun PcField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    keyboardType: KeyboardType = KeyboardType.Text,
    isPassword: Boolean = false,
    singleLine: Boolean = true,
    supporting: String? = null,
    isError: Boolean = false,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        modifier = modifier.fillMaxWidth(),
        singleLine = singleLine,
        isError = isError,
        supportingText = supporting?.let { { Text(it) } },
        visualTransformation =
            if (isPassword) PasswordVisualTransformation() else VisualTransformation.None,
        keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(
            keyboardType = if (isPassword) KeyboardType.Password else keyboardType,
        ),
        shape = RoundedCornerShape(12.dp),
    )
}

/**
 * Stand-in for a product photograph.
 *
 * `web/public/` is empty and no product row carries an image URL, so both clients
 * render a deterministic gradient derived from the product id — the same approach as
 * the web `ProductVisual`. Deterministic matters: a random gradient would change every
 * scroll, which reads as a loading bug.
 */
@Composable
fun ProductVisual(seed: String, modifier: Modifier = Modifier, label: String? = null) {
    val palettes = listOf(
        listOf(Color(0xFFF7A65B), Color(0xFFF2683C)),
        listOf(Color(0xFFD8B98C), Color(0xFFB98A50)),
        listOf(Color(0xFFCFE9D8), Color(0xFF8FC7A6)),
        listOf(Color(0xFFFBDFD3), Color(0xFFF3B49A)),
        listOf(Color(0xFFBFC0FF), Color(0xFF8A8BF0)),
        listOf(Color(0xFFF4C430), Color(0xFFE0A106)),
    )
    // Absolute value guards against Int.MIN_VALUE, whose abs() is still negative and
    // would throw on the modulo.
    val index = (seed.hashCode().toLong().let { if (it < 0) -it else it } % palettes.size).toInt()
    Box(
        modifier
            .clip(RoundedCornerShape(16.dp))
            .background(Brush.linearGradient(palettes[index])),
        contentAlignment = Alignment.BottomStart,
    ) {
        if (label != null) {
            Text(
                label.uppercase(),
                color = Color.White.copy(alpha = 0.85f),
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(10.dp),
            )
        }
    }
}

/** Circular pet avatar; falls back to the species emoji when there is no photo. */
@Composable
fun PetAvatar(photoUrl: String?, emoji: String, size: Int = 44) {
    val url = ApiUrls.absolute(photoUrl)
    Box(
        Modifier
            .size(size.dp)
            .clip(CircleShape)
            .background(PcColors.Peach),
        contentAlignment = Alignment.Center,
    ) {
        if (url != null) {
            AsyncImage(
                model = url,
                contentDescription = null,
                modifier = Modifier.fillMaxSize(),
                contentScale = ContentScale.Crop,
            )
        } else {
            Text(emoji, fontSize = (size / 2).sp)
        }
    }
}

/**
 * Catalog card (slides 32, 33).
 *
 * The design's wishlist heart is deliberately absent: there is no wishlist endpoint, and
 * on the web the same heart sat inside the card's click target so tapping it navigated
 * to the product instead — a control that lied twice. Add-to-cart takes its place.
 */
@Composable
fun ProductCard(
    product: Product,
    onClick: () -> Unit,
    onAdd: (() -> Unit)?,
    modifier: Modifier = Modifier,
    inCart: Int = 0,
) {
    Card(
        modifier = modifier.clickable(onClick = onClick),
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = PcColors.Card),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
    ) {
        Column(Modifier.padding(10.dp)) {
            ProductVisual(
                seed = product.id,
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(1f),
                label = product.category.takeIf { it.isNotBlank() },
            )
            Text(
                product.brand.uppercase(),
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                color = PcColors.InkMuted,
                modifier = Modifier.padding(top = 10.dp),
            )
            Text(
                product.name,
                fontWeight = FontWeight.Bold,
                fontSize = 14.sp,
                color = PcColors.Ink,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            Row(
                Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Column {
                    Text(
                        formatIdr(product.price),
                        fontWeight = FontWeight.ExtraBold,
                        color = PcColors.Ink,
                    )
                    // Only shown when the API actually returned a rating; a hardcoded
                    // five stars was one of the fake-data bugs cleaned out of the web PDP.
                    if (product.rating > 0) {
                        Text(
                            "★ %.1f · %d".format(product.rating, product.reviewCount),
                            fontSize = 11.sp,
                            color = PcColors.InkMuted,
                        )
                    }
                }
                if (onAdd != null) {
                    val soldOut = product.stock <= 0
                    val maxed = inCart >= product.stock
                    IconButton(
                        onClick = onAdd,
                        enabled = !soldOut && !maxed,
                        modifier = Modifier
                            .size(36.dp)
                            .clip(CircleShape)
                            .background(
                                if (soldOut || maxed) PcColors.BrandSoft else PcColors.Brand
                            ),
                    ) {
                        Icon(
                            Icons.Filled.Add,
                            contentDescription = "Add ${product.name} to cart",
                            tint = if (soldOut || maxed) PcColors.Brand else Color.White,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                }
            }
            if (product.stock <= 0) {
                Text(
                    "Sold out",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = PcColors.Coral,
                    modifier = Modifier.padding(top = 4.dp),
                )
            } else if (product.stock <= LOW_STOCK) {
                Text(
                    "Only ${product.stock} left",
                    fontSize = 11.sp,
                    color = PcColors.Coral,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }
        }
    }
}

private const val LOW_STOCK = 5

/** Quantity stepper (slide 35). At quantity 1 the minus becomes a delete. */
@Composable
fun QtyStepper(
    quantity: Int,
    onChange: (Int) -> Unit,
    max: Int,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier
            .clip(RoundedCornerShape(12.dp))
            .background(PcColors.Cream),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = { onChange(quantity - 1) }) {
            Icon(
                if (quantity <= 1) Icons.Filled.Delete else Icons.Filled.Remove,
                contentDescription = if (quantity <= 1) "Remove item" else "Decrease quantity",
                tint = PcColors.Ink,
                modifier = Modifier.size(18.dp),
            )
        }
        Text("$quantity", fontWeight = FontWeight.Bold, color = PcColors.Ink)
        IconButton(
            onClick = { onChange(quantity + 1) },
            // Capped at stock, so the cart can never ask for more than exists.
            enabled = quantity < max,
        ) {
            Icon(
                Icons.Filled.Add,
                contentDescription = "Increase quantity",
                tint = if (quantity < max) PcColors.Ink else PcColors.InkMuted,
                modifier = Modifier.size(18.dp),
            )
        }
    }
}

@Composable
fun StatusBadge(status: OrderStatus, modifier: Modifier = Modifier) {
    val (label, bg, fg) = when (status) {
        OrderStatus.WaitingForPayment -> Triple("AWAITING PAYMENT", PcColors.Gold, PcColors.Ink)
        OrderStatus.Paid -> Triple("PAID · PROCESSING", PcColors.BrandSoft, PcColors.Brand)
        OrderStatus.Shipped -> Triple("SHIPPED", PcColors.Mint, Color(0xFF14532D))
        OrderStatus.Completed -> Triple("COMPLETED", PcColors.Mint, Color(0xFF14532D))
        OrderStatus.Cancelled -> Triple("CANCELLED", PcColors.Peach, PcColors.Coral)
        // A status this build does not know about. Showing the raw value would leak an
        // internal name into the UI; "processing" is honest and non-committal.
        OrderStatus.Unknown -> Triple("PROCESSING", PcColors.Cream, PcColors.InkMuted)
    }
    Box(
        modifier
            .clip(RoundedCornerShape(999.dp))
            .background(bg)
            .padding(horizontal = 10.dp, vertical = 4.dp),
    ) {
        Text(label, fontSize = 10.sp, fontWeight = FontWeight.Bold, color = fg)
    }
}

@Composable
fun PcTopBar(title: String, onBack: (() -> Unit)? = null, trailing: @Composable (() -> Unit)? = null) {
    Row(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (onBack != null) {
            IconButton(
                onClick = onBack,
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(PcColors.Card),
            ) {
                Icon(Icons.Filled.ArrowBack, contentDescription = "Back", tint = PcColors.Ink)
            }
        }
        Text(
            title,
            fontWeight = FontWeight.Bold,
            fontSize = 18.sp,
            color = PcColors.Ink,
            modifier = Modifier
                .padding(start = 8.dp)
                .weight(1f),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        trailing?.invoke()
    }
}

/** Inline error strip. Carries the server's own wording where there is one. */
@Composable
fun ErrorBanner(message: String, modifier: Modifier = Modifier, onRetry: (() -> Unit)? = null) {
    Row(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(PcColors.Peach)
            .padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(message, color = PcColors.Ink, fontSize = 13.sp, modifier = Modifier.weight(1f))
        if (onRetry != null) {
            Text(
                "Retry",
                color = PcColors.Brand,
                fontWeight = FontWeight.Bold,
                fontSize = 13.sp,
                modifier = Modifier
                    .clickable(onClick = onRetry)
                    .padding(start = 12.dp),
            )
        }
    }
}

/**
 * Search field that submits on the keyboard action (slides 32, 33).
 *
 * Submit-driven rather than search-as-you-type: the backend has no pagination and runs
 * three ILIKE comparisons per row, so a request per keystroke would be a full table
 * scan per keystroke.
 */
@Composable
fun SearchBar(
    onSubmit: (String) -> Unit,
    modifier: Modifier = Modifier,
    initialQuery: String = "",
    placeholder: String = "Search \"salmon kibble\", \"feather wand\"…",
) {
    var query by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(initialQuery) }
    OutlinedTextField(
        value = query,
        onValueChange = { query = it },
        modifier = modifier.fillMaxWidth(),
        placeholder = { Text(placeholder, fontSize = 13.sp, color = PcColors.InkMuted) },
        leadingIcon = {
            Icon(Icons.Filled.Search, contentDescription = null, tint = PcColors.InkMuted)
        },
        trailingIcon = if (query.isNotEmpty()) {
            {
                IconButton(onClick = { query = ""; onSubmit("") }) {
                    Icon(Icons.Filled.Close, contentDescription = "Clear search", tint = PcColors.InkMuted)
                }
            }
        } else {
            null
        },
        singleLine = true,
        shape = RoundedCornerShape(999.dp),
        keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(
            imeAction = androidx.compose.ui.text.input.ImeAction.Search,
        ),
        keyboardActions = androidx.compose.foundation.text.KeyboardActions(
            onSearch = { onSubmit(query.trim()) },
        ),
    )
}

@Composable
fun LoadingBox(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = PcColors.Brand)
    }
}

@Composable
fun EmptyState(
    title: String,
    body: String,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier
            .fillMaxWidth()
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text("🐾", fontSize = 40.sp)
        Text(
            title,
            fontWeight = FontWeight.Bold,
            fontSize = 18.sp,
            color = PcColors.Ink,
            modifier = Modifier.padding(top = 12.dp),
        )
        Text(
            body,
            fontSize = 14.sp,
            color = PcColors.InkMuted,
            modifier = Modifier.padding(top = 6.dp),
        )
        if (actionLabel != null && onAction != null) {
            PcButton(
                text = actionLabel,
                onClick = onAction,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 20.dp),
            )
        }
    }
}
