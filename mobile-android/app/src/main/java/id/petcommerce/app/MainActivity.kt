package id.petcommerce.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Receipt
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import id.petcommerce.app.data.PetType
import id.petcommerce.app.ui.LocalAppContainer
import id.petcommerce.app.ui.SessionState
import id.petcommerce.app.ui.SessionViewModel
import id.petcommerce.app.ui.screens.BookServiceScreen
import id.petcommerce.app.ui.screens.BookingsScreen
import id.petcommerce.app.ui.screens.BrowseScreen
import id.petcommerce.app.ui.screens.CartScreen
import id.petcommerce.app.ui.screens.CheckoutScreen
import id.petcommerce.app.ui.screens.HomeScreen
import id.petcommerce.app.ui.screens.MeetYourPetScreen
import id.petcommerce.app.ui.screens.OrderConfirmedScreen
import id.petcommerce.app.ui.screens.OrderDetailScreen
import id.petcommerce.app.ui.screens.OrdersScreen
import id.petcommerce.app.ui.screens.PassportListScreen
import id.petcommerce.app.ui.screens.PassportScreen
import id.petcommerce.app.ui.screens.PaymentScreen
import id.petcommerce.app.ui.screens.PetProfileScreen
import id.petcommerce.app.ui.screens.ProductDetailScreen
import id.petcommerce.app.ui.screens.ProfileScreen
import id.petcommerce.app.ui.screens.ServicesScreen
import id.petcommerce.app.ui.screens.SignInScreen
import id.petcommerce.app.ui.screens.SignUpScreen
import id.petcommerce.app.ui.screens.WelcomeScreen
import id.petcommerce.app.ui.theme.PcColors
import id.petcommerce.app.ui.theme.PetCommerceTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { PetCommerceApp() }
    }
}

/** Routes. Kept as constants so a typo is a compile error rather than a dead link. */
private object Route {
    const val WELCOME = "welcome"
    const val SIGN_IN = "signin"
    const val SIGN_UP = "signup"
    const val MEET_PET = "meetPet"
    const val PET_PROFILE = "petProfile"
    const val HOME = "home"
    const val BROWSE = "browse"
    const val PRODUCT = "product"
    const val CART = "cart"
    const val CHECKOUT = "checkout"
    const val PAYMENT = "payment"
    const val CONFIRMED = "confirmed"
    const val ORDERS = "orders"
    const val ORDER = "order"
    const val PROFILE = "profile"
    const val SERVICES = "services"
    const val BOOK_SERVICE = "bookService"
    const val BOOKINGS = "bookings"
    const val PASSPORTS = "passports"
    const val PASSPORT = "passport"
}

/** The five bottom-nav destinations (slides 32–39 all show this bar). */
private data class Tab(val route: String, val label: String, val icon: ImageVector)

private val TABS = listOf(
    Tab(Route.HOME, "Beranda", Icons.Filled.Home),
    Tab(Route.BROWSE, "Cari", Icons.Filled.Search),
    Tab(Route.CART, "Keranjang", Icons.Filled.ShoppingCart),
    Tab(Route.ORDERS, "Pesanan", Icons.Filled.Receipt),
    Tab(Route.PROFILE, "Profil", Icons.Filled.Person),
)

@Composable
fun PetCommerceApp() {
    val app = LocalContext.current.applicationContext as PetCommerceApplication
    val container = app.container

    CompositionLocalProvider(LocalAppContainer provides container) {
        PetCommerceTheme {
            val session: SessionViewModel = viewModel(
                factory = viewModelFactory {
                    initializer { SessionViewModel(container.repository, container.cartStore) }
                }
            )
            val state by session.state.collectAsState()

            when (state) {
                // A splash while the stored token is resolved. Rendering the welcome
                // screen here would flash a signed-out app at every returning user.
                SessionState.Loading -> Box(
                    Modifier
                        .fillMaxSize()
                        .background(PcColors.Cream),
                    contentAlignment = Alignment.Center,
                ) {
                    CircularProgressIndicator(color = PcColors.Brand)
                }

                else -> AppNavigation(session = session, state = state)
            }
        }
    }
}

