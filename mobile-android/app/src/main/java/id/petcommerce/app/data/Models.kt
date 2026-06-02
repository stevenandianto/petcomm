package id.petcommerce.app.data

// Mirrors the backend JSON models / PRD schema.
data class Product(
    val id: String,
    val brand: String,
    val name: String,
    val description: String,
    val price: Long,
    val stock: Int,
    val weightGrams: Int,
    val category: String,
    val petCategory: String,
    val rating: Double,
    val reviewCount: Int,
)

data class Pet(
    val id: String,
    val name: String,
    val petType: String,
    val breed: String? = null,
    val ageYears: Int? = null,
    val photoUrl: String? = null,
)

enum class OrderStatus { waiting_for_payment, paid, shipped, completed }

data class OrderItem(val productId: String, val quantity: Int, val priceAtPurchase: Long)

data class Order(
    val id: String,
    val totalAmount: Long,
    val status: OrderStatus,
    val courier: String? = null,
    val trackingNumber: String? = null,
    val items: List<OrderItem> = emptyList(),
)

fun formatIdr(n: Long): String = "Rp" + "%,d".format(n).replace(',', '.')
