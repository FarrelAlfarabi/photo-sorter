package app.photosorter.phoneai

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.provider.MediaStore
import android.view.WindowInsets
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.nio.FloatBuffer
import java.nio.LongBuffer
import java.nio.channels.FileChannel
import java.util.concurrent.Executors
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.withContext

private const val SIDE = 224

/** The person finder looks at the whole photo, fitted into a square of this size. */
private const val PEOPLE_SIDE = 416
private const val PADDING = 114f
private const val PERSON = 5 // Each row: x, y, width, height, "is there anything", then one score per kind. Person is first.
private const val LOW_SCORE = 0.2f

/** Another picture model needs another name here, or old answers would be mixed with new ones. */
private const val SEEN_FILE = "seen-siglip-base-224-int8"

/** Runs the picture model on the phone. Photos are opened, read and dropped here; nothing is sent anywhere. */
class PhoneAiModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private var imageModel: OrtSession? = null
  private var textModel: OrtSession? = null
  private var peopleModel: OrtSession? = null
  private lateinit var askTrash: AppContextActivityResultLauncher<ArrayList<String>, Boolean>
  private lateinit var askChange: AppContextActivityResultLauncher<ArrayList<String>, Boolean>

  /** Threads of its own, so photos are opened while a model runs. More than 3 open photos only fill the memory. */
  private val openers = Executors.newFixedThreadPool(3)
  private val opening = openers.asCoroutineDispatcher()
  private val pictures = OpenAhead<FloatArray>(openers)
  private val wholePhotos = OpenAhead<PeopleInput>(openers)
  private val photos by lazy { PhotoReader(context.contentResolver) }
  private val seen by lazy { File(context.noBackupFilesDir, SEEN_FILE) }

  override fun definition() = ModuleDefinition {
    Name("PhoneAi")

    Constant("phone") { "${Build.MANUFACTURER} ${Build.MODEL}, Android ${Build.VERSION.RELEASE}" }

    // Height of Android's own buttons at the bottom, which lie over the app. Null when Android does not say yet.
    Function("bottomBar") {
      val window = appContext.currentActivity?.window
      window?.decorView?.rootWindowInsets?.getInsets(WindowInsets.Type.systemBars())?.let { it.bottom / context.resources.displayMetrics.density.toDouble() }
    }

    AsyncFunction("load") {
      if (imageModel == null) imageModel = open("image.onnx")
    }

    AsyncFunction("imageVector") { uri: String ->
      val session = imageModel ?: throw IllegalStateException("Call load first")
      // Words come before photos. Letting go of the word model keeps 110 MB free while photos are read.
      textModel?.close()
      textModel = null
      val input = pictures.take(uri) { pictureInput(uri) }
      val env = OrtEnvironment.getEnvironment()
      OnnxTensor.createTensor(env, FloatBuffer.wrap(input), longArrayOf(1, 3, SIDE.toLong(), SIDE.toLong())).use { run(session, "pixel_values", it) }
    }

    // Opens a photo in the background. imageVector and personBoxes pick it up later.
    Function("openAhead") { uri: String, people: Boolean ->
      pictures.start(uri) { pictureInput(uri) }
      if (people) wholePhotos.start(uri) { peopleInput(uri) }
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
      val (input, width, height) = wholePhotos.take(uri) { peopleInput(uri) }
      val side = PEOPLE_SIDE.toLong()
      OnnxTensor.createTensor(OrtEnvironment.getEnvironment(), FloatBuffer.wrap(input), longArrayOf(1, 3, side, side)).use { tensor ->
        session.run(mapOf("images" to tensor)).use { result ->
          @Suppress("UNCHECKED_CAST")
          findPeople((result[0].value as Array<Array<FloatArray>>)[0], width, height)
        }
      }
    }

    // For the scan: see PhotoReader.smallCopy.
    AsyncFunction("smallCopy") Coroutine { uri: String -> withContext(opening) { photos.smallCopy(Uri.parse(uri)) } }

    // What the models saw before, in one file that Google backup leaves alone. The app knows its format (src/phoneAi/seen.ts).
    AsyncFunction("readSeen") { if (seen.exists()) seen.readBytes() else ByteArray(0) }
    AsyncFunction("addSeen") { bytes: ByteArray -> seen.appendBytes(bytes) }
    AsyncFunction("clearSeen") { seen.delete(); Unit }

    View(ZoomView::class) {
      Events("onPress")
      Prop("uri") { view: ZoomView, uri: String -> view.show(uri) }
    }

    // Progress for the user, and leave to keep working while another app is on screen.
    Function("workStarted") { title: String -> WorkService.start(context, title); Unit }
    Function("workProgress") { text: String, done: Int, total: Int -> WorkService.update(context, text, done, total); Unit }
    Function("workFinished") { title: String, text: String -> WorkService.finish(context, title, text); Unit }

    AsyncFunction("battery") { readBattery() }

    RegisterActivityContracts {
      askTrash = registerForActivityResult(AskContract(this@PhoneAiModule) { resolver, uris -> MediaStore.createTrashRequest(resolver, uris, true) })
      askChange = registerForActivityResult(AskContract(this@PhoneAiModule) { resolver, uris -> MediaStore.createWriteRequest(resolver, uris) })
    }

    // What Android itself says about these photos, right now.
    AsyncFunction("countPhotos") { ids: List<String>, inTrash: Boolean -> Gallery(context).count(ids, inTrash) }
    AsyncFunction("placesOf") { ids: List<String> -> Gallery(context).places(ids) }
    AsyncFunction("copyToAlbum") { id: String, album: String -> Gallery(context).copy(id, album) }
    AsyncFunction("trashOwn") { ids: List<String> -> Gallery(context).trashOwn(ids) }

    // The gallery's own first screen, started afresh. There is no way to open one album that works in every gallery app.
    AsyncFunction("openGallery") {
      val open = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_GALLERY)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
      context.startActivity(open)
    }

    AsyncFunction("trash") Coroutine { ids: List<String> -> askTrash.launch(ArrayList(ids)) }
    AsyncFunction("askChange") Coroutine { ids: List<String> -> askChange.launch(ArrayList(ids)) }
    AsyncFunction("spots") { ids: List<String> -> Gallery(context).spots(ids) }
    AsyncFunction("moveTo") { id: String, folder: String, name: String? -> Gallery(context).moveTo(id, folder, name) }

    OnDestroy {
      openers.shutdownNow()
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

  private fun pictureInput(uri: String): FloatArray {
    val square = photos.square(Uri.parse(uri), SIDE)
    return try {
      toModelInput(square)
    } finally {
      square.recycle()
    }
  }

  private data class PeopleInput(val pixels: FloatArray, val width: Int, val height: Int)

  private fun peopleInput(uri: String): PeopleInput {
    val photo = photos.fitted(Uri.parse(uri), PEOPLE_SIDE)
    return try {
      PeopleInput(toPeopleInput(photo), photo.width, photo.height)
    } finally {
      photo.recycle()
    }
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
