package id.petcommerce.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import id.petcommerce.app.data.User
import id.petcommerce.app.network.ApiException
import id.petcommerce.app.ui.LocalAppContainer
import id.petcommerce.app.ui.components.ErrorBanner
import id.petcommerce.app.ui.components.PcButton
import id.petcommerce.app.ui.components.PcField
import id.petcommerce.app.ui.components.PcTopBar
import id.petcommerce.app.ui.theme.PcColors
import kotlinx.coroutines.launch

/**
 * Mobile · Sign up, step 1 (slide 29).
 *
 * The slide's stepper reads Account → Meet your pet → done, and that is how the flow is
 * wired: this screen creates the account, then hands off to [MeetYourPetScreen].
 *
 * Phone and city are collected and **sent**, not dropped: the backend stores them
 * (`users.phone`, `users.city`) and checkout prefills from them. Same for the newsletter
 * checkbox, which maps to `marketingOptIn` — consent collected but never stored is
 * consent you cannot prove you have.
 */
@Composable
fun SignUpScreen(
    onSignedUp: (User) -> Unit,
    onSignIn: () -> Unit,
    onBack: () -> Unit,
) {
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()

    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var acceptedTerms by remember { mutableStateOf(false) }
    var newsletter by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    // min=8 is the server's rule (registerReq binding). Mirrored here so the user is
    // told before a round trip, not instead of the server checking.
    val passwordTooShort = password.isNotEmpty() && password.length < 8
    val canSubmit = name.isNotBlank() && email.isNotBlank() &&
        password.length >= 8 && acceptedTerms && !busy

    fun submit() {
        if (!canSubmit) return
        error = null
        busy = true
        scope.launch {
            try {
                val user = container.repository.register(
                    email = email.trim(),
                    name = name.trim(),
                    password = password,
                    phone = phone.trim(),
                    city = city.trim(),
                    marketingOptIn = newsletter,
                )
                onSignedUp(user)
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
        PcTopBar(title = "", onBack = onBack)

        Column(Modifier.padding(horizontal = 20.dp)) {
            Text("Langkah 1 dari 2", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = PcColors.Brand)
            Text(
                "Bikin akunmu.",
                style = MaterialTheme.typography.headlineLarge,
                color = PcColors.Ink,
                modifier = Modifier.padding(top = 4.dp),
            )

            Spacer(Modifier.height(20.dp))

            if (error != null) {
                ErrorBanner(error!!)
                Spacer(Modifier.height(12.dp))
            }

            PcField(value = name, onValueChange = { name = it }, label = "Nama lengkap")
            Spacer(Modifier.height(12.dp))
            PcField(
                value = email,
                onValueChange = { email = it },
                label = "Email",
                keyboardType = KeyboardType.Email,
            )
            Spacer(Modifier.height(12.dp))
            PcField(
                value = phone,
                onValueChange = { phone = it },
                label = "Nomor HP (opsional)",
                keyboardType = KeyboardType.Phone,
            )
            Spacer(Modifier.height(12.dp))
            PcField(
                value = city,
                onValueChange = { city = it },
                label = "Kota (opsional)",
                supporting = "Dipakai untuk isi alamat kirim nanti.",
            )
            Spacer(Modifier.height(12.dp))
            PcField(
                value = password,
                onValueChange = { password = it },
                label = "Kata sandi",
                isPassword = true,
                isError = passwordTooShort,
                supporting = if (passwordTooShort) "Minimal 8 karakter." else "Minimal 8 karakter.",
            )

            Spacer(Modifier.height(12.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(
                    checked = acceptedTerms,
                    onCheckedChange = { acceptedTerms = it },
                    colors = CheckboxDefaults.colors(checkedColor = PcColors.Brand),
                )
                // Actually gates submission rather than being decorative.
                Text("Saya setuju dengan Syarat dan Kebijakan Privasi", fontSize = 13.sp, color = PcColors.Ink)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(
                    checked = newsletter,
                    onCheckedChange = { newsletter = it },
                    colors = CheckboxDefaults.colors(checkedColor = PcColors.Brand),
                )
                Text("Kirimi saya tips merawat hewan dan promo", fontSize = 13.sp, color = PcColors.Ink)
            }

            Spacer(Modifier.height(12.dp))
            PcButton(
                text = "Lanjut · Kenalin hewanmu",
                onClick = ::submit,
                enabled = canSubmit,
                loading = busy,
                modifier = Modifier.fillMaxWidth(),
            )

            Spacer(Modifier.height(20.dp))
            SocialSignInPlaceholder()

            Spacer(Modifier.height(12.dp))
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Udah punya akun?", fontSize = 14.sp, color = PcColors.InkMuted)
                TextButton(onClick = onSignIn) {
                    Text("Masuk", color = PcColors.Brand, fontWeight = FontWeight.Bold)
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}
