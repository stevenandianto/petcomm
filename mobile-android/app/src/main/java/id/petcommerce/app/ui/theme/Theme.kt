package id.petcommerce.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.petcommerce.app.R

// PetCommerce design system foundations (confirmed 13 Dec 2026), the same palette as
// web/tailwind.config.ts. The old names are kept so screens pick up the new palette
// without changes; each comment names the design system token.
object PcColors {
    val Brand = Color(0xFF7B3FE4)       // brand/500
    val BrandSoft = Color(0xFFF4EEFF)   // brand/50
    val BrandTint = Color(0xFFB9A0F0)   // brand/300, decorative only, never text
    val Ink = Color(0xFF1E1A2B)         // neutral/900
    val InkMuted = Color(0xFF6E6880)    // neutral/600, secondary text (AA)
    val Cream = Color(0xFFFAF8FC)       // neutral/25, app background
    val Card = Color(0xFFFFFFFF)        // neutral/0
    val Border = Color(0xFFD9D4E2)      // neutral/200
    val Gold = Color(0xFFFFD98F)        // cream/300
    val Coral = Color(0xFFC62F2F)       // error red, also used for low stock
    val Mint = Color(0xFFE3F6EA)        // mint/50
    val MintTint = Color(0xFF9EDDB8)    // mint/300
    val MintInk = Color(0xFF1E6B45)     // mint/700, text on mint
    val Peach = Color(0xFFFFF5E1)       // cream/50
}

private val PcColorScheme = lightColorScheme(
    primary = PcColors.Brand,
    onPrimary = Color.White,
    secondary = PcColors.Gold,
    error = PcColors.Coral,
    outline = PcColors.Border,
    background = PcColors.Cream,
    onBackground = PcColors.Ink,
    surface = PcColors.Card,
    onSurface = PcColors.Ink,
)

// One variable font file serves every weight; the weight axis is set per entry.
@OptIn(ExperimentalTextApi::class)
private val PlusJakartaSans = FontFamily(
    listOf(400, 500, 600, 700, 800).map { weight ->
        Font(
            R.font.plus_jakarta_sans,
            FontWeight(weight),
            variationSettings = FontVariation.Settings(FontVariation.weight(weight)),
        )
    },
)

private fun TextStyle.jakarta() = copy(fontFamily = PlusJakartaSans)

// Every Material style is set to Plus Jakarta Sans, so a Text with no style, or a
// component's own label, does not fall back to Roboto.
private val PcTypography = Typography().run {
    copy(
        displayLarge = displayLarge.jakarta(),
        displayMedium = displayMedium.jakarta(),
        displaySmall = displaySmall.jakarta(),
        headlineLarge = TextStyle(fontWeight = FontWeight.ExtraBold, fontSize = 34.sp, lineHeight = 38.sp).jakarta(),
        headlineMedium = TextStyle(fontWeight = FontWeight.Bold, fontSize = 24.sp).jakarta(),
        headlineSmall = headlineSmall.jakarta(),
        titleLarge = TextStyle(fontWeight = FontWeight.Bold, fontSize = 18.sp).jakarta(),
        titleMedium = titleMedium.jakarta(),
        titleSmall = titleSmall.jakarta(),
        bodyLarge = TextStyle(fontSize = 16.sp, color = PcColors.Ink).jakarta(),
        bodyMedium = TextStyle(fontSize = 14.sp, color = PcColors.InkMuted).jakarta(),
        bodySmall = bodySmall.jakarta(),
        labelLarge = labelLarge.jakarta(),
        labelMedium = labelMedium.jakarta(),
        labelSmall = TextStyle(fontWeight = FontWeight.Bold, fontSize = 11.sp).jakarta(),
    )
}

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
