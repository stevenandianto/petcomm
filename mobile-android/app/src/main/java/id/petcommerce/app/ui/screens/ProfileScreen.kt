package id.petcommerce.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.petcommerce.app.data.Pet
import id.petcommerce.app.data.PetType
import id.petcommerce.app.data.User
import id.petcommerce.app.ui.components.PcSecondaryButton
import id.petcommerce.app.ui.components.PcTopBar
import id.petcommerce.app.ui.components.PetAvatar
import id.petcommerce.app.ui.theme.PcColors

/**
 * Profile — the fifth bottom-nav destination.
 *
 * Not in the design deck (the slides show the tab but never the screen), so this is a
 * deliberate minimum: who you are, your pets, and a way out. The admin panel is not
 * reachable from here even for an admin account — it is a web surface, and the role is
 * granted out of band.
 */
@Composable
fun ProfileScreen(
    user: User,
    pets: List<Pet>,
    onEditPet: (String) -> Unit,
    onAddPet: () -> Unit,
    onServices: () -> Unit,
    onBookings: () -> Unit,
    onPassport: () -> Unit,
    onSignOut: () -> Unit,
) {
    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream),
    ) {
        PcTopBar(title = "Profil")

        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp),
        ) {
            Column(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(PcColors.Card)
                    .padding(16.dp),
            ) {
                Text(user.name, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp, color = PcColors.Ink)
                Text(user.email, fontSize = 13.sp, color = PcColors.InkMuted)
                if (user.phone.isNotBlank()) {
                    Text(user.phone, fontSize = 13.sp, color = PcColors.InkMuted)
                }
                if (user.city.isNotBlank()) {
                    Text(user.city, fontSize = 13.sp, color = PcColors.InkMuted)
                }
            }

            Spacer(Modifier.height(20.dp))
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Hewanmu", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = PcColors.Ink)
                TextButton(onClick = onAddPet) {
                    Text("+ Tambah", color = PcColors.Brand, fontWeight = FontWeight.Bold)
                }
            }

            if (pets.isEmpty()) {
                Text(
                    "Belum ada hewan. Tambah satu biar katalognya pas buatmu.",
                    fontSize = 13.sp,
                    color = PcColors.InkMuted,
                )
            } else {
                pets.forEach { pet ->
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .background(PcColors.Card)
                            .clickable { onEditPet(pet.id) }
                            .padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        PetAvatar(
                            photoUrl = pet.photoUrl,
                            emoji = PetType.fromWire(pet.petType)?.emoji ?: "🐾",
                        )
                        Column(Modifier.padding(start = 12.dp)) {
                            Text(pet.name, fontWeight = FontWeight.Bold, color = PcColors.Ink)
                            Text(
                                listOfNotNull(
                                    PetType.fromWire(pet.petType)?.label,
                                    pet.breed.takeIf { it.isNotBlank() },
                                    pet.ageYears.takeIf { it > 0 }?.let { "$it thn" },
                                ).joinToString(" · "),
                                fontSize = 12.sp,
                                color = PcColors.InkMuted,
                            )
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                }
            }

            Spacer(Modifier.height(20.dp))
            Text("Layanan", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = PcColors.Ink)
            Spacer(Modifier.height(8.dp))
            listOf(
                "Booking grooming, daycare, klinik" to onServices,
                "Booking-ku" to onBookings,
                "Pet Passport (vaksin & obat)" to onPassport,
            ).forEach { (label, onClick) ->
                Row(
                    Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(PcColors.Card)
                        .clickable(onClick = onClick)
                        .padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(label, fontWeight = FontWeight.Bold, color = PcColors.Ink)
                    Text("›", fontWeight = FontWeight.Bold, color = PcColors.Brand)
                }
                Spacer(Modifier.height(8.dp))
            }

            Spacer(Modifier.height(16.dp))
            PcSecondaryButton(
                text = "Keluar",
                onClick = onSignOut,
                modifier = Modifier.fillMaxWidth(),
            )
            // Honest about what signing out does and does not do. The JWT stays valid
            // server-side until it expires — there is no denylist yet.
            Text(
                "Keluar dari perangkat ini. Keranjangmu tetap tersimpan.",
                fontSize = 11.sp,
                color = PcColors.InkMuted,
                modifier = Modifier.padding(top = 6.dp),
            )
            Spacer(Modifier.height(24.dp))
        }
    }
}
