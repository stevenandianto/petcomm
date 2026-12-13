package id.petcommerce.app.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.petcommerce.app.data.Pet
import id.petcommerce.app.data.PetType
import id.petcommerce.app.network.ApiException
import id.petcommerce.app.ui.LocalAppContainer
import id.petcommerce.app.ui.components.ErrorBanner
import id.petcommerce.app.ui.components.PcButton
import id.petcommerce.app.ui.components.PcField
import id.petcommerce.app.ui.components.PcTopBar
import id.petcommerce.app.ui.components.PetAvatar
import id.petcommerce.app.util.MAX_PHOTO_BYTES
import id.petcommerce.app.util.copyToCache
import id.petcommerce.app.ui.theme.PcColors
import kotlinx.coroutines.launch

/**
 * Mobile · Pet profile (slide 31). Creates or edits a pet (FR-1.2).
 *
 * The slide's "personality" chips (Playful / Lazy / Anxious / …) are not built: they are
 * outside PRD FR-1.2, the backend has no column for them, and there is no
 * recommendation engine that would consume them. Same call the web pet-profile made.
 *
 * Photo upload is a two-step flow, because the server's is: the pet must exist before
 * `POST /pets/:id/photo` has an id to attach to. So a new pet is created first, then the
 * photo uploads against it.
 */
@Composable
fun PetProfileScreen(
    existing: Pet?,
    initialType: PetType?,
    onSaved: () -> Unit,
    onDeleted: () -> Unit,
    onBack: () -> Unit,
) {
    val container = LocalAppContainer.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var name by remember { mutableStateOf(existing?.name ?: "") }
    var type by remember {
        mutableStateOf(PetType.fromWire(existing?.petType) ?: initialType ?: PetType.Cat)
    }
    var breed by remember { mutableStateOf(existing?.breed ?: "") }
    var age by remember { mutableStateOf(existing?.ageYears?.takeIf { it > 0 }?.toString() ?: "") }
    var photoUrl by remember { mutableStateOf(existing?.photoUrl?.takeIf { it.isNotBlank() }) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var uploading by remember { mutableStateOf(false) }

    // Held until the pet has an id to attach it to, which is the case for a new pet.
    var pendingPhoto by remember { mutableStateOf<java.io.File?>(null) }
    var pendingMime by remember { mutableStateOf("image/jpeg") }

    val picker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        val picked = context.copyToCache(uri, MAX_PHOTO_BYTES)
        when {
            picked == null -> error = "Gambarnya nggak bisa dibaca."
            picked.tooLarge -> error = "Gambarnya lebih dari 5 MB. Pilih yang lebih kecil."
            else -> {
                error = null
                pendingPhoto = picked.file
                pendingMime = picked.mimeType
                if (existing != null) {
                    // Editing: upload straight away so the change is visible immediately.
                    uploading = true
                    scope.launch {
                        try {
                            val updated = container.repository.uploadPetPhoto(
                                existing.id, picked.file!!, picked.mimeType
                            )
                            photoUrl = updated.photoUrl
                            pendingPhoto = null
                        } catch (e: ApiException) {
                            error = e.message
                        } finally {
                            uploading = false
                            picked.file?.delete()
                        }
                    }
                }
            }
        }
    }

    val canSave = name.isNotBlank() && !busy

    fun save() {
        if (!canSave) return
        error = null
        busy = true
        scope.launch {
            try {
                val years = age.toIntOrNull() ?: 0
                val pet = if (existing == null) {
                    container.repository.createPet(name.trim(), type, breed.trim(), years)
                } else {
                    container.repository.updatePet(existing.id, name.trim(), type, breed.trim(), years)
                }
                // A photo picked before the pet existed uploads now that there is an id.
                pendingPhoto?.let { file ->
                    try {
                        container.repository.uploadPetPhoto(pet.id, file, pendingMime)
                    } catch (e: ApiException) {
                        // The pet is saved; only the photo failed. Saying so beats
                        // discarding a successful save.
                        error = "${pet.name} udah disimpan, tapi fotonya gagal di-upload: ${e.message}"
                    } finally {
                        file.delete()
                    }
                }
                if (error == null) onSaved()
            } catch (e: ApiException) {
                error = e.message
            } finally {
                busy = false
            }
        }
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream)
            .imePadding()
            .verticalScroll(rememberScrollState()),
    ) {
        PcTopBar(title = if (existing == null) "Tambah hewanmu" else "Ubah ${existing.name}", onBack = onBack)

        Column(Modifier.padding(horizontal = 20.dp)) {
            if (error != null) {
                ErrorBanner(error!!)
                Spacer(Modifier.height(12.dp))
            }

            // photo
            Row(verticalAlignment = Alignment.CenterVertically) {
                PetAvatar(photoUrl = photoUrl, emoji = type.emoji, size = 72)
                Column(Modifier.padding(start = 16.dp)) {
                    TextButton(
                        onClick = {
                            picker.launch(
                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                            )
                        },
                        enabled = !uploading,
                    ) {
                        Text(
                            when {
                                uploading -> "Meng-upload…"
                                photoUrl != null || pendingPhoto != null -> "Ganti foto"
                                else -> "Tambah foto"
                            },
                            color = PcColors.Brand,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                    Text(
                        "JPEG, PNG atau WebP · maks. 5 MB",
                        fontSize = 11.sp,
                        color = PcColors.InkMuted,
                        modifier = Modifier.padding(start = 12.dp),
                    )
                }
            }

            Spacer(Modifier.height(16.dp))
            Text("Jenis hewan", fontWeight = FontWeight.Bold, color = PcColors.Ink)
            Spacer(Modifier.height(8.dp))
            // Chips rather than free text: petType must match a product's petCategory
            // exactly, and a typo would personalise the catalog to zero products.
            Row(
                Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                PetType.entries.forEach { candidate ->
                    val active = candidate == type
                    Box(
                        Modifier
                            .clip(RoundedCornerShape(999.dp))
                            .background(if (active) PcColors.Brand else PcColors.Card)
                            .clickable { type = candidate }
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                    ) {
                        Text(
                            "${candidate.emoji} ${candidate.label}",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (active) Color.White else PcColors.Ink,
                        )
                    }
                }
            }

            Spacer(Modifier.height(16.dp))
            PcField(value = name, onValueChange = { name = it }, label = "Nama")
            Spacer(Modifier.height(12.dp))
            PcField(value = breed, onValueChange = { breed = it }, label = "Ras (opsional)")
            Spacer(Modifier.height(12.dp))
            PcField(
                value = age,
                onValueChange = { input -> age = input.filter(Char::isDigit).take(2) },
                label = "Umur dalam tahun (opsional)",
                keyboardType = KeyboardType.Number,
                // The server rejects anything outside 0–40; two digits keeps the client
                // inside that without inventing a different rule.
                supporting = "0–40",
            )

            Spacer(Modifier.height(20.dp))
            PcButton(
                text = "Simpan & lanjut",
                onClick = ::save,
                enabled = canSave,
                loading = busy,
                modifier = Modifier.fillMaxWidth(),
            )

            if (existing != null) {
                TextButton(
                    onClick = {
                        scope.launch {
                            try {
                                container.repository.deletePet(existing.id)
                                onDeleted()
                            } catch (e: ApiException) {
                                error = e.message
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Hapus ${existing.name}", color = PcColors.Coral)
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}
