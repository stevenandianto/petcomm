package id.petcommerce.app.util

import android.content.Context
import android.net.Uri
import java.io.File
import java.io.IOException

/**
 * Copies a picked image into app cache so it can be uploaded as a file.
 *
 * The photo picker hands back a `content://` URI, which OkHttp cannot read directly —
 * it needs a stream from the ContentResolver. Copying once into cache keeps the upload
 * path simple and means a slow upload cannot be broken by the source being revoked
 * mid-flight.
 *
 * Returns null when the URI cannot be read at all, which happens if the permission
 * grant has already lapsed.
 */
fun Context.copyToCache(uri: Uri, maxBytes: Long): PickedImage? {
    val mime = contentResolver.getType(uri) ?: "application/octet-stream"
    val target = File(cacheDir, "upload_${System.currentTimeMillis()}")

    return try {
        var copied = 0L
        contentResolver.openInputStream(uri)?.use { input ->
            target.outputStream().use { output ->
                val buffer = ByteArray(16 * 1024)
                while (true) {
                    val read = input.read(buffer)
                    if (read <= 0) break
                    copied += read
                    // Stop early rather than copy a 90 MB photo into cache just to have
                    // the server reject it. The server enforces its own limit too; this
                    // only avoids the wasted write and upload.
                    if (copied > maxBytes) {
                        target.delete()
                        return PickedImage(file = null, mimeType = mime, tooLarge = true)
                    }
                    output.write(buffer, 0, read)
                }
            }
        } ?: return null
        PickedImage(file = target, mimeType = mime, tooLarge = false)
    } catch (_: IOException) {
        target.delete()
        null
    }
}

data class PickedImage(
    val file: File?,
    val mimeType: String,
    val tooLarge: Boolean,
)

/** Matches the server's PhotoStore limit so the client message agrees with the server's. */
const val MAX_PHOTO_BYTES: Long = 5L * 1024 * 1024
