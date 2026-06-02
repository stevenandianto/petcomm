package id.petcommerce.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// Design tokens sampled from the PetCommerce design slides (Direction B · Pounce).
object PcColors {
    val Brand = Color(0xFF3B30F0)       // electric blue
    val BrandSoft = Color(0xFFE8E6FF)
    val Ink = Color(0xFF121212)
    val InkMuted = Color(0xFF6B6B6B)
    val Cream = Color(0xFFF2EFE9)        // app background
    val Card = Color(0xFFFFFFFF)
    val Gold = Color(0xFFF4C430)
    val Coral = Color(0xFFF2683C)
    val Mint = Color(0xFFCFE9D8)
    val Peach = Color(0xFFFBDFD3)
}

private val PcColorScheme = lightColorScheme(
    primary = PcColors.Brand,
    onPrimary = Color.White,
    secondary = PcColors.Gold,
    background = PcColors.Cream,
    onBackground = PcColors.Ink,
    surface = PcColors.Card,
    onSurface = PcColors.Ink,
)

private val PcTypography = Typography(
    headlineLarge = TextStyle(fontWeight = FontWeight.ExtraBold, fontSize = 34.sp, lineHeight = 38.sp),
    headlineMedium = TextStyle(fontWeight = FontWeight.Bold, fontSize = 24.sp),
    titleLarge = TextStyle(fontWeight = FontWeight.Bold, fontSize = 18.sp),
    bodyLarge = TextStyle(fontSize = 16.sp, color = PcColors.Ink),
    bodyMedium = TextStyle(fontSize = 14.sp, color = PcColors.InkMuted),
    labelSmall = TextStyle(fontWeight = FontWeight.Bold, fontSize = 11.sp),
)

private val PcShapes = Shapes(
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(24.dp),
)

@Composable
fun PetCommerceTheme(content: @Composable () -> Unit) {
    // The brand is consistent across light/dark; we keep the cream light scheme.
    @Suppress("UNUSED_EXPRESSION") isSystemInDarkTheme()
    MaterialTheme(
        colorScheme = PcColorScheme,
        typography = PcTypography,
        shapes = PcShapes,
        content = content,
    )
}
