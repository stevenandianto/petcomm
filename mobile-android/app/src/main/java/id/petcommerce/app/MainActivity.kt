package id.petcommerce.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import id.petcommerce.app.ui.screens.WelcomeScreen
import id.petcommerce.app.ui.theme.PetCommerceTheme

// Navigation graph maps to the mobile slides 27–39:
//   welcome (27) → signin (28) → signup (29) → meetPet (30) → petProfile (31)
//   → home (32) → browse (33) → product (34) → cart (35) → checkout (36)
//   → payment (37) → orderConfirmed (38) → orderTracking (39)
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            PetCommerceTheme {
                val nav = rememberNavController()
                NavHost(navController = nav, startDestination = "welcome") {
                    composable("welcome") {
                        WelcomeScreen(
                            onGetStarted = { nav.navigate("signup") },
                            onSignIn = { nav.navigate("signin") },
                        )
                    }
                    // TODO: implement remaining screens from slides 28–39 following
                    // the same pattern as WelcomeScreen, reusing PcColors / theme.
                    composable("signin") { /* SignInScreen() */ }
                    composable("signup") { /* SignUpScreen() */ }
                    composable("meetPet") { /* MeetYourPetScreen() */ }
                    composable("petProfile") { /* PetProfileScreen() */ }
                    composable("home") { /* HomeScreen() */ }
                    composable("browse") { /* BrowseScreen() */ }
                    composable("product/{id}") { /* ProductDetailScreen() */ }
                    composable("cart") { /* CartScreen() */ }
                    composable("checkout") { /* CheckoutScreen() */ }
                    composable("payment") { /* PaymentScreen() */ }
                    composable("orderConfirmed") { /* OrderConfirmedScreen() */ }
                    composable("orderTracking") { /* OrderTrackingScreen() */ }
                }
            }
        }
    }
}
