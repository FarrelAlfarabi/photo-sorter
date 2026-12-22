package app.photosorter.phoneai

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/**
 * Keeps the app working while the user is in another app, and shows how far it is.
 * Android only allows that together with a notification. All calls end up on the main thread, so they keep their order.
 */
class WorkService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // Android wants to see this first, also when the work is over already.
    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0
    ServiceCompat.startForeground(this, PROGRESS_ID, progress(this), type)
    running = this
    if (!wanted) end()
    return START_NOT_STICKY
  }

  /** Android 15 and up stop this kind of work after 6 hours a day. */
  override fun onTimeout(startId: Int, fgsType: Int) = end()

  override fun onDestroy() {
    running = null
    super.onDestroy()
  }

  private fun end() {
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  companion object {
    private const val PROGRESS_ID = 1
    private const val DONE_ID = 2
    private const val PROGRESS = "progress"
    private const val DONE = "done"
    private val main = Handler(Looper.getMainLooper())

    private var running: WorkService? = null
    private var wanted = false
    private var title = ""
    private var text = ""
    private var done = 0
    private var total = 0

    fun start(context: Context, newTitle: String) = main.post {
      wanted = true
      title = newTitle
      text = ""
      done = 0
      total = 0
      channels(context)
      NotificationManagerCompat.from(context).cancel(DONE_ID)
      try {
        ContextCompat.startForegroundService(context, Intent(context, WorkService::class.java))
      } catch (e: IllegalStateException) {
        wanted = false // The app is not on screen. The work itself still runs as long as Android lets it.
      }
    }

    fun update(context: Context, newText: String, newDone: Int, newTotal: Int) = main.post {
      text = newText
      done = newDone
      total = newTotal
      if (running != null && wanted) show(context, PROGRESS_ID, progress(context))
    }

    /** An empty title only takes the progress away. */
    fun finish(context: Context, doneTitle: String, doneText: String) = main.post {
      wanted = false
      running?.end()
      if (doneTitle.isEmpty()) return@post
      val notice = NotificationCompat.Builder(context, DONE)
        .setSmallIcon(R.drawable.phone_ai_notice)
        .setContentTitle(doneTitle)
        .setContentText(doneText)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setAutoCancel(true)
        .setContentIntent(openApp(context))
        .build()
      show(context, DONE_ID, notice)
    }

    private fun progress(context: Context): Notification =
      NotificationCompat.Builder(context, PROGRESS)
        .setSmallIcon(R.drawable.phone_ai_notice)
        .setContentTitle(title)
        .setContentText(text)
        .setProgress(total, done, total == 0)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
        // Android 16: a small live chip at the top of the screen. Older phones ignore both lines.
        .setRequestPromotedOngoing(true)
        .setShortCriticalText(if (total > 0) "${100 * done / total}%" else null)
        .setContentIntent(openApp(context))
        .build()

    private fun channels(context: Context) {
      val progress = NotificationChannelCompat.Builder(PROGRESS, NotificationManagerCompat.IMPORTANCE_LOW).setName("Progress").build()
      val finished = NotificationChannelCompat.Builder(DONE, NotificationManagerCompat.IMPORTANCE_HIGH).setName("Finished").build()
      NotificationManagerCompat.from(context).createNotificationChannelsCompat(listOf(progress, finished))
    }

    private fun openApp(context: Context): PendingIntent? =
      context.packageManager.getLaunchIntentForPackage(context.packageName)
        ?.let { PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_IMMUTABLE) }

    private fun show(context: Context, id: Int, notice: Notification) {
      try {
        NotificationManagerCompat.from(context).notify(id, notice)
      } catch (e: SecurityException) {
        // The user said no to notifications. The work goes on without one.
      }
    }
  }
}
