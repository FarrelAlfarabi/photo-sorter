package app.photosorter.phoneai

import android.app.Activity
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.MediaStore
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts.StartIntentSenderForResult
import androidx.annotation.RequiresApi
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.providers.AppContextProvider

/** Android's own "Move these photos to trash?" question. Android keeps them for about 30 days. */
class TrashContract(private val provider: AppContextProvider) : AppContextActivityResultContract<ArrayList<String>, Boolean> {
  @RequiresApi(Build.VERSION_CODES.R)
  override fun createIntent(context: Context, input: ArrayList<String>): Intent {
    val resolver = provider.appContext.reactContext?.contentResolver ?: throw Exceptions.ReactContextLost()
    val photos = input.map { ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, it.toLong()) }
    val question = MediaStore.createTrashRequest(resolver, photos, true)
    return Intent(StartIntentSenderForResult.ACTION_INTENT_SENDER_REQUEST)
      .putExtra(StartIntentSenderForResult.EXTRA_INTENT_SENDER_REQUEST, IntentSenderRequest.Builder(question.intentSender).build())
  }

  override fun parseResult(input: ArrayList<String>, resultCode: Int, intent: Intent?) = resultCode == Activity.RESULT_OK
}
