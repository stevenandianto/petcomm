package id.petcommerce.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.petcommerce.app.data.DueState
import id.petcommerce.app.data.HealthKind
import id.petcommerce.app.data.HealthRecord
import id.petcommerce.app.data.HealthRecordRequest
import id.petcommerce.app.data.Pet
import id.petcommerce.app.data.PetType
import id.petcommerce.app.data.asDay
import id.petcommerce.app.data.asPassportDay
import id.petcommerce.app.data.dueState
import id.petcommerce.app.data.todayInJakarta
import id.petcommerce.app.network.ApiException
import id.petcommerce.app.ui.LocalAppContainer
import id.petcommerce.app.ui.components.EmptyState
import id.petcommerce.app.ui.components.ErrorBanner
import id.petcommerce.app.ui.components.LoadingBox
import id.petcommerce.app.ui.components.PcButton
import id.petcommerce.app.ui.components.PcField
import id.petcommerce.app.ui.components.PetAvatar
import id.petcommerce.app.ui.components.PcTopBar
import id.petcommerce.app.ui.theme.PcColors
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch

private const val TEXT_MAX = 300

/** The soonest planned next dose across a pet's records, if any. */
private fun List<HealthRecord>.nextDue(): HealthRecord? =
    filter { it.nextDueOn.isNotBlank() }.minByOrNull { it.nextDueOn }

/** "Berikutnya 14 Des 2026", coloured by how close it is. */
@Composable
internal fun DueBadge(nextDueOn: String) {
    val state = dueState(nextDueOn) ?: return
    val (bg, fg) = when (state) {
        DueState.Overdue -> PcColors.Peach to PcColors.Coral
        DueState.Soon -> PcColors.Gold to PcColors.Ink
        DueState.Ok -> PcColors.Mint to PcColors.MintInk
    }
    val label = if (state == DueState.Overdue) "Lewat jadwal" else "Berikutnya"
    Text(
        "$label ${nextDueOn.asPassportDay().orEmpty()}",
        fontSize = 11.sp,
        fontWeight = FontWeight.Bold,
        color = fg,
        modifier = Modifier
            .padding(top = 6.dp)
            .clip(RoundedCornerShape(999.dp))
            .background(bg)
            .padding(horizontal = 10.dp, vertical = 4.dp),
    )
}

/** Pet Passport list: every pet with its record count and soonest next dose. */
@Composable
fun PassportListScreen(onBack: () -> Unit, onPet: (String) -> Unit, onAddPet: () -> Unit) {
    val container = LocalAppContainer.current
    var passports by remember { mutableStateOf<List<Pair<Pet, List<HealthRecord>>>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var attempt by remember { mutableStateOf(0) }

    LaunchedEffect(attempt) {
        error = null
        try {
            val pets = container.repository.pets()
            passports = coroutineScope {
                pets.map { pet -> async { pet to container.repository.passport(pet.id).records } }.awaitAll()
            }
        } catch (e: ApiException) {
            error = e.message
        }
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream),
    ) {
        PcTopBar(title = "Pet Passport", onBack = onBack)

        error?.let {
            Column(Modifier.padding(horizontal = 20.dp, vertical = 8.dp)) {
                ErrorBanner(it, onRetry = { attempt++ })
            }
        }

        when {
            passports == null -> if (error == null) LoadingBox()
            passports!!.isEmpty() -> EmptyState(
                title = "Belum ada hewan",
                body = "Tambah hewan dulu, lalu catat vaksin dan obatnya di sini.",
                actionLabel = "Tambah hewan",
                onAction = onAddPet,
            )
            else -> LazyColumn(
                Modifier.padding(horizontal = 20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                item {
                    Text(
                        "Buku vaksin digital: vaksin, obat kutu, dan obat cacing tiap hewan, plus jadwal berikutnya.",
                        fontSize = 13.sp,
                        color = PcColors.InkMuted,
                    )
                }
                items(passports!!, key = { it.first.id }) { (pet, records) ->
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(20.dp))
                            .background(PcColors.Card)
                            .clickable { onPet(pet.id) }
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        PetAvatar(pet.photoUrl, PetType.fromWire(pet.petType)?.emoji ?: "🐾")
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(pet.name, fontWeight = FontWeight.Bold, color = PcColors.Ink)
                            Text(
                                listOfNotNull(PetType.fromWire(pet.petType)?.label, "${records.size} catatan")
                                    .joinToString(" · "),
                                fontSize = 12.sp,
                                color = PcColors.InkMuted,
                            )
                            records.nextDue()?.let { DueBadge(it.nextDueOn) }
                        }
                        Text("›", fontSize = 22.sp, color = PcColors.InkMuted)
                    }
                }
                item { Spacer(Modifier.height(16.dp)) }
            }
        }
    }
}

