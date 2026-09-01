package id.petcommerce.app.data

import android.content.Context
import android.content.SharedPreferences

/**
 * Holds the bearer token issued by the API.
 *
 * The backend returns the JWT two ways: an httpOnly cookie for browsers and an
 * `X-Auth-Token` response header for native clients. This app uses the header and
 * installs no CookieJar, so there is exactly one place a token can come from.
 *
 * "Keep me signed in" is honoured the way the web client honours it. Unchecked keeps
 * the token in memory only, so it dies with the process — mirroring the session cookie
 * the browser gets. Checked writes it to preferences. Either way the JWT carries its
 * own 7-day expiry, so this can shorten the window but never extend it.
 *
 * Not encrypted. On a non-rooted device app-private preferences are unreadable by other
 * apps, and `allowBackup="false"` in the manifest keeps the file out of cloud backups.
 * Moving to EncryptedSharedPreferences or the Keystore would add defence against an
 * attacker with physical root access, which is a different threat model from the one
 * this MVP is defending.
 */
class TokenStore(context: Context) {

    private val prefs: SharedPreferences =
        context.getSharedPreferences("pc_auth", Context.MODE_PRIVATE)

    @Volatile
    private var cached: String? = prefs.getString(KEY_TOKEN, null)

    /**
     * Whether this session's token belongs on disk. A token found in preferences at
     * startup got there because the user asked for it, so the choice survives a
     * restart. Read by the auth interceptor when the server hands back a refreshed
     * token mid-session, so a refresh cannot silently promote a session-only login
     * into a persisted one.
     */
    @Volatile
    var persistedByChoice: Boolean = cached != null
        private set

    val token: String? get() = cached

    /** True when there is a token to try; not a claim that it is still valid. */
    val hasToken: Boolean get() = !cached.isNullOrBlank()

    /**
     * Records the "keep me signed in" choice before the token exists.
     *
     * Sign-in knows the choice at the moment it sends the request, but the token only
     * arrives on the response, where the interceptor harvests it. This carries the
     * decision across that gap so a session-only login is never written to disk.
     */
    fun setPersistPreference(persist: Boolean) {
        persistedByChoice = persist
    }

    fun save(token: String, persist: Boolean) {
        cached = token
        persistedByChoice = persist
        if (persist) {
            prefs.edit().putString(KEY_TOKEN, token).apply()
        } else {
            // An earlier "keep me signed in" session may have left one on disk.
            prefs.edit().remove(KEY_TOKEN).apply()
        }
    }

    fun clear() {
        cached = null
        persistedByChoice = false
        prefs.edit().remove(KEY_TOKEN).apply()
    }

    private companion object {
        const val KEY_TOKEN = "token"
    }
}
