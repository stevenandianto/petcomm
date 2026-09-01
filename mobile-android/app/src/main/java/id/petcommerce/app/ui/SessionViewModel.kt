package id.petcommerce.app.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import id.petcommerce.app.data.CartStore
import id.petcommerce.app.data.Pet
import id.petcommerce.app.data.PetCommerceRepository
import id.petcommerce.app.data.User
import id.petcommerce.app.network.ApiException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * Who is signed in.
 *
 * Three states rather than two, matching the web client: folding [Loading] into
 * [Anonymous] is what makes an app flash a signed-out UI on every cold start before
 * the session resolves.
 */
sealed interface SessionState {
    data object Loading : SessionState
    data class SignedIn(val user: User) : SessionState
    data object Anonymous : SessionState
}

class SessionViewModel(
    private val repository: PetCommerceRepository,
    private val cartStore: CartStore,
) : ViewModel() {

    private val _state = MutableStateFlow<SessionState>(SessionState.Loading)
    val state: StateFlow<SessionState> = _state.asStateFlow()

    val cartLines = cartStore.lines

    /** The pet the home screen is currently personalising for (FR-1.3). */
    private val _activePetId = MutableStateFlow<String?>(null)
    val activePetId: StateFlow<String?> = _activePetId.asStateFlow()

    init {
        restore()
    }

    val pets: List<Pet>
        get() = (_state.value as? SessionState.SignedIn)?.user?.pets ?: emptyList()

    val activePet: Pet?
        get() = pets.firstOrNull { it.id == _activePetId.value } ?: pets.firstOrNull()

    /**
     * Resolves a stored token into a user on launch.
     *
     * Skipped entirely when there is no token, so a first-run user goes straight to the
     * welcome screen instead of waiting on a request that is certain to 401.
     */
    private fun restore() {
        if (!repository.hasSession) {
            _state.value = SessionState.Anonymous
            cartStore.onSession(null)
            return
        }
        viewModelScope.launch { refresh() }
    }

    /** Re-reads the current user, e.g. after adding a pet. Safe to call when signed out. */
    fun refresh() {
        viewModelScope.launch {
            try {
                val user = repository.me()
                adopt(user)
            } catch (e: ApiException) {
                // Unauthorized already cleared the token in the repository. Anything
                // else — offline, 500 — is not proof the session is gone, but there is
                // no user object to show either, so the UI treats it as signed out and
                // a retry re-resolves it.
                _state.value = SessionState.Anonymous
                cartStore.onSession(null)
            }
        }
    }

    fun onSignedIn(user: User) = adopt(user)

    private fun adopt(user: User) {
        _state.value = SessionState.SignedIn(user)
        // Reconciles cart ownership: another user's cart is dropped, an anonymous one
        // is claimed.
        cartStore.onSession(user.id)
        if (_activePetId.value == null || user.pets.none { it.id == _activePetId.value }) {
            _activePetId.value = user.pets.firstOrNull()?.id
        }
    }

    fun selectPet(petId: String) {
        _activePetId.value = petId
    }

    fun signOut() {
        viewModelScope.launch {
            repository.signOut()
            _state.value = SessionState.Anonymous
            _activePetId.value = null
            // The cart survives sign-out as an anonymous cart; clearing it would punish
            // someone who signed out to switch accounts mid-shop.
            cartStore.onSession(null)
        }
    }
}
