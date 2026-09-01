package id.petcommerce.app.network

import id.petcommerce.app.BuildConfig

/**
 * Resolves server-relative paths against the API host.
 *
 * Pet photos are stored as `/uploads/<uuid>.jpg` and served by `r.Static` from the
 * host **root**, not from under `/api/v1`. Handing that path straight to an image
 * loader would resolve it against nothing, and concatenating it onto the API base URL
 * would produce `/api/v1/uploads/...`, which 404s. Both were silent-broken-image bugs
 * waiting to happen, so the resolution lives in one place.
 */
object ApiUrls {

    /** Scheme + authority of the API, e.g. `http://10.0.2.2:8080`. */
    val origin: String = run {
        val base = BuildConfig.API_BASE_URL
        val schemeEnd = base.indexOf("://")
        if (schemeEnd < 0) return@run base.trimEnd('/')
        val authorityEnd = base.indexOf('/', startIndex = schemeEnd + 3)
        if (authorityEnd < 0) base.trimEnd('/') else base.substring(0, authorityEnd)
    }

    /**
     * Absolute URL for a value that came from the API, or null when there is nothing
     * to show. Already-absolute URLs pass through, so moving uploads to a CDN later
     * needs no client change.
     */
    fun absolute(path: String?): String? {
        val trimmed = path?.trim().orEmpty()
        if (trimmed.isEmpty()) return null
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed
        return origin + if (trimmed.startsWith("/")) trimmed else "/$trimmed"
    }
}
