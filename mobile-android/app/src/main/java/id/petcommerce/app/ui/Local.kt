package id.petcommerce.app.ui

import androidx.compose.runtime.staticCompositionLocalOf
import id.petcommerce.app.AppContainer

/**
 * The dependency container, reachable from any composable.
 *
 * `staticCompositionLocalOf` rather than `compositionLocalOf`: the container is created
 * once in `Application.onCreate` and never replaced, so Compose does not need to track
 * reads of it for recomposition.
 *
 * No default. A missing provider is a wiring mistake that should fail immediately at
 * the first read, not fall back to a second container with its own token store — two
 * token stores would mean signing in on one screen and staying anonymous on the next.
 */
val LocalAppContainer = staticCompositionLocalOf<AppContainer> {
    error("LocalAppContainer was read outside of PetCommerceApp; no container provided")
}
