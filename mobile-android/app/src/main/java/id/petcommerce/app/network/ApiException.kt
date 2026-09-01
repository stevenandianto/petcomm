package id.petcommerce.app.network

import java.io.IOException

/**
 * Typed failures, so screens can react to *which* thing went wrong rather than showing
 * one generic message. The distinctions here are the ones the backend actually makes:
 * 409 on checkout means someone else took the stock, 502 means shipping could not be
 * priced, and 503 means this deployment has no payment gateway configured — three very
 * different things to tell a user.
 */
sealed class ApiException(message: String, cause: Throwable? = null) : Exception(message, cause) {

    /** 401 — no token, expired token, or wrong credentials. */
    class Unauthorized(message: String = "Please sign in again.") : ApiException(message)

    /** 403 — authenticated but not permitted (admin-only routes). */
    class Forbidden(message: String = "You don't have access to that.") : ApiException(message)

    /** 404 — also returned for someone else's resource, on purpose, server-side. */
    class NotFound(message: String = "That's not available any more.") : ApiException(message)

    /** 400 / 422 — the request was rejected; [message] is the server's explanation. */
    class Invalid(message: String) : ApiException(message)

    /** 409 on register: the email is taken. */
    class EmailTaken(message: String = "That email is already registered.") : ApiException(message)

    /**
     * 409 on checkout: stock ran out between viewing the cart and paying. Carries the
     * product and remaining quantity so the cart can be reconciled precisely.
     */
    class OutOfStock(
        val product: String?,
        val available: Int?,
        message: String,
    ) : ApiException(message)

    /** 409 elsewhere — a state transition that no longer applies. */
    class Conflict(message: String) : ApiException(message)

    /** 429 — the login/register rate limiter. */
    class RateLimited(message: String = "Too many attempts. Try again in a few minutes.") :
        ApiException(message)

    /** 502 — shipping could not be priced for this destination and courier. */
    class ShippingUnavailable(message: String) : ApiException(message)

    /** 503 — the feature is not configured on this deployment (payments, uploads). */
    class Unavailable(message: String) : ApiException(message)

    /** 5xx. */
    class Server(message: String = "Something went wrong on our side.") : ApiException(message)

    /** No response at all: airplane mode, wrong host, backend not running. */
    class Offline(cause: IOException) :
        ApiException("Can't reach PetCommerce. Check your connection.", cause)

    /** A 2xx response whose body could not be decoded. */
    class Unreadable(cause: Throwable) :
        ApiException("The server sent something unexpected.", cause)
}
