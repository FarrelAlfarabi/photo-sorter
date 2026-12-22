package app.photosorter.phoneai

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.graphics.Matrix
import android.graphics.Rect
import android.media.ExifInterface
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.nio.FloatBuffer
import java.nio.LongBuffer
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

private const val SIDE = 224
private val MEAN = floatArrayOf(0.48145466f, 0.4578275f, 0.40821073f)
private val STD = floatArrayOf(0.26862954f, 0.26130258f, 0.27577711f)

/** Runs the small picture model on the phone. Photos are opened, read and dropped here; nothing is sent anywhere. */
class PhoneAiModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private var imageModel: OrtSession? = null
  private var textModel: OrtSession? = null

  override fun definition() = ModuleDefinition {
    Name("PhoneAi")

    Constant("phone") { "${Build.MANUFACTURER} ${Build.MODEL}, Android ${Build.VERSION.RELEASE}" }

    AsyncFunction("load") {
      if (imageModel == null) imageModel = open("image.onnx")
      if (textModel == null) textModel = open("text.onnx")
    }

    AsyncFunction("imageVector") { uri: String ->
      val session = imageModel ?: throw IllegalStateException("Call load first")
      val square = loadSquare(Uri.parse(uri))
      val input = try {
        toModelInput(square)
      } finally {
        square.recycle()
      }
      val env = OrtEnvironment.getEnvironment()
      OnnxTensor.createTensor(env, FloatBuffer.wrap(input), longArrayOf(1, 3, SIDE.toLong(), SIDE.toLong())).use { run(session, "pixel_values", it) }
    }

    AsyncFunction("textVector") { ids: List<Int> ->
      val session = textModel ?: throw IllegalStateException("Call load first")
      val data = LongArray(ids.size) { ids[it].toLong() }
      val env = OrtEnvironment.getEnvironment()
      OnnxTensor.createTensor(env, LongBuffer.wrap(data), longArrayOf(1, ids.size.toLong())).use { run(session, "input_ids", it) }
    }

    AsyncFunction("battery") { readBattery() }

    OnDestroy {
      imageModel?.close()
      textModel?.close()
      imageModel = null
      textModel = null
    }
  }

  private fun open(name: String): OrtSession {
    val bytes = context.assets.open("phone-ai/$name").use { it.readBytes() }
    val options = OrtSession.SessionOptions().apply {
      // More threads than fast cores makes phones slower and hotter.
      setIntraOpNumThreads(min(4, max(1, Runtime.getRuntime().availableProcessors() / 2)))
    }
    val env = OrtEnvironment.getEnvironment()
    env.setTelemetry(false) // The library can report usage to its maker. This app sends nothing.
    return options.use { env.createSession(bytes, it) }
  }

  private fun run(session: OrtSession, inputName: String, tensor: OnnxTensor): List<Float> =
    session.run(mapOf(inputName to tensor)).use { result ->
      @Suppress("UNCHECKED_CAST")
      (result[0].value as Array<FloatArray>)[0].toList()
    }

  /** The middle square of the photo, 224 by 224, turned the right way up. */
  private fun loadSquare(uri: Uri): Bitmap {
    if (Build.VERSION.SDK_INT >= 28) {
      val source = ImageDecoder.createSource(context.contentResolver, uri)
      return ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
        val (w, h) = coverSize(info.size.width, info.size.height)
        val left = (w - SIDE) / 2
        val top = (h - SIDE) / 2
        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        decoder.setTargetSize(w, h)
        decoder.crop = Rect(left, top, left + SIDE, top + SIDE)
      }
    }
    return loadSquareOldPhones(uri)
  }

  private fun loadSquareOldPhones(uri: Uri): Bitmap {
    fun stream() = context.contentResolver.openInputStream(uri) ?: throw IllegalArgumentException("Cannot open photo")
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    stream().use { BitmapFactory.decodeStream(it, null, bounds) }
    val options = BitmapFactory.Options().apply {
      inSampleSize = max(1, Integer.highestOneBit(max(1, min(bounds.outWidth, bounds.outHeight) / SIDE)))
    }
    val rough = stream().use { BitmapFactory.decodeStream(it, null, options) } ?: throw IllegalArgumentException("Cannot read photo")
    val (w, h) = coverSize(rough.width, rough.height)
    val scaled = Bitmap.createScaledBitmap(rough, w, h, true)
    val degrees = stream().use {
      when (ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
        ExifInterface.ORIENTATION_ROTATE_90 -> 90f
        ExifInterface.ORIENTATION_ROTATE_180 -> 180f
        ExifInterface.ORIENTATION_ROTATE_270 -> 270f
        else -> 0f
      }
    }
    return Bitmap.createBitmap(scaled, (w - SIDE) / 2, (h - SIDE) / 2, SIDE, SIDE, Matrix().apply { postRotate(degrees) }, true)
  }

  /** Smallest size that covers the square without stretching. */
  private fun coverSize(width: Int, height: Int): Pair<Int, Int> {
    val scale = SIDE.toFloat() / min(width, height)
    return max(SIDE, (width * scale).roundToInt()) to max(SIDE, (height * scale).roundToInt())
  }

  private fun toModelInput(square: Bitmap): FloatArray {
    val pixels = IntArray(SIDE * SIDE)
    square.getPixels(pixels, 0, SIDE, 0, 0, SIDE, SIDE)
    val out = FloatArray(3 * SIDE * SIDE)
    val plane = SIDE * SIDE
    for (i in pixels.indices) {
      val p = pixels[i]
      out[i] = (((p shr 16) and 255) / 255f - MEAN[0]) / STD[0]
      out[plane + i] = (((p shr 8) and 255) / 255f - MEAN[1]) / STD[1]
      out[2 * plane + i] = ((p and 255) / 255f - MEAN[2]) / STD[2]
    }
    return out
  }

  private fun readBattery(): Map<String, Any?> {
    val manager = context.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
    val left = manager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER)
    val plugged = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
    return mapOf(
      "percent" to manager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY),
      "microAmpHours" to (if (left > 0) left else null),
      "charging" to (plugged != 0),
    )
  }
}
