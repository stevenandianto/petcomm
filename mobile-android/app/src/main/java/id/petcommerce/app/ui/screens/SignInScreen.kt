package id.petcommerce.app.ui.screens

import androidx.compose.foundation.background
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.draw.clip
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
 * Mobile · Sign in (slide 28).
 *
 * Two things the slide shows are not built, for the same reason the web sign-in does not
 * have them: the magic-link toggle needs email delivery and a one-time-token endpoint,
 * and "Forgot password" needs a reset flow. Neither exists on the backend. The Google /
 * Apple / Facebook buttons are rendered but disabled with a reason — PRD FR-1.1 mentions
 * Google only, and even that has no implementation. A control that looks tappable and
 * does nothing is worse than one that explains itself.
 */
@Composable
fun SignInScreen(
    onSignedIn: (User) -> Unit,
    onSignUp: () -> Unit,
    onBack: () -> Unit,
) {
    val container = LocalAppContainer.current
    val scope = rememberCoroutineScope()

    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var keepSignedIn by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    val canSubmit = email.isNotBlank() && password.isNotBlank() && !busy

    fun submit() {
        if (!canSubmit) return
        error = null
        busy = true
        scope.launch {
            try {
                val user = container.repository.signIn(
                    email = email.trim(),
                    password = password,
                    keepSignedIn = keepSignedIn,
                )
                onSignedIn(user)
            } catch (e: ApiException) {
                // The 401 message deliberately does not say which field was wrong:
                // "no account with that email" confirms which addresses are registered.
                error = when (e) {
                    is ApiException.Unauthorized -> "That email and password don't match."
                    else -> e.message
                }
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
            Text(
                "Welcome back.",
                style = MaterialTheme.typography.headlineLarge,
                color = PcColors.Ink,
            )
            Text(
                "Sign in to pick up where you left off.",
                fontSize = 14.sp,
                color = PcColors.InkMuted,
                modifier = Modifier.padding(top = 6.dp),
            )

            Spacer(Modifier.height(24.dp))

            if (error != null) {
                ErrorBanner(error!!)
                Spacer(Modifier.height(12.dp))
            }

            PcField(
                value = email,
                onValueChange = { email = it },
                label = "Email",
                keyboardType = KeyboardType.Email,
            )
            Spacer(Modifier.height(12.dp))
            PcField(
                value = password,
                onValueChange = { password = it },
                label = "Password",
                isPassword = true,
            )

            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(
                    checked = keepSignedIn,
                    onCheckedChange = { keepSignedIn = it },
                    colors = CheckboxDefaults.colors(checkedColor = PcColors.Brand),
                )
                // Genuinely wired: unchecked keeps the token in memory only, so it dies
                // with the process, mirroring the session cookie a browser gets.
                Text("Keep me signed in", fontSize = 14.sp, color = PcColors.Ink)
            }

            Spacer(Modifier.height(12.dp))
            PcButton(
                text = "Sign in",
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
                Text("New here?", fontSize = 14.sp, color = PcColors.InkMuted)
                TextButton(onClick = onSignUp) {
                    Text("Create an account", color = PcColors.Brand, fontWeight = FontWeight.Bold)
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

/**
 * The three SSO buttons from the slides, disabled with the reason shown once.
 *
 * Shared by sign-in and sign-up so the explanation cannot drift between them.
 */
@Composable
fun SocialSignInPlaceholder() {
    Column(Modifier.fillMaxWidth()) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            listOf("Google", "Apple", "Facebook").forEach { provider ->
                Box(
                    Modifier
                        .weight(1f)
                        .height(48.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(PcColors.Card),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(provider, fontSize = 13.sp, color = PcColors.InkMuted)
                }
            }
        }
        Text(
            "Social sign-in isn't connected yet — use your email for now.",
            fontSize = 11.sp,
            color = PcColors.InkMuted,
            modifier = Modifier.padding(top = 6.dp),
        )
    }
}
