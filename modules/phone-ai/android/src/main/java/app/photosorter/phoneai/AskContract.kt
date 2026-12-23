package app.photosorter.phoneai

import android.app.Activity
import android.app.PendingIntent
import android.content.ContentResolver
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.MediaStore
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts.StartIntentSenderForResult
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.providers.AppContextProvider

/** Shows one of Android's own questions about photos, such as "Move these photos to trash?". True means that the user tapped yes. */
class AskContract(
  private val provider: AppContextProvider,
  private val ask: (ContentResolver, List<Uri>) -> PendingIntent,
) : AppContextActivityResultContract<ArrayList<String>, Boolean> {
  override fun createIntent(context: Context, input: ArrayList<String>): Intent {
    val resolver = provider.appContext.reactContext?.contentResolver ?: throw Exceptions.ReactContextLost()
    val photos = input.map { ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, it.toLong()) }
    val question = ask(resolver, photos)
    return Intent(StartIntentSenderForResult.ACTION_INTENT_SENDER_REQUEST)
      .putExtra(StartIntentSenderForResult.EXTRA_INTENT_SENDER_REQUEST, IntentSenderRequest.Builder(question.intentSender).build())
  }

  override fun parseResult(input: ArrayList<String>, resultCode: Int, intent: Intent?) = resultCode == Activity.RESULT_OK
}
