package id.petcommerce.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.petcommerce.app.ui.theme.PcColors

// Mobile · Welcome (slide 27): hero splash with brand mark, value prop, one CTA.
@Composable
fun WelcomeScreen(onGetStarted: () -> Unit, onSignIn: () -> Unit) {
    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream)
            .padding(20.dp)
    ) {
        // Hero panel
        Box(
            Modifier
                .fillMaxWidth()
                .weight(1f)
                .clip(RoundedCornerShape(28.dp))
                .background(PcColors.Brand),
            contentAlignment = Alignment.Center,
        ) {
            Text("🐾", fontSize = 96.sp)
            Text(
                "PetCommerce",
                color = Color.White,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 20.sp,
                modifier = Modifier.align(Alignment.TopStart).padding(20.dp),
            )
        }

        Spacer(Modifier.height(24.dp))
        Text(
            "Everything your\npet adores.",
            style = MaterialTheme.typography.headlineLarge,
            color = PcColors.Ink,
        )
        Spacer(Modifier.height(8.dp))
        Text(
            "Curated food, treats, and gear — picked for the pet you have, not just the species.",
            style = MaterialTheme.typography.bodyMedium,
        )

        Spacer(Modifier.height(20.dp))
        Button(
            onClick = onGetStarted,
            modifier = Modifier.fillMaxWidth().height(56.dp),
            shape = RoundedCornerShape(16.dp),
            colors = ButtonDefaults.buttonColors(containerColor = PcColors.Brand),
        ) { Text("Get started", fontWeight = FontWeight.Bold) }

        TextButton(onClick = onSignIn, modifier = Modifier.align(Alignment.CenterHorizontally)) {
            Text("Already with us? Sign in", color = PcColors.Brand)
        }
    }
}
