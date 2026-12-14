package id.petcommerce.app.data

import com.squareup.moshi.Moshi
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDate

class PassportTest {

    @Test
    fun `decodes a passport shaped like the backend's`() {
        val json = """
            {"pet":{"id":"p1","userId":"u1","name":"Mochi","petType":"cat","breed":"",
                    "ageYears":2,"photoUrl":"","weightKg":4.25,"allergies":"ayam"},
             "records":[{"id":"r1","petId":"p1","kind":"vaccine","name":"Tricat",
                         "givenOn":"2026-01-10","nextDueOn":"2027-01-10","note":"",
                         "createdAt":"2026-01-10T03:00:00Z"}]}
        """.trimIndent()

        val passport = Moshi.Builder().build().adapter(PassportEnvelope::class.java).fromJson(json)!!

        assertEquals(4.25, passport.pet.weightKg, 0.0)
        assertEquals("Vaksin", passport.records.single().kindLabel)
    }

    @Test
    fun `grades a next dose as overdue, soon or ok`() {
        val today = LocalDate.of(2026, 12, 14)
        assertNull(dueState("", today))
        assertNull(dueState("bukan tanggal", today))
        assertEquals(DueState.Overdue, dueState("2026-12-13", today))
        assertEquals(DueState.Soon, dueState("2026-12-14", today))
        assertEquals(DueState.Soon, dueState("2026-12-28", today))
        assertEquals(DueState.Ok, dueState("2026-12-29", today))
    }

    @Test
    fun `a paid booking is neither payable nor cancellable in the app`() {
        val future = java.time.Instant.now().plusSeconds(86_400).toString()
        val unpaid = Booking(id = "b1", startsAt = future, price = 85_000, status = "confirmed")
        val paid = unpaid.copy(paidAt = "2026-12-14T04:00:00Z")

        org.junit.Assert.assertTrue(unpaid.canPay)
        org.junit.Assert.assertFalse(paid.canPay)
        org.junit.Assert.assertFalse(paid.canCancel)
    }
}
