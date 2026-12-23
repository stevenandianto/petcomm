package id.petcommerce.app.data

import com.squareup.moshi.Moshi
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Decoding tests against payloads shaped exactly like the Go backend's.
 *
 * These cover the two failures the previous client had, both of which would have emptied
 * the orders screen rather than showing an error:
 *
 *  1. `cancelled` was missing from the status enum, and Moshi throws on an unknown value.
 *  2. `items` is tagged `omitempty` server-side, so the key is absent for an order with no
 *     items — a non-null `List` with no default fails with `keyNotFound`.
 */
class WireDecodingTest {

    private val moshi = Moshi.Builder().add(OrderStatusAdapter).build()
    private val orderAdapter = moshi.adapter(OrderEnvelope::class.java)

    @Test
    fun `decodes a cancelled order`() {
        val json = """
            {"order":{
              "id":"2f1c0f7e-0000-4000-8000-000000000001",
              "userId":"2f1c0f7e-0000-4000-8000-000000000002",
              "totalAmount":321000,"shippingCost":18000,"courier":"JNE REG",
              "recipientName":"Andini","phone":"+628110000000",
              "addressLine":"Jl. Kemang 1","city":"Jakarta","postalCode":"12730",
              "trackingNumber":"","status":"cancelled",
              "items":[{"id":"a","orderId":"b","productId":"c","quantity":2,"priceAtPurchase":156000}],
              "createdAt":"2026-08-20T10:00:00Z",
              "cancelledAt":"2026-08-20T11:00:00Z"
            }}
        """.trimIndent()

        val order = orderAdapter.fromJson(json)!!.order

        assertEquals(OrderStatus.Cancelled, order.status)
        assertEquals(1, order.items.size)
        // Terminal, so it must not appear under the Active tab.
        assertTrue(!order.isActive)
        assertEquals(303_000L, order.productsTotal)
    }

    @Test
    fun `decodes an order whose items key is absent`() {
        val json = """
            {"order":{
              "id":"2f1c0f7e-0000-4000-8000-000000000003",
              "userId":"2f1c0f7e-0000-4000-8000-000000000004",
              "totalAmount":18000,"shippingCost":18000,"courier":"GoSend",
              "recipientName":"Andini","phone":"+628110000000",
              "addressLine":"Jl. Kemang 1","city":"Jakarta","postalCode":"",
              "trackingNumber":"","status":"waiting_for_payment",
              "createdAt":"2026-08-20T10:00:00Z"
            }}
        """.trimIndent()

        val order = orderAdapter.fromJson(json)!!.order

        assertTrue(order.items.isEmpty())
        assertEquals(OrderStatus.WaitingForPayment, order.status)
        assertTrue(order.isActive)
        // Absent timestamps stay null rather than becoming an epoch instant, so the
        // timeline can tell "not yet" from "at time zero".
        assertNull(order.paidAt)
        assertNull(order.shippedAt.asInstant())
    }

    @Test
    fun `an unrecognised status falls back instead of throwing`() {
        val json = """
            {"order":{
              "id":"2f1c0f7e-0000-4000-8000-000000000005","userId":"x",
              "totalAmount":1000,"status":"refunded",
              "recipientName":"A","phone":"1","addressLine":"B","city":"Jakarta"
            }}
        """.trimIndent()

        val order = orderAdapter.fromJson(json)!!.order

        // A status added server-side must not break the whole list. Unknown is treated
        // as still-in-flight, because a refund is not a completed delivery.
        assertEquals(OrderStatus.Unknown, order.status)
        assertTrue(order.isActive)
    }

    @Test
    fun `shipping quotes carry the unserviceable-city explanation`() {
        val adapter = moshi.adapter(QuotesEnvelope::class.java)
        val json = """{"quotes":[],"error":"we don't ship to that city yet","cities":["Bandung","Jakarta"]}"""

        val envelope = adapter.fromJson(json)!!

        // A 200 with an empty list is the success shape, not an error to swallow.
        assertTrue(envelope.quotes.isEmpty())
        assertEquals("we don't ship to that city yet", envelope.error)
        assertEquals(2, envelope.cities.size)
    }

    @Test
    fun `rupiah formatting is locale independent`() {
        // The old implementation used the default locale's grouping separator, so this
        // rendered as "Rp1 234 567" on a device set to French.
        assertEquals("Rp1.234.567", formatIdr(1_234_567))
        assertEquals("Rp0", formatIdr(0))
        assertEquals("Rp156.000", formatIdr(156_000))
    }

    @Test
    fun `a pickup checkout names the booking and leaves shipping out`() {
        val json = moshi.adapter(CheckoutRequest::class.java).toJson(
            CheckoutRequest(items = listOf(CheckoutItem("p1", 1)), pickupBookingId = "b1"),
        )
        assertTrue(json.contains("\"pickupBookingId\":\"b1\""))
        assertTrue(!json.contains("courier") && !json.contains("address"))
    }

    @Test
    fun `bookings carry the orders collected at the visit`() {
        val adapter = moshi.adapter(BookingsEnvelope::class.java)
        val envelope = adapter.fromJson(
            """
            {"bookings":[{"id":"b1","startsAt":"2026-12-15T03:00:00Z","price":1,"status":"confirmed",
            "pickupOrders":[{"id":"o1","totalAmount":50000,"status":"paid","pickupBookingId":"b1",
            "items":[{"productId":"p1","quantity":2,"priceAtPurchase":25000,"productName":"Pasir"}]}]}]}
            """.trimIndent(),
        )!!
        val order = envelope.bookings.single().pickupOrders.single()
        assertEquals("b1", order.pickupBookingId)
        assertEquals("Pasir", order.items.single().productName)
    }
}