@Composable
private fun AppNavigation(session: SessionViewModel, state: SessionState) {
    val nav = rememberNavController()
    val container = LocalAppContainer.current
    val cartLines by container.cartStore.lines.collectAsState()

    val backStack by nav.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route?.substringBefore('?')?.substringBefore('/')
    val showBottomBar = currentRoute in TABS.map { it.route }

    val signedIn = state as? SessionState.SignedIn

    // A session that ends while a private screen is open — an expired token surfacing as
    // a 401 — pops back to the welcome screen instead of leaving an empty shell.
    LaunchedEffect(signedIn == null) {
        if (signedIn == null && currentRoute != null && currentRoute !in PUBLIC_ROUTES) {
            nav.navigate(Route.WELCOME) {
                popUpTo(nav.graph.findStartDestination().id) { inclusive = true }
            }
        }
    }

    Scaffold(
        bottomBar = {
            if (showBottomBar) {
                NavigationBar(containerColor = PcColors.Card) {
                    TABS.forEach { tab ->
                        val selected = currentRoute == tab.route
                        NavigationBarItem(
                            selected = selected,
                            onClick = {
                                nav.navigate(tab.route) {
                                    // Tabs are siblings, not a stack: without this every
                                    // tap would deepen the back stack.
                                    popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            icon = {
                                val count = cartLines.sumOf { it.quantity }
                                if (tab.route == Route.CART && count > 0) {
                                    BadgedBox(badge = { Badge { Text("$count") } }) {
                                        Icon(tab.icon, contentDescription = tab.label)
                                    }
                                } else {
                                    Icon(tab.icon, contentDescription = tab.label)
                                }
                            },
                            label = { Text(tab.label) },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = PcColors.Brand,
                                selectedTextColor = PcColors.Brand,
                                indicatorColor = PcColors.BrandSoft,
                            ),
                        )
                    }
                }
            }
        },
        containerColor = PcColors.Cream,
    ) { padding ->
        NavHost(
            navController = nav,
            startDestination = if (signedIn != null) Route.HOME else Route.WELCOME,
            modifier = Modifier.padding(padding),
        ) {
            composable(Route.WELCOME) {
                WelcomeScreen(
                    onGetStarted = { nav.navigate(Route.SIGN_UP) },
                    onSignIn = { nav.navigate(Route.SIGN_IN) },
                )
            }

            composable(Route.SIGN_IN) {
                SignInScreen(
                    onSignedIn = { user ->
                        session.onSignedIn(user)
                        nav.navigate(Route.HOME) {
                            popUpTo(Route.WELCOME) { inclusive = true }
                        }
                    },
                    onSignUp = { nav.navigate(Route.SIGN_UP) },
                    onBack = { nav.popBackStack() },
                )
            }

            composable(Route.SIGN_UP) {
                SignUpScreen(
                    onSignedUp = { user ->
                        session.onSignedIn(user)
                        // Straight into onboarding: a brand-new account has no pet, and
                        // the personalised home is empty without one.
                        nav.navigate(Route.MEET_PET) {
                            popUpTo(Route.WELCOME) { inclusive = true }
                        }
                    },
                    onSignIn = { nav.navigate(Route.SIGN_IN) },
                    onBack = { nav.popBackStack() },
                )
            }

            composable(Route.MEET_PET) {
                MeetYourPetScreen(
                    onPicked = { type -> nav.navigate("${Route.PET_PROFILE}?type=${type.wire}") },
                    onSkip = {
                        nav.navigate(Route.HOME) { popUpTo(Route.MEET_PET) { inclusive = true } }
                    },
                )
            }

            composable(
                route = "${Route.PET_PROFILE}?petId={petId}&type={type}",
                arguments = listOf(
                    navArgument("petId") { type = NavType.StringType; nullable = true; defaultValue = null },
                    navArgument("type") { type = NavType.StringType; nullable = true; defaultValue = null },
                ),
            ) { entry ->
                val petId = entry.arguments?.getString("petId")
                PetProfileScreen(
                    existing = session.pets.firstOrNull { it.id == petId },
                    initialType = PetType.fromWire(entry.arguments?.getString("type")),
                    onSaved = {
                        // Re-reads /auth/me so the new pet drives the home screen
                        // immediately rather than after the next cold start.
                        session.refresh()
                        nav.navigate(Route.HOME) { popUpTo(Route.HOME) { inclusive = true } }
                    },
                    onDeleted = {
                        session.refresh()
                        nav.popBackStack()
                    },
                    onBack = { nav.popBackStack() },
                )
            }

            composable(Route.HOME) {
                val user = signedIn?.user ?: return@composable
                val activePetId by session.activePetId.collectAsState()
                HomeScreen(
                    pets = user.pets,
                    activePet = user.pets.firstOrNull { it.id == activePetId } ?: user.pets.firstOrNull(),
                    userFirstName = user.name.substringBefore(' '),
                    onSelectPet = session::selectPet,
                    onProduct = { id -> nav.navigate("${Route.PRODUCT}/$id") },
                    onSearch = { query -> nav.navigate("${Route.BROWSE}?q=$query") },
                    onBrowse = { category ->
                        nav.navigate("${Route.BROWSE}?category=${category.orEmpty()}")
                    },
                    onAddPet = { nav.navigate(Route.MEET_PET) },
                    onPassport = { id -> nav.navigate("${Route.PASSPORT}/$id") },
                )
            }

            composable(
                route = "${Route.BROWSE}?q={q}&pet={pet}&category={category}",
                arguments = listOf(
                    navArgument("q") { type = NavType.StringType; nullable = true; defaultValue = null },
                    navArgument("pet") { type = NavType.StringType; nullable = true; defaultValue = null },
                    navArgument("category") { type = NavType.StringType; nullable = true; defaultValue = null },
                ),
            ) { entry ->
                BrowseScreen(
                    initialQuery = entry.arguments?.getString("q"),
                    initialPetType = entry.arguments?.getString("pet"),
                    initialCategory = entry.arguments?.getString("category"),
                    onProduct = { id -> nav.navigate("${Route.PRODUCT}/$id") },
                )
            }

            composable("${Route.PRODUCT}/{id}") { entry ->
                ProductDetailScreen(
                    productId = entry.arguments?.getString("id").orEmpty(),
                    onBack = { nav.popBackStack() },
                    onViewCart = { nav.navigate(Route.CART) },
                )
            }

            composable(Route.CART) {
                CartScreen(
                    onCheckout = { nav.navigate(Route.CHECKOUT) },
                    onBrowse = { nav.navigate(Route.BROWSE) },
                    onProduct = { id -> nav.navigate("${Route.PRODUCT}/$id") },
                )
            }

            composable(Route.CHECKOUT) {
                CheckoutScreen(
                    onPlaced = { orderId ->
                        nav.navigate("${Route.PAYMENT}/$orderId") {
                            popUpTo(Route.CART) { inclusive = true }
                        }
                    },
                    onBack = { nav.popBackStack() },
                )
            }

            composable("${Route.PAYMENT}/{orderId}") { entry ->
                val orderId = entry.arguments?.getString("orderId").orEmpty()
                PaymentScreen(
                    orderId = orderId,
                    onPaid = {
                        nav.navigate("${Route.CONFIRMED}/$orderId") {
                            popUpTo("${Route.PAYMENT}/$orderId") { inclusive = true }
                        }
                    },
                    onBack = { nav.navigate("${Route.CONFIRMED}/$orderId") },
                )
            }

            composable("${Route.CONFIRMED}/{orderId}") { entry ->
                val orderId = entry.arguments?.getString("orderId").orEmpty()
                OrderConfirmedScreen(
                    orderId = orderId,
                    petName = session.activePet?.name,
                    onTrack = { nav.navigate("${Route.ORDER}/$orderId") },
                    onKeepShopping = {
                        nav.navigate(Route.HOME) { popUpTo(Route.HOME) { inclusive = true } }
                    },
                )
            }

            composable(Route.ORDERS) {
                OrdersScreen(
                    onOrder = { id -> nav.navigate("${Route.ORDER}/$id") },
                    onBrowse = { nav.navigate(Route.BROWSE) },
                )
            }

            composable("${Route.ORDER}/{orderId}") { entry ->
                OrderDetailScreen(
                    orderId = entry.arguments?.getString("orderId").orEmpty(),
                    onBack = { nav.popBackStack() },
                )
            }

            composable(Route.PROFILE) {
                val user = signedIn?.user ?: return@composable
                ProfileScreen(
                    user = user,
                    pets = user.pets,
                    onEditPet = { petId -> nav.navigate("${Route.PET_PROFILE}?petId=$petId") },
                    onAddPet = { nav.navigate(Route.MEET_PET) },
                    onServices = { nav.navigate(Route.SERVICES) },
                    onBookings = { nav.navigate(Route.BOOKINGS) },
                    onPassport = { nav.navigate(Route.PASSPORTS) },
                    onSignOut = {
                        session.signOut()
                        nav.navigate(Route.WELCOME) {
                            popUpTo(nav.graph.findStartDestination().id) { inclusive = true }
                        }
                    },
                )
            }

            composable(Route.SERVICES) {
                ServicesScreen(
                    onBack = { nav.popBackStack() },
                    onService = { id -> nav.navigate("${Route.BOOK_SERVICE}/$id") },
                    onMyBookings = { nav.navigate(Route.BOOKINGS) },
                )
            }

            composable("${Route.BOOK_SERVICE}/{serviceId}") { entry ->
                BookServiceScreen(
                    serviceId = entry.arguments?.getString("serviceId").orEmpty(),
                    pets = signedIn?.user?.pets.orEmpty(),
                    onBack = { nav.popBackStack() },
                    onAddPet = { nav.navigate(Route.MEET_PET) },
                    onBooked = {
                        nav.navigate(Route.BOOKINGS) {
                            popUpTo(Route.SERVICES)
                        }
                    },
                )
            }

            composable(Route.BOOKINGS) {
                BookingsScreen(
                    onBack = { nav.popBackStack() },
                    onServices = { nav.navigate(Route.SERVICES) { launchSingleTop = true } },
                )
            }

            composable(Route.PASSPORTS) {
                PassportListScreen(
                    onBack = { nav.popBackStack() },
                    onPet = { id -> nav.navigate("${Route.PASSPORT}/$id") },
                    onAddPet = { nav.navigate(Route.MEET_PET) },
                )
            }

            composable("${Route.PASSPORT}/{petId}") { entry ->
                PassportScreen(
                    petId = entry.arguments?.getString("petId").orEmpty(),
                    onBack = { nav.popBackStack() },
                )
            }
        }
    }
}

/**
 * Routes reachable without a session.
 *
 * Browsing and product detail are public because the catalog endpoints are public — the
 * same split the web middleware makes. Everything else needs a user, and the server
 * enforces that regardless of what this list says; this only decides what the app shows.
 */
private val PUBLIC_ROUTES = setOf(
    Route.WELCOME,
    Route.SIGN_IN,
    Route.SIGN_UP,
    Route.BROWSE,
    Route.PRODUCT,
    Route.CART,
)
