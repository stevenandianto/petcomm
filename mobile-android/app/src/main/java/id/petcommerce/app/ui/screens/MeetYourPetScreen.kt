package id.petcommerce.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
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
import id.petcommerce.app.data.PetType
import id.petcommerce.app.ui.components.PcButton
import id.petcommerce.app.ui.components.PcTopBar
import id.petcommerce.app.ui.theme.PcColors

/**
 * Mobile · Meet your pet (slide 30).
 *
 * Species picker only — no network call. The species chosen here seeds the pet-profile
 * form on the next screen, which is what actually creates the pet.
 *
 * "Nanti aja" is a real path, not a dead end: the home screen has an empty state
 * that routes back here, because a user who skips still needs a way in.
 */
@Composable
fun MeetYourPetScreen(
    onPicked: (PetType) -> Unit,
    onSkip: () -> Unit,
    onBack: (() -> Unit)? = null,
) {
    var selected by remember { mutableStateOf<PetType?>(null) }

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream),
    ) {
        PcTopBar(title = "", onBack = onBack)

        Column(Modifier.padding(horizontal = 20.dp)) {
            Text("Langkah 2 dari 2", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = PcColors.Brand)
            Text(
                "Kita belanja\nbuat siapa?",
                style = MaterialTheme.typography.headlineLarge,
                color = PcColors.Ink,
                modifier = Modifier.padding(top = 4.dp),
            )
            Text(
                "Biar katalognya pas buat hewanmu, kami cuma tampilkan yang cocok buat mereka.",
                fontSize = 14.sp,
                color = PcColors.InkMuted,
                modifier = Modifier.padding(top = 6.dp),
            )
        }

        LazyVerticalGrid(
            columns = GridCells.Fixed(3),
            modifier = Modifier
                .weight(1f)
                .padding(horizontal = 20.dp, vertical = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            items(PetType.entries) { type ->
                val active = selected == type
                Box(
                    Modifier
                        .aspectRatio(1f)
                        .clip(RoundedCornerShape(20.dp))
                        .background(if (active) PcColors.Brand else PcColors.Card)
                        .clickable { selected = type },
                    contentAlignment = Alignment.Center,
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(type.emoji, fontSize = 32.sp)
                        Text(
                            type.label,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (active) androidx.compose.ui.graphics.Color.White else PcColors.Ink,
                            modifier = Modifier.padding(top = 6.dp),
                        )
                    }
                }
            }
        }

        Column(Modifier.padding(horizontal = 20.dp)) {
            PcButton(
                text = "Tambah hewanmu",
                onClick = { selected?.let(onPicked) },
                enabled = selected != null,
                modifier = Modifier.fillMaxWidth(),
            )
            TextButton(
                onClick = onSkip,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Nanti aja", color = PcColors.InkMuted)
            }
            Spacer(Modifier.height(12.dp))
        }
    }
}
