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
import android.media.ExifInterface
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.nio.FloatBuffer
import java.nio.LongBuffer
import java.nio.channels.FileChannel
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min

private const val SIDE = 224

/** Photos are opened at twice that size and then halved, so that no pixel is skipped. */
private const val OPEN_SIDE = 2 * SIDE

/** The person finder looks at the whole photo, fitted into a square of this size. */
private const val PEOPLE_SIDE = 416
private const val PADDING = 114f
private const val PERSON = 5 // Each row: x, y, width, height, "is there anything", then one score per kind. Person is first.
private const val LOW_SCORE = 0.2f

/** Runs the picture model on the phone. Photos are opened, read and dropped here; nothing is sent anywhere. */
class PhoneAiModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private var imageModel: OrtSession? = null
  private var textModel: OrtSession? = null
  private var peopleModel: OrtSession? = null
  private lateinit var askTrash: AppContextActivityResultLauncher<ArrayList<String>, Boolean>

  override fun definition() = ModuleDefinition {
    Name("PhoneAi")

    Constant("phone") { "${Build.MANUFACTURER} ${Build.MODEL}, Android ${Build.VERSION.RELEASE}" }

    AsyncFunction("load") {
      if (imageModel == null) imageModel = open("image.onnx")
    }

    AsyncFunction("imageVector") { uri: String ->
      val session = imageModel ?: throw IllegalStateException("Call load first")
      // Words come before photos. Letting go of the word model keeps 110 MB free while photos are read.
      textModel?.close()
      textModel = null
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
      val session = textModel ?: open("text.onnx").also { textModel = it }
      val data = LongArray(ids.size) { ids[it].toLong() }
      val env = OrtEnvironment.getEnvironment()
      OnnxTensor.createTensor(env, LongBuffer.wrap(data), longArrayOf(1, ids.size.toLong())).use { run(session, "input_ids", it) }
    }

    // Every possible person as [score, share of the photo]. The app decides what counts (src/phoneAi/people.ts).
    AsyncFunction("personBoxes") { uri: String ->
      val session = peopleModel ?: open("people.onnx").also { peopleModel = it }
      val photo = loadWhole(Uri.parse(uri))
      val width = photo.width
      val height = photo.height
      val input = try {
        toPeopleInput(photo)
      } finally {
        photo.recycle()
      }
      val side = PEOPLE_SIDE.toLong()
      OnnxTensor.createTensor(OrtEnvironment.getEnvironment(), FloatBuffer.wrap(input), longArrayOf(1, 3, side, side)).use { tensor ->
        session.run(mapOf("images" to tensor)).use { result ->
          @Suppress("UNCHECKED_CAST")
          findPeople((result[0].value as Array<Array<FloatArray>>)[0], width, height)
        }
      }
    }

    // Progress for the user, and leave to keep working while another app is on screen.
    Function("workStarted") { title: String -> WorkService.start(context, title); Unit }
    Function("workProgress") { text: String, done: Int, total: Int -> WorkService.update(context, text, done, total); Unit }
    Function("workFinished") { title: String, text: String -> WorkService.finish(context, title, text); Unit }

    AsyncFunction("battery") { readBattery() }

    Constant("hasTrash") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.R }

    RegisterActivityContracts {
      askTrash = registerForActivityResult(TrashContract(this@PhoneAiModule))
    }

    AsyncFunction("trash") Coroutine { ids: List<String> -> askTrash.launch(ArrayList(ids)) }

    OnDestroy {
      imageModel?.close()
      textModel?.close()
      peopleModel?.close()
      imageModel = null
      textModel = null
      peopleModel = null
    }
  }

  private fun open(name: String): OrtSession {
    // Mapped, not read: the whole file as one array would not fit in the memory Android gives an app.
    val model = context.assets.openFd("phone-ai/$name").use { file ->
      file.createInputStream().use { it.channel.map(FileChannel.MapMode.READ_ONLY, file.startOffset, file.declaredLength) }
    }
    val options = OrtSession.SessionOptions().apply {
      // More threads than fast cores makes phones slower and hotter.
      setIntraOpNumThreads(min(4, max(1, Runtime.getRuntime().availableProcessors() / 2)))
    }
    val env = OrtEnvironment.getEnvironment()
    env.setTelemetry(false) // The library can report usage to its maker. This app sends nothing.
    return options.use { env.createSession(model, it) }
  }

  private fun run(session: OrtSession, inputName: String, tensor: OnnxTensor): List<Float> =
    session.run(mapOf(inputName to tensor), setOf("pooler_output")).use { result ->
      @Suppress("UNCHECKED_CAST")
      (result[0].value as Array<FloatArray>)[0].toList()
    }

  /** The whole photo squeezed into 224 by 224, turned the right way up. The model was trained on squeezed photos. */
  private fun loadSquare(uri: Uri): Bitmap {
    val big = if (Build.VERSION.SDK_INT >= 28) {
      ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, uri)) { decoder, _, _ ->
        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        decoder.setTargetSize(OPEN_SIDE, OPEN_SIDE)
      }
    } else {
      Bitmap.createScaledBitmap(loadRough(uri, OPEN_SIDE), OPEN_SIDE, OPEN_SIDE, true)
    }
    return Bitmap.createScaledBitmap(big, SIDE, SIDE, true).also { big.recycle() }
  }

  /** The whole photo, turned the right way up, with its long side at PEOPLE_SIDE. */
  private fun loadWhole(uri: Uri): Bitmap {
    if (Build.VERSION.SDK_INT >= 28) {
      return ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, uri)) { decoder, info, _ ->
        val (w, h) = fitSize(info.size.width, info.size.height)
        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        decoder.setTargetSize(w, h)
      }
    }
    val rough = loadRough(uri, PEOPLE_SIDE)
    val (w, h) = fitSize(rough.width, rough.height)
    return Bitmap.createScaledBitmap(rough, w, h, true)
  }

  /** For Android 8 and older: a photo turned the right way up, shrunk while reading but no smaller than `side`. */
  private fun loadRough(uri: Uri, side: Int): Bitmap {
    fun stream() = context.contentResolver.openInputStream(uri) ?: throw IllegalArgumentException("Cannot open photo")
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    stream().use { BitmapFactory.decodeStream(it, null, bounds) }
    val options = BitmapFactory.Options().apply {
      inSampleSize = max(1, Integer.highestOneBit(max(1, min(bounds.outWidth, bounds.outHeight) / side)))
    }
    val rough = stream().use { BitmapFactory.decodeStream(it, null, options) } ?: throw IllegalArgumentException("Cannot read photo")
    val degrees = stream().use {
      when (ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
        ExifInterface.ORIENTATION_ROTATE_90 -> 90f
        ExifInterface.ORIENTATION_ROTATE_180 -> 180f
        ExifInterface.ORIENTATION_ROTATE_270 -> 270f
        else -> 0f
      }
    }
    if (degrees == 0f) return rough
    return Bitmap.createBitmap(rough, 0, 0, rough.width, rough.height, Matrix().apply { postRotate(degrees) }, true)
  }

  private fun fitSize(width: Int, height: Int): Pair<Int, Int> {
    val scale = PEOPLE_SIDE.toFloat() / max(width, height)
    return (width * scale).toInt().coerceIn(1, PEOPLE_SIDE) to (height * scale).toInt().coerceIn(1, PEOPLE_SIDE)
  }

  /** Blue, green, red planes with values 0 to 255. The photo sits top left; the rest is grey. */
  private fun toPeopleInput(photo: Bitmap): FloatArray {
    val pixels = IntArray(photo.width * photo.height)
    photo.getPixels(pixels, 0, photo.width, 0, 0, photo.width, photo.height)
    val plane = PEOPLE_SIDE * PEOPLE_SIDE
    val out = FloatArray(3 * plane) { PADDING }
    for (y in 0 until photo.height) {
      for (x in 0 until photo.width) {
        val p = pixels[y * photo.width + x]
        val i = y * PEOPLE_SIDE + x
        out[i] = (p and 255).toFloat()
        out[plane + i] = ((p shr 8) and 255).toFloat()
        out[2 * plane + i] = ((p shr 16) and 255).toFloat()
      }
    }
    return out
  }

  /** Rows come for grids of 8, then 16, then 32 pixel cells. Width and height are stored as logs of cells. */
  private fun findPeople(rows: Array<FloatArray>, width: Int, height: Int): List<List<Double>> {
    val found = mutableListOf<List<Double>>()
    var row = 0
    for (cell in intArrayOf(8, 16, 32)) {
      val count = (PEOPLE_SIDE / cell) * (PEOPLE_SIDE / cell)
      repeat(count) {
        val r = rows[row++]
        val score = r[4] * r[PERSON]
        if (score > LOW_SCORE) {
          val area = exp(r[2].toDouble()) * cell * exp(r[3].toDouble()) * cell
          found.add(listOf(score.toDouble(), min(1.0, area / (width.toDouble() * height))))
        }
      }
    }
    return found
  }

  private fun toModelInput(square: Bitmap): FloatArray {
    val pixels = IntArray(SIDE * SIDE)
    square.getPixels(pixels, 0, SIDE, 0, 0, SIDE, SIDE)
    val out = FloatArray(3 * SIDE * SIDE)
    val plane = SIDE * SIDE
    for (i in pixels.indices) {
      val p = pixels[i]
      out[i] = ((p shr 16) and 255) / 127.5f - 1f
      out[plane + i] = ((p shr 8) and 255) / 127.5f - 1f
      out[2 * plane + i] = (p and 255) / 127.5f - 1f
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