/** One pet's passport: health profile, history, and a form to add a dose. */
@Composable
fun PassportScreen(petId: String, onBack: () -> Unit) {
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()

    var pet by remember { mutableStateOf<Pet?>(null) }
    var records by remember { mutableStateOf<List<HealthRecord>>(emptyList()) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var attempt by remember { mutableStateOf(0) }

    var weight by remember { mutableStateOf("") }
    var allergies by remember { mutableStateOf("") }
    var healthMsg by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var savingHealth by remember { mutableStateOf(false) }

    var kind by remember { mutableStateOf(HealthKind.Vaccine) }
    var name by remember { mutableStateOf("") }
    var givenOn by remember { mutableStateOf(todayInJakarta().toString()) }
    var nextDueOn by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var recordError by remember { mutableStateOf<String?>(null) }
    var adding by remember { mutableStateOf(false) }
    var deleting by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(petId, attempt) {
        loadError = null
        try {
            val data = container.repository.passport(petId)
            if (pet == null) {
                weight = if (data.pet.weightKg > 0) data.pet.weightKg.toString().removeSuffix(".0") else ""
                allergies = data.pet.allergies
            }
            pet = data.pet
            records = data.records
        } catch (e: ApiException) {
            loadError = e.message
        }
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(PcColors.Cream),
    ) {
        PcTopBar(title = pet?.name ?: "Pet Passport", onBack = onBack)

        loadError?.let {
            Column(Modifier.padding(horizontal = 20.dp, vertical = 8.dp)) {
                ErrorBanner(it, onRetry = { attempt++ })
            }
        }
        if (pet == null) {
            if (loadError == null) LoadingBox()
            return@Column
        }

        Column(
            Modifier
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            SectionCard("Profil kesehatan") {
                PcField(
                    value = weight,
                    onValueChange = { weight = it },
                    label = "Berat (kg)",
                    keyboardType = KeyboardType.Decimal,
                )
                PcField(
                    value = allergies,
                    onValueChange = { allergies = it.take(TEXT_MAX) },
                    label = "Alergi",
                    supporting = "Misalnya: ayam, debu",
                )
                healthMsg?.let { (ok, text) ->
                    Text(text, fontSize = 13.sp, color = if (ok) PcColors.MintInk else PcColors.Coral)
                }
                PcButton(
                    text = "Simpan",
                    loading = savingHealth,
                    modifier = Modifier.fillMaxWidth(),
                    onClick = {
                        val kg = if (weight.isBlank()) 0.0 else weight.replace(',', '.').toDoubleOrNull()
                        if (kg == null || kg < 0 || kg > 200) {
                            healthMsg = false to "Berat harus angka antara 0 dan 200 kg."
                            return@PcButton
                        }
                        savingHealth = true
                        scope.launch {
                            healthMsg = try {
                                pet = container.repository.updateHealth(petId, kg, allergies.trim())
                                true to "Tersimpan."
                            } catch (e: ApiException) {
                                false to (e.message ?: "Gagal menyimpan.")
                            } finally {
                                savingHealth = false
                            }
                        }
                    },
                )
            }

            Text("Riwayat", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = PcColors.Ink)
            if (records.isEmpty()) {
                Text(
                    "Belum ada catatan. Tambah vaksin atau obat pertama di bawah.",
                    fontSize = 13.sp,
                    color = PcColors.InkMuted,
                )
            }
            records.forEach { record ->
                RecordCard(
                    record = record,
                    deleting = deleting == record.id,
                    onDelete = {
                        deleting = record.id
                        scope.launch {
                            try {
                                container.repository.deleteHealthRecord(petId, record.id)
                                attempt++
                            } catch (e: ApiException) {
                                recordError = e.message
                            } finally {
                                deleting = null
                            }
                        }
                    },
                )
            }

            SectionCard("Tambah catatan") {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    HealthKind.entries.forEach { k ->
                        KindChip(k.label, active = kind == k) { kind = k }
                    }
                }
                PcField(
                    value = name,
                    onValueChange = { name = it.take(80) },
                    label = "Nama vaksin / obat",
                    supporting = if (kind == HealthKind.Vaccine) "Misalnya: Tricat, Rabies" else "Misalnya: Revolution",
                )
                PcField(
                    value = givenOn,
                    onValueChange = { givenOn = it.trim() },
                    label = "Tanggal diberikan",
                    supporting = "Format TTTT-BB-HH, misalnya ${todayInJakarta()}",
                    isError = givenOn.isNotBlank() && givenOn.asDay() == null,
                )
                PcField(
                    value = nextDueOn,
                    onValueChange = { nextDueOn = it.trim() },
                    label = "Jadwal berikutnya (opsional)",
                    supporting = "Format TTTT-BB-HH",
                    isError = nextDueOn.isNotBlank() && nextDueOn.asDay() == null,
                )
                PcField(
                    value = note,
                    onValueChange = { note = it.take(TEXT_MAX) },
                    label = "Catatan (opsional)",
                    supporting = "Misalnya: di Klinik Sehat, dr. Rina",
                )
                recordError?.let { ErrorBanner(it) }
                PcButton(
                    text = "Tambah catatan",
                    loading = adding,
                    enabled = name.isNotBlank() && givenOn.asDay() != null &&
                        (nextDueOn.isBlank() || nextDueOn.asDay() != null),
                    modifier = Modifier.fillMaxWidth(),
                    onClick = {
                        adding = true
                        recordError = null
                        scope.launch {
                            try {
                                container.repository.addHealthRecord(
                                    petId,
                                    HealthRecordRequest(kind.wire, name.trim(), givenOn, nextDueOn, note.trim()),
                                )
                                name = ""
                                nextDueOn = ""
                                note = ""
                                attempt++
                            } catch (e: ApiException) {
                                recordError = e.message
                            } finally {
                                adding = false
                            }
                        }
                    },
                )
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@Composable
private fun SectionCard(title: String, content: @Composable () -> Unit) {
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(PcColors.Card)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(title, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = PcColors.Ink)
        content()
    }
}

@Composable
private fun KindChip(label: String, active: Boolean, onClick: () -> Unit) {
    Box(
        Modifier
            .clip(RoundedCornerShape(999.dp))
            .background(if (active) PcColors.Brand else PcColors.Card)
            .border(1.dp, if (active) PcColors.Brand else PcColors.Border, RoundedCornerShape(999.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        Text(label, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = if (active) Color.White else PcColors.Ink)
    }
}

@Composable
private fun RecordCard(record: HealthRecord, deleting: Boolean, onDelete: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(PcColors.Card)
            .padding(16.dp),
    ) {
        Column(Modifier.weight(1f)) {
            Text(record.kindLabel.uppercase(), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = PcColors.Brand)
            Text(record.name, fontWeight = FontWeight.Bold, color = PcColors.Ink)
            Text(
                "Diberikan ${record.givenOn.asPassportDay() ?: record.givenOn}",
                fontSize = 12.sp,
                color = PcColors.InkMuted,
            )
            if (record.note.isNotBlank()) {
                Text("“${record.note}”", fontSize = 12.sp, color = PcColors.InkMuted)
            }
            if (record.nextDueOn.isNotBlank()) DueBadge(record.nextDueOn)
        }
        Text(
            if (deleting) "Menghapus…" else "Hapus",
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            color = PcColors.Coral,
            modifier = Modifier
                .clip(RoundedCornerShape(8.dp))
                .clickable(enabled = !deleting, onClick = onDelete)
                .padding(6.dp),
        )
    }
}
