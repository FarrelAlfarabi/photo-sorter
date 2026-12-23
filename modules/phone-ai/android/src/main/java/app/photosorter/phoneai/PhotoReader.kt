package app.photosorter.phoneai

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ColorSpace
import android.graphics.ImageDecoder
import android.net.Uri
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import kotlin.math.max

private const val SMALL_WIDTH = 180
private const val SMALL_HEIGHT = 160

/** The small copy is made by halving from 8 times its size. Android's own shrink skips pixels when it goes further in one step. */
private const val FIRST_STEP = 8

/** Two or three photos of this many pixels fit in the memory together. Bigger ones are opened one at a time. */
private const val MANY_PIXELS = 16_000_000L

/** Opens photos in the few sizes the app needs, turned the right way up. */
class PhotoReader(private val resolver: ContentResolver) {
  private val bigOne = Any()

  /** The whole photo squeezed into a square. The model was trained on squeezed photos. Opened at twice the size and halved, so that no pixel is skipped. */
  fun square(uri: Uri, side: Int): Bitmap {
    val big = decode(uri) { decoder, _ -> decoder.setTargetSize(2 * side, 2 * side) }
    return shrink(big, side, side)
  }

  /** The whole photo, with its long side at `side`. */
  fun fitted(uri: Uri, side: Int): Bitmap = decode(uri) { decoder, info ->
    val scale = side.toFloat() / max(info.size.width, info.size.height)
    decoder.setTargetSize((info.size.width * scale).toInt().coerceIn(1, side), (info.size.height * scale).toInt().coerceIn(1, side))
  }

  /**
   * The photo as 180 by 160 pixels of 4 bytes, for the blur and duplicate checks. The limits of those checks were set on
   * copies that went through a JPEG file once, so this one does too.
   */
  fun smallCopy(uri: Uri): ByteArray {
    var photo = openForSmallCopy(uri)
    var step = FIRST_STEP
    while (step >= 1) {
      photo = shrink(photo, SMALL_WIDTH * step, SMALL_HEIGHT * step)
      step /= 2
    }
    val file = ByteArrayOutputStream()
    photo.compress(Bitmap.CompressFormat.JPEG, 90, file)
    photo.recycle()
    val copy = BitmapFactory.decodeByteArray(file.toByteArray(), 0, file.size())
    val pixels = ByteBuffer.allocate(copy.byteCount)
    copy.copyPixelsToBuffer(pixels)
    copy.recycle()
    return pixels.array()
  }

  private fun openForSmallCopy(uri: Uri): Bitmap {
    var pixels = 0L
    val options = { decoder: ImageDecoder, info: ImageDecoder.ImageInfo ->
      val every = if (info.mimeType == "image/jpeg") sampleSize(info.size.width, info.size.height) else 1
      pixels = info.size.width.toLong() * info.size.height / (every * every)
      decoder.setTargetSampleSize(every)
      decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB))
      if (pixels > MANY_PIXELS) throw TooBigForNow()
    }
    return try {
      decode(uri, options)
    } catch (e: TooBigForNow) {
      synchronized(bigOne) {
        decode(uri) { decoder, _ ->
          decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB))
        }
      }
    }
  }

  private class TooBigForNow : RuntimeException()

  /** JPEG files can be opened at a half, a quarter or an eighth with every pixel counted, which is much quicker. Never smaller than the first step. */
  private fun sampleSize(width: Int, height: Int): Int {
    var every = 1
    while (every < 8 && width / (2 * every) >= SMALL_WIDTH * FIRST_STEP && height / (2 * every) >= SMALL_HEIGHT * FIRST_STEP) every *= 2
    return every
  }

  private fun shrink(photo: Bitmap, width: Int, height: Int): Bitmap {
    val small = Bitmap.createScaledBitmap(photo, width, height, true)
    if (small !== photo) photo.recycle() // Android gives the same picture back when it has that size already.
    return small
  }

  private fun decode(uri: Uri, options: (ImageDecoder, ImageDecoder.ImageInfo) -> Unit): Bitmap =
    ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver, uri)) { decoder, info, _ ->
      decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
      options(decoder, info)
    }
}
